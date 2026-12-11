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
- [x] Demo-Inhalt (`greet`) entfernen, leere Routen anlegen: `/onboarding`, `/` (Liste), `/reader/[id]`.
- [x] `npm run tauri android dev` auf einem echten Gerät starten (das Android-Projekt unter `src-tauri/gen/android` existiert bereits).
- [x] Debugging einrichten: WebView-Konsole über `chrome://inspect` am Desktop-Chrome.

**Fertig, wenn** die leere App auf dem Handy startet, Hot Reload funktioniert und die Konsole in `chrome://inspect` sichtbar ist.

---

## Schritt 1: Onboarding (Berechtigung + Ordnerwahl)

Vorbild: `lib/services/storage_access.dart`, `lib/features/onboarding/`.

### 1a Berechtigung `MANAGE_EXTERNAL_STORAGE`

- [ ] Berechtigung in `src-tauri/gen/android/app/src/main/AndroidManifest.xml` eintragen.
- [ ] Kotlin-Teil (kleines Tauri-Mobile-Plugin oder Code in der `MainActivity`) mit zwei Funktionen:
  - `hasAllFilesAccess()` → `Environment.isExternalStorageManager()`
  - `requestAllFilesAccess()` → öffnet `Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION` für die App
- [ ] Aus Svelte aufrufen. Nach der Rückkehr aus den Einstellungen (`visibilitychange` → `visible`) erneut prüfen.
- [ ] Linux: Schritt überspringen (Zugriff gilt als gegeben, wie in der Flutter-Version).

**Prüffragen**
- Kann aus TS ein Kotlin-Aufruf gemacht werden, und kommt das Ergebnis zurück?
- Erkennt die App zuverlässig, dass die Berechtigung erteilt wurde?

### 1b Ordnerwahl

- [ ] Erster Versuch: `@tauri-apps/plugin-dialog` mit `open({ directory: true })`.
- [ ] **Prüfen, was auf Android zurückkommt:** ein normaler Pfad (`/storage/emulated/0/...`) oder eine `content://`-URI? Wird der Ordner-Modus auf Android überhaupt unterstützt?
- [ ] Falls kein normaler Pfad zurückkommt, einen Ausweg wählen:
  - **A:** `content://`-Tree-URI im Kotlin-Teil in einen Pfad umrechnen (`primary:Documents/X` → `/storage/emulated/0/Documents/X`),
  - **B:** eigener, einfacher Ordner-Browser in Svelte über einen Rust-Befehl `list_dirs(path)` (mit der Berechtigung aus 1a reicht `std::fs`),
  - **C (Notlösung für den Spike):** Pfad als Text eingeben.
- [ ] Gewählten Pfad mit `@tauri-apps/plugin-store` speichern (`settings.json`).
- [ ] Startlogik: Ist ein Pfad gespeichert und die Berechtigung vorhanden, geht es zur Liste, sonst zum Onboarding.

**Fertig, wenn** nach einem Neustart der App der gewählte Ordner noch bekannt ist und direkt die Liste erscheint.

---

## Schritt 2: Daten lesen → Svelte-Modell → Liste

Vorbild: `lib/models/*.dart`, `lib/services/library_sync_service.dart`.

### 2a Typen

- [ ] `src/lib/core/types.ts`: `ArticleMeta`, `Highlight`, `ArticleNote`. Feldnamen **exakt** wie in den JSON-Dateien der Flutter-Version (Schreibweise der Keys in echten `meta.json`-Dateien gegenprüfen, nicht nur im Dart-Code).

### 2b Rust-Befehl `load_library(root)`

- [ ] Liest in einem Durchgang alle Unterordner von `root` und darin `meta.json`, `highlights.json`, `notes.json` (nicht `content.html`).
- [ ] Gibt pro Artikel die Rohdaten **und** Fehler pro Datei zurück (Datei fehlt / nicht lesbar / kein gültiges JSON), statt beim ersten Fehler abzubrechen.
- [ ] Ordner ohne `meta.json` überspringen und melden.

### 2c Schreibtest `write_json(path, data)`

Lesen allein beweist nicht, dass die App auch speichern darf.

- [ ] Rust-Befehl, der atomar schreibt (`.tmp` + `rename`).
- [ ] Test: eine Datei `_spike-test.json` in den Datenordner schreiben, wieder lesen, löschen.

### 2d Reaktives Modell

- [ ] `src/lib/core/article.svelte.ts`: Klasse `Article` mit `meta`, `highlights`, `notes` als `$state` (Svelte-5-Runen statt der alten `writable`-Stores).
- [ ] `src/lib/core/library.svelte.ts`: `Library` mit `articles = $state<Article[]>([])` und mindestens einem `$derived` (z. B. `tagNames`), um zu prüfen, dass die Ableitung reagiert.
- [ ] Beim Start `load_library` aufrufen und das Modell füllen.

### 2e Einfache Liste

- [ ] Route `/`: Liste mit Titel, `siteName`, `savedAt` und Anzahl der Highlights, Tippen öffnet `/reader/[id]`.
- [ ] Debug-Ansicht: rohes JSON eines Artikels ausklappbar (`<pre>{JSON.stringify(...)}</pre>`).
- [ ] Ladefehler aus 2b sichtbar auflisten.

**Messen**
- [ ] Ladezeit von `load_library` auf dem Handy mit dem echten Datenbestand (Anzahl Artikel + ms notieren).

**Fertig, wenn** alle Artikel der Kopie in der Liste erscheinen, die Ladezeit akzeptabel ist (Richtwert: unter 1 s) und der Schreibtest klappt.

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

---

## Ergebnisse

| Schritt | Ergebnis | Notizen / Workaround |
|---|---|---|
| 0 Grundgerüst auf dem Gerät | | |
| 1a Berechtigung | | |
| 1b Ordnerwahl | | Rückgabe des Pickers: |
| 2b `load_library` | | Artikel: · Ladezeit: ms |
| 2c Schreibtest | | |
| 3 HTML anzeigen | | großer Artikel: MB, Ladezeit: |
| 4a `contentDocument` / Styles | | |
| 4b Highlight einpacken | | |
| 4c Highlight wiederherstellen | | |
| 4d Touch / Auswahl | | |
