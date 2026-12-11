# Plan: Machbarkeitsprüfung (Spike) Tauri 2 + Svelte 5 auf Android

Stand: 2026-12-11 · Grundlage: `KONZEPT-NEUBAU.md` (Commit `5a07b34`)

## Ziel

Bevor die Features der Flutter-App nachgebaut werden, wird geprüft, ob die **vier tragenden Grundfunktionen** mit Tauri auf **Android** funktionieren:

1. Onboarding: Speicher-Berechtigung und Wahl des Datenordners
2. Daten aus dem Ordner lesen, in ein reaktives Svelte-Modell überführen und als einfache Liste anzeigen
3. Das HTML eines Artikels anzeigen
4. Das Artikel-HTML per Skript verändern (Grundlage für Highlights)

Gelingen alle vier, ist das Fundament geprüft. Die eigentliche Umsetzung baut direkt darauf auf. Der Spike-Code darf schlicht sein, sollte aber nicht weggeworfen werden müssen: Typen, Rust-Befehle und das Modell werden weiterverwendet, nur die UI ist vorläufig.

**Regeln für den Spike**

- Nur mit einer **Kopie** des echten Datenordners arbeiten (z. B. `/storage/emulated/0/Documents/CCR-Test`).
- Jeder Schritt wird **zuerst auf Android** geprüft. Linux läuft nebenher mit, ist aber nicht der Maßstab.
- Ergebnisse (funktioniert / Problem / Workaround) direkt in den Abschnitt **Ergebnisse** am Ende eintragen.
- Die Flutter-Version zum Nachschlagen: `git worktree add ../ccr-flutter main`

---

## Schritt 0: Grundgerüst lauffähig auf dem Gerät

**Aufgaben**

- [x] SPA-Modus: `adapter-static` mit `fallback: 'index.html'` plus `ssr = false` in `+layout.ts`. Bei SvelteKit 3 steht das laut Tauri-Template direkt im `sveltekit({...})`-Plugin in `vite.config.js`, eine eigene `svelte.config.js` ist nicht nötig.
- [x] Tailwind v4 einbinden (`@tailwindcss/vite` in `vite.config.js`, `@import "tailwindcss"` in `app.css`).
- [x] UI-Komponenten mit [shadcn-svelte](https://www.shadcn-svelte.com/) (Preset „Vega“). Komponenten kommen per `npx shadcn-svelte@latest add <name>` nach `src/lib/components/ui/`. SvelteKit 3 hat `$lib` abgeschafft: Importe laufen über `#lib` (`imports` in `package.json`) und brauchen die Dateiendung, z. B. `#lib/components/ui/button/index.js`.
- [x] Demo-Inhalt (`greet`) entfernen, leere Routen anlegen: `/onboarding`, `/` (Liste), `/reader/[id]`.
- [x] `npm run tauri android dev` auf einem echten Gerät starten (das Android-Projekt unter `src-tauri/gen/android` existiert bereits).
- [x] Debugging einrichten: WebView-Konsole über `chrome://inspect` am Desktop-Chrome.

**Fertig, wenn** die leere App auf dem Handy startet, Hot Reload funktioniert und die Konsole in `chrome://inspect` sichtbar ist.

---

## Schritt 1: Onboarding (Berechtigung + Ordnerwahl)

Vorbild: `lib/services/storage_access.dart`, `lib/features/onboarding/`.

### 1a Berechtigung `MANAGE_EXTERNAL_STORAGE`

- [x] Berechtigung in `src-tauri/gen/android/app/src/main/AndroidManifest.xml` eintragen.
- [x] Lokales Tauri-Mobile-Plugin anlegen (`tauri plugin new --android`, z. B. unter `src-tauri/plugins/`), Kotlin-Klasse mit `@TauriPlugin`, Rust-Seite registriert es über `register_android_plugin`. Kein Code in der `MainActivity`: von dort gibt es keine eingebaute Brücke zum Frontend.
- [x] Zwei `@Command`-Funktionen:
  - `hasAllFilesAccess()` → `Environment.isExternalStorageManager()`
  - `requestAllFilesAccess()` → startet `Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION` für die App per `startActivityForResult(invoke, intent, "callback")`; die `@ActivityCallback`-Methode prüft nach der Rückkehr erneut `isExternalStorageManager()` und gibt das Ergebnis zurück.
  - Hinweis: Die eingebauten `checkPermissions`/`requestPermissions` der Plugins helfen hier nicht, weil `MANAGE_EXTERNAL_STORAGE` keine Laufzeit-Berechtigung ist, sondern nur über die Einstellungen erteilt wird.
- [x] Aus Svelte aufrufen: `await requestAllFilesAccess()` liefert direkt `true`/`false`, keine eigene Logik für die Rückkehr aus den Einstellungen (kein `visibilitychange`) nötig.
- [ ] Linux: Schritt überspringen (Zugriff gilt als gegeben, wie in der Flutter-Version).

**Prüffragen**
- Kann aus TS ein Kotlin-Aufruf gemacht werden, und kommt das Ergebnis zurück?
- Erkennt die App zuverlässig, dass die Berechtigung erteilt wurde?

### 1b Ordnerwahl

- [x] Erster Versuch: `@tauri-apps/plugin-dialog` mit `open({ directory: true })`.
- [x] **Prüfen, was auf Android zurückkommt:** ein normaler Pfad (`/storage/emulated/0/...`) oder eine `content://`-URI? Wird der Ordner-Modus auf Android überhaupt unterstützt?
  - **Nein** (laut Quellcode, `tauri-plugin-dialog` 2.9.0): Auf Mobilgeräten liefert `directory: true` fest den Fehler `FolderPickerNotImplemented`, der Kotlin-Teil kennt nur Dateien.
- [x] Falls kein normaler Pfad zurückkommt, einen Ausweg wählen: **A gewählt.** `pickFolder` im Plugin `storage-access` öffnet `ACTION_OPEN_DOCUMENT_TREE` und rechnet die URI um (`primary:`, `home:`, SD-Karte `XXXX-XXXX:`, `raw:`). Keine dauerhafte URI-Freigabe nötig, weil der Vollzugriff aus 1a gilt. Auf dem Desktop nutzt `pickFolder` intern `tauri-plugin-dialog`.
  - **A:** `content://`-Tree-URI im Kotlin-Teil in einen Pfad umrechnen (`primary:Documents/X` → `/storage/emulated/0/Documents/X`),
  - **B:** eigener, einfacher Ordner-Browser in Svelte über einen Rust-Befehl `list_dirs(path)` (mit der Berechtigung aus 1a reicht `std::fs`),
  - **C (Notlösung für den Spike):** Pfad als Text eingeben.
- [x] Gewählten Pfad mit `@tauri-apps/plugin-store` speichern (`settings.json`, Schlüssel `dataDir`, siehe `src/lib/settings.ts`).
- [x] Startlogik: Ist ein Pfad gespeichert und die Berechtigung vorhanden, geht es zur Liste, sonst zum Onboarding (`src/routes/+page.ts`).
- [x] Auf dem Gerät prüfen: Pfad für internen Speicher und ggf. SD-Karte richtig? Liegt er nach einem Neustart noch vor? (Ausgabe `pickFolder →` in der Konsole)

**Fertig, wenn** nach einem Neustart der App der gewählte Ordner noch bekannt ist und direkt die Liste erscheint.

### 1c Zustand in Klassen umziehen (Zielstruktur)

Bevor weiterer Code dazukommt, wird der Zustand auf die Zielstruktur umgestellt. Stand nach 1b: `src/lib/settings.ts` speichert den Ordner, `src/routes/+page.ts` prüft beim Start Ordner und Berechtigung und reicht den Ordner als `data.dataDir` an die Seite. Das funktioniert, passt aber nicht zum Modell aus Schritt 2.

**Grundsätze**

- **Jede Information liegt an genau einer Stelle**, in einer Klasse mit `$state`. Seiten und Komponenten lesen direkt daraus (`settings.dataDir`, `library.articles`), nicht aus `data` von `load`. Sonst gibt es den Zustand doppelt, und `data` veraltet, bis `load` erneut läuft.
- **`load` nur als Türsteher:** ein `src/routes/+layout.ts` ruft `await init()` auf und leitet mit `redirect(307, "/onboarding")` weiter, wenn Ordner oder Berechtigung fehlen. Es gibt nichts zurück. Vorteil gegenüber `onMount`: Die Seite erscheint erst, wenn alles bereit ist, ohne kurzes Aufblitzen. `init()` muss sich merken, dass es schon gelaufen ist, weil `load` bei Navigationen erneut laufen kann. (Die Dev-Warnung `window_fetch_in_load` bleibt dabei bestehen, sie ist harmlos.)
- **Mehrere kleine Klassen statt einer großen**, je eine pro Aufgabe. Jede Datei exportiert eine Instanz (`export const settings = new Settings()`), `Article` nur die Klasse.
- **Abhängigkeiten nur in eine Richtung:** `library` darf `settings.dataDir` lesen, `settings` weiß nichts von `library`.
- **Logik ohne Zustand gehört nicht in die Klassen:** Dateien lesen, JSON prüfen, HTML für Highlights verändern sind normale Funktionen in eigenen Modulen bzw. Rust-Befehle (`load_library`, `write_json`). Die Klassen rufen sie auf und halten nur das Ergebnis. So bleiben sie schlank, und die Funktionen sind ohne Svelte testbar.

**Aufteilung**

```
src/lib/core/
  index.ts              # init(): settings.load(), storage.check(), … in fester Reihenfolge
  settings.svelte.ts    # Datenordner, Reader-Einstellungen; plugin-store (ersetzt src/lib/settings.ts)
  storage.svelte.ts     # Berechtigung, Ordnerwahl (ruft das Plugin storage-access direkt auf)
  library.svelte.ts     # Liste der Article-Objekte, Laden aus dem Ordner, Suche/Filter, $derived
  article.svelte.ts     # class Article: Metadaten, Highlights, Notizen, eigener Autosave
  import.svelte.ts      # Import aus Download-Ordner / Deep Link (später)
src/lib/files.ts, src/lib/highlights.ts, …   # reine Funktionen ohne $state
```

Angelegt wird jeweils nur, was gerade gebraucht wird: `settings` und `storage` jetzt, `library` und `article` in 2d, `import` bei der eigentlichen Umsetzung.

**Aufgaben**

- [x] `src/lib/core/settings.svelte.ts`: Klasse `Settings` mit `dataDir = $state<string | null>(null)`, `load()` und `setDataDir(path)` über `plugin-store`. `src/lib/settings.ts` entfällt.
- [x] `src/lib/core/storage.svelte.ts`: Klasse `StorageAccess` (nicht `Storage`, das ist schon ein Browser-Typ) mit `granted = $state<boolean | null>(null)`, `check()`, `request()` und `chooseFolder()` (schreibt über `settings.setDataDir`). Die Plugin-Aufrufe (`invoke("plugin:storage-access|…")`) stehen direkt in der Klasse, `src/lib/storage-access.ts` entfällt.
- [x] `src/lib/core/index.ts`: `init()` lädt Einstellungen und prüft die Berechtigung, nur beim ersten Aufruf; dazu ein `ready` (umgesetzt als `isReady()`) (Ordner gesetzt und Zugriff erteilt).
- [x] `src/routes/+layout.ts` (enthält bisher nur `ssr = false`) um ein `load` erweitern: ruft `await init()` auf und leitet ohne `ready` zu `/onboarding` weiter (außer auf `/onboarding` selbst). `src/routes/+page.ts` entfällt.
- [x] Onboarding und Bibliothek lesen nur noch aus `settings`/`storage` und rufen deren Methoden auf; kein `data` aus `load` mehr.

**Fertig, wenn** sich die App auf dem Gerät genauso verhält wie nach 1b (Onboarding beim ersten Start, danach direkt die Liste), aber kein Zustand mehr außerhalb von `src/lib/core/` gehalten wird.

---

## Schritt 2: Daten lesen → Svelte-Modell → Liste

Vorbild: `lib/models/*.dart`, `lib/services/library_sync_service.dart`.

### 2a Typen

- [x] `src/lib/core/types.ts`: `ArticleMeta`, `Highlight`, `ArticleNote`. Feldnamen **exakt** wie in den JSON-Dateien der Flutter-Version (Schreibweise der Keys in echten `meta.json`-Dateien gegenprüfen, nicht nur im Dart-Code).

### 2b Rust-Befehl `load_library(root)`

- [x] Liest in einem Durchgang alle Unterordner von `root` und darin `meta.json`, `highlights.json`, `notes.json` (nicht `content.html`).
- [x] Gibt pro Artikel die Rohdaten **und** Fehler pro Datei zurück (Datei fehlt / nicht lesbar / kein gültiges JSON), statt beim ersten Fehler abzubrechen.
- [x] Ordner ohne `meta.json` überspringen und melden.
- [x] **Geändert:** Laden in drei Stufen nach Bedarf, parallel über `rayon` (siehe `src-tauri/src/files.rs`): `load_library` liest nur `meta.json` (Liste), `load_annotation_summaries` danach im Hintergrund Anzahl und Tags aus Highlights/Notizen (`library.annotationsReady` für das spätere Tag-Formular), `load_annotations` die vollständigen Highlights/Notizen beim Öffnen eines Artikels (`reader/[id]/+page.ts`). Die Liste ist virtualisiert (`src/lib/components/virtual-list.svelte`).

### 2c Schreibtest `write_json(path, data)`

Lesen allein beweist nicht, dass die App auch speichern darf.

- [x] Rust-Befehl, der atomar schreibt (`.tmp` + `rename`).
- [x] Test: eine Datei `_spike-test.json` in den Datenordner schreiben, wieder lesen, löschen.

### 2d Reaktives Modell

Nach der Struktur aus 1c: `library` liest `settings.dataDir`, wird in `init()` geladen, und Seiten lesen direkt aus den Klassen.

- [x] `src/lib/core/article.svelte.ts`: Klasse `Article` mit `meta`, `highlights`, `notes` als `$state` (Svelte-5-Runen statt der alten `writable`-Stores).
- [x] `src/lib/core/library.svelte.ts`: `Library` mit `articles = $state<Article[]>([])` und mindestens einem `$derived` (z. B. `tagNames`), um zu prüfen, dass die Ableitung reagiert.
- [x] Beim Start `load_library` aufrufen und das Modell füllen. (`init()` lädt, wenn alles bereit ist; nach dem Onboarding lädt das Layout über `library.ensureLoaded()` nach.)

### 2e Einfache Liste

- [x] Route `/`: Liste mit Titel, `siteName`, `savedAt` und Anzahl der Highlights, Tippen öffnet `/reader/[id]`.
- [x] Debug-Ansicht: rohes JSON eines Artikels ausklappbar (`<pre>{JSON.stringify(...)}</pre>`).
- [x] Ladefehler aus 2b sichtbar auflisten.

**Messen**
- [x] Ladezeit von `load_library` gemessen, nur auf dem Emulator (siehe 2f); eine Messung auf dem Handy entfällt. Die Messbefehle sind wieder entfernt, die Liste zeigt weiter die Ladezeit an.

**Fertig, wenn** alle Artikel der Kopie in der Liste erscheinen, die Ladezeit akzeptabel ist (Richtwert: unter 1 s) und der Schreibtest klappt.

### 2f Entscheidungen zum Datenladen

Gemessen auf dem Emulator (Debug-Build) mit 400 echten und 4000 kopierten Artikeln (`/sdcard/Documents/CCR-Test`, `CCR-Scale`).

**Wohin die Zeit geht** (4000 Artikel, nur `meta.json`, parallel):

| Teil | Zeit |
|---|---|
| Ordner auflisten | ~70 ms |
| alle `meta.json` öffnen und lesen (2 MB) | ~320 ms |
| JSON parsen, alle Felder / nur 3 Felder | ~16 ms / ~7 ms |
| für IPC serialisieren, alle Felder (1,8 MB) / 3 Felder (0,56 MB) | ~65 ms / ~18 ms |
| Liste mit 4000 Einträgen zeichnen, ohne / mit Virtualisierung | ~1050 ms / ~110 ms |

Kosten entstehen pro **geöffneter Datei**, nicht pro Feld oder Byte. Daraus folgt:

- **Laden nach Dateien trennen, nicht nach Feldern.** Liste: nur `meta.json`, aber vollständig (nur 3 Felder spart ~15 %, fast nur beim IPC). Highlights/Notizen erst beim Öffnen. Tags und Anzahlen aus Highlights/Notizen im Hintergrund direkt nach dem Start (`library.annotationsReady`); das spätere Tag-Formular zeigt einen Ladebalken, falls sie beim Öffnen noch nicht da sind.
- **Parallel lesen** (`rayon`): halbiert ungefähr die Lesezeit.
- **Liste virtualisieren**: feste Zeilenhöhe, nur sichtbare Zeilen im DOM.

**Verworfen**

- **Anderes gesynctes Format.** Das bisherige Format (ein Ordner je Artikel mit `meta.json`, `highlights.json`, `notes.json`, `content.html`) bleibt die Quelle der Wahrheit: syncthing-tauglich (getrennte Dateien → weniger Konflikte, wenn zwei Geräte Verschiedenes ändern), lesbar, kompatibel mit Flutter.
  - Alles in einer Datei je Artikel: spart wenig, aber mehr Sync-Konflikte.
  - Eine gemeinsame `library.json` oder SQLite im Sync-Ordner: Konflikte bzw. kaputte Datenbank bei Dateisync.
  - Binärformat (z. B. MessagePack): Parsen ist nur ~3 % der Zeit.
  - Feste Zeilen (z. B. Zeile 2 = Autor): Die Datei wird ohnehin ganz gelesen (~500 Byte, kleiner als eine Speicherseite); dazu Probleme mit Zeilenumbrüchen, Listen und neuen Feldern.
- **Seitenweise laden (erst die neuesten 20 `meta.json`, Rest beim Scrollen).** Um die neuesten zu kennen, braucht es `savedAt` aller Artikel, also alle `meta.json`. Ordnernamen sind UUID v4 ohne Zeit; Änderungsdaten von Datei oder Ordner taugen nicht (ändern sich beim Bearbeiten bzw. sind je Gerät verschieden). Ginge nur mit Zeit im Ordnernamen (UUID v7 o. Ä.), was Add-on, Bestand und Flutter-App betrifft, und spart bei 400 Artikeln ~50 ms. Gesamtzahl, Tags, Filter, Suche und andere Sortierungen brauchen ohnehin alle Metadaten.

**Für später: lokaler Cache und Suche** (wenn der Bestand auf mehrere tausend Artikel wächst oder die Suche kommt)

- **Cache:** SQLite im App-Datenordner, **nicht gesynct**, jederzeit aus den Dateien neu aufbaubar. Enthält je Artikel `meta`, die Kurzfassung der Highlights/Notizen und das Änderungsdatum des Ordners. Start liest nur den Cache (einige zehn ms, unabhängig von der Größe), danach prüft Rust im Hintergrund die Änderungsdaten und liest nur geänderte Ordner neu. Prüfen, ob die Flutter-App atomar schreibt (dann reicht das Änderungsdatum des Ordners, sonst die der Dateien).
- **Filter auf Metadaten** (Tags, Autoren, Seite, `publishedAt`, gelesen): in JS über das Modell im Speicher, wenige ms auch bei 10.000 Artikeln. Kleiner Parser für Abfragen mit AND/OR/Klammern (z. B. `tag:KI AND (autor:Kagan OR seite:faz.net) nach:2026-01`) → Syntaxbaum → Prüffunktion; reine Funktionen, testbar. Eine Filter-Oberfläche (Chips) erzeugt denselben Syntaxbaum.
- **Volltextsuche** (`content.html`, Highlight- und Notiztexte): SQLite FTS5 (`rusqlite`) in derselben Cache-Datenbank. Text aus dem HTML ziehen, inkrementell über die Änderungsdaten aktualisieren, Erstaufbau im Hintergrund. FTS liefert IDs (und Ausschnitte), JS verknüpft sie mit den Metadaten-Filtern über Mengen (AND = Schnitt, OR = Vereinigung).
- **Offene Fragen dazu:** Trifft `tag:X` auch Artikel, bei denen nur ein Highlight/eine Notiz den Tag trägt? Autoren für die Suche vereinheitlichen (Groß-/Kleinschreibung, „Nachname, Vorname“, Akzente wie „Žižek“)? Abfragesprache, Chips oder beides?

---

## Schritt 3: Artikel-HTML anzeigen

- [ ] Rust-Befehl `read_text(path)`, der `content.html` liest.
- [ ] Route `/reader/[id]`: `<iframe srcdoc={html} sandbox="allow-same-origin">` (ohne `allow-scripts`).
- [ ] Prüfen, ob das Layout des Artikels intakt bleibt (kein Einfluss von Tailwind-Preflight).
- [ ] Prüfen, ob Scrollen im iframe auf Android flüssig ist und die Höhe stimmt.
- [ ] **Großen Artikel testen** (mehrere MB, Base64-Bilder): Ladezeit, Speicherverbrauch, Absturz?
- [ ] Falls `srcdoc` bei großen Artikeln Probleme macht, Alternative testen: `Blob` + `URL.createObjectURL()` als `src`, und prüfen, ob die gleiche Herkunft erhalten bleibt (`iframe.contentDocument` darf nicht `null` sein).

**Fertig, wenn** kleine und große Artikel auf dem Handy sauber angezeigt werden.

---

## Schritt 4: Artikel-HTML per Skript verändern

Der wichtigste Teil des Spikes. Vorbild: `assets/js/highlight.js` (Wiederherstellen um Zeile 810, `_getXPath` um Zeile 773).

### 4a Zugriff auf das Dokument

- [ ] Nach dem `load`-Event des iframe: `iframe.contentDocument` aus Svelte lesen (ist es nicht `null`?).
- [ ] `<style id="cr-reader">` in den `<head>` des iframe einfügen und darüber z. B. die Schriftgröße ändern. Ein Regler in Svelte (`$state` + `$effect`) soll sofort wirken.

### 4b Highlight einpacken

- [ ] Ein festes Textstück per `TreeWalker` finden, eine `Range` bauen und mit `<mark class="cr-highlight">` umschließen.
- [ ] Styles für `<mark>` über das eingefügte `<style>` setzen.

### 4c Ein bestehendes Highlight wiederherstellen

- [ ] Für einen Artikel mit Highlights aus der Flutter-Version: `xpath` per `document.evaluate` im iframe-Dokument auflösen, dann `textNodeIndex`, `startOffset` und `endOffset` anwenden und einpacken.
- [ ] Ergebnis mit der Flutter-App vergleichen: Ist **dieselbe Textstelle** markiert?

Das ist der eigentliche Kompatibilitätstest des Datenformats.

### 4d Auswahl und Touch auf Android

- [ ] Long-Press im iframe: Kommen `touchstart`/`touchend` bzw. `pointerdown`/`pointerup` an Listener, die von Svelte auf `contentDocument` registriert wurden?
- [ ] Wird `selectionchange` im iframe gemeldet, und liefert `contentWindow.getSelection()` die Auswahl?
- [ ] Lässt sich das native Kontextmenü (Kopieren/Teilen) bei der Auswahl unterdrücken (wie in der Flutter-Version)?
- [ ] Positionierung testen: Ein Svelte-Element **über** dem iframe an der Position der Auswahl anzeigen (`range.getClientRects()` + `iframe.getBoundingClientRect()`), auch nach dem Scrollen.
- [ ] Antippen eines `<mark>` erkennen und in Svelte darauf reagieren (Klick-Event aus dem iframe).

**Fertig, wenn** ein neues Highlight angelegt, ein altes korrekt wiederhergestellt und eine Long-Press-Auswahl auf dem Handy in Svelte ausgewertet werden kann.

---

## Bewusst nicht im Spike

- Deep Link und Import (Risiko 2 im Konzept). Kann als **optionaler Schritt 5** nachgezogen werden, falls Zeit bleibt: `plugin-deep-link`, Kaltstart über `getCurrent()`.
- Autosave, Speicherstatus und Fehlerbanner (Abschnitt 7 des Konzepts)
- Anfasser und Lupe, Farbmenü, Notizen, Tags, Metadaten, Archiv
- Linux-Import-Server, Tray, Autostart
- Ansprechendes Design

## Abbruchkriterien

Der Tauri-Ansatz muss überdacht werden, wenn eines davon ohne vertretbaren Workaround auftritt:

- Kein Lese- und Schreibzugriff auf einen frei gewählten Ordner im gemeinsamen Speicher.
- `load_library` deutlich über ein paar Sekunden mit dem echten Datenbestand.
- Kein Zugriff auf `iframe.contentDocument` (weder mit `srcdoc` noch mit Blob-URL).
- Long-Press-Auswahl im iframe auf Android nicht auswertbar.

## Danach

Wenn alle Schritte bestanden sind, mit der Reihenfolge der eigentlichen Umsetzung beginnen:

1. Highlight-Engine vollständig portieren (`anchoring` → `wrap` → `selection`) und Persistenz (Autosave, `readOnly` bei kaputten Dateien)
2. Bibliothek: Navigation, Archiv/gelesen, Löschen mit Rückgängig, Lesefortschritt
3. Notizen, Tags (Übersicht, Detail, Umbenennen/Löschen), Metadaten-Dialog
4. Reader-Einstellungen
5. Import (Deep Link, dann Linux-Server, dann Fallback im Add-on)
6. Android abschließen (Benachrichtigungen, Syncthing-Konflikte), Flutter-App ablösen

Lokaler Cache und Suche (siehe 2f) kommen dazu, sobald die Suche ansteht oder der Bestand mehrere tausend Artikel erreicht.

---

## Ergebnisse

| Schritt | Ergebnis | Notizen / Workaround |
|---|---|---|
| 0 Grundgerüst auf dem Gerät | | |
| 1a Berechtigung | | |
| 1b Ordnerwahl | | Rückgabe des Pickers: |
| 2b `load_library` | funktioniert (Emulator) | Artikel: 400 + 3 Testfälle (leer, kaputtes JSON, Pflichtfeld fehlt), alle richtig gemeldet · Ladezeit Emulator, Debug-Build: Rust ~180 ms, gesamt ~220 ms. 4000 Artikel: seriell ~1,4 s, parallel (rayon) ~0,6–0,8 s, nur `meta.json` parallel ~0,5 s. Liste mit 4000 Einträgen zeichnen: ~1 s, virtualisiert ~0,1 s. |
| 2c Schreibtest | funktioniert (Emulator) | schreiben + lesen + löschen 28 ms |
| 3 HTML anzeigen | | großer Artikel: MB, Ladezeit: |
| 4a `contentDocument` / Styles | | |
| 4b Highlight einpacken | | |
| 4c Highlight wiederherstellen | | |
| 4d Touch / Auswahl | | |
