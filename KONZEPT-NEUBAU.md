# Konzept: Neubau mit Tauri 2 + Svelte 5

Stand: 2026-12-06 · Status: Konzept, noch nicht umgesetzt

## 1. Ziel

Der Captured Content Reader wird mit einem neuen Techstack neu gebaut.

- **Zielplattformen:** nur noch **Android** und **Linux**.
- **Funktionsumfang:** alle bisherigen Funktionen bleiben erhalten (Import aus dem Browser-Add-on, Bibliothek, Reader mit Highlights, Notizen, Tags, Autoren, Metadaten bearbeiten, Reader-Einstellungen, Onboarding mit Ordnerwahl).
- **Daten:** Die bestehende Ordnerstruktur bleibt **unverändert kompatibel**. Ein Umstieg erfordert keine Datenmigration.

## 2. Ausgangslage (Flutter-Version)

| Bereich | Umsetzung heute |
|---|---|
| Datenhaltung | Dateien zuerst: `<datenordner>/<uuid>/` mit `content.html`, `meta.json`, `notes.json`, `highlights.json`. SQLite (drift) ist ein abgeleiteter, neu aufbaubarer Index. |
| Import | Add-on lädt HTML in den Download-Ordner und zeigt den Link `capturedcontentreader://import?file=…`. Ein Android-Foreground-Service (`flutter_background_service`) fragt bis zu 120 s den Download-Ordner ab, übernimmt die Datei und zeigt eine Benachrichtigung. |
| Reader | `webview_flutter` + ca. 1.500 Zeilen eigenes JS (`highlight.js`, `reader_settings.js`, `scroll_listener.js`, UI mit Van.js), Kommunikation über einen JS-Channel. |
| State | Riverpod-Provider, die nach Änderungen neu laden. |

**Hauptproblem:** `webview_flutter` unterstützt **kein Linux**. Damit fehlt auf Linux der Kern der App, der Reader mit den Highlights. In Flutter gibt es dafür keine gute Lösung.

## 3. Entscheidung: Tauri 2 + Svelte 5 + Tailwind

**Begründung**

- Die Reader-Logik ist ohnehin Web-Code. Wenn die ganze App ein WebView ist, läuft der Reader auf beiden Plattformen mit derselben Technik (Linux: WebKitGTK, Android: System-WebView).
- Das Browser-Add-on ist bereits Svelte 5 + Tailwind v4 + Vite. Beide Projekte nutzen damit denselben Stack und dieselbe Denkweise.
- UI-Definition in HTML/Svelte statt Flutter-Widgets (bessere Entwicklererfahrung).
- Der Code-Generator-Ballast entfällt (`freezed`, `drift_dev`, `build_runner`).

**Verworfene Alternativen**

| Alternative | Grund |
|---|---|
| Bei Flutter bleiben | WebView auf Linux ist die Schwachstelle von Flutter, nur mit Behelfslösungen (separates Fenster, CEF) |
| Kotlin Multiplatform + Compose | Desktop-WebView nur über JCEF (mitgeliefertes Chromium, über 100 MB) |
| Go + Wails | Kein stabiler Android-Support |

**Rust und Kotlin auf ein Minimum beschränken:** Die Logik liegt in TypeScript und nutzt Tauri-Plugins. Rust kommt nur dort zum Einsatz, wo es nötig ist (Plugin-Registrierung, Import-Server, wenige Befehle für Dateien und Performance). Kotlin dient nur der Android-Berechtigung.

## 4. Import

### 4.1 Android: Download + Deep Link (bleibt)

Aus einem Firefox-Add-on auf Android kann man kaum etwas direkt an eine App übergeben. Dateien über `navigator.share` zu teilen ist unzuverlässig. **Download + Deep Link bleibt der robusteste Weg.**

Vereinfachung gegenüber heute: Der Link erscheint im Add-on erst nach dem Download, die Datei ist beim Antippen in der Regel schon fertig. Deshalb **kein Foreground-Service** mehr. Die App prüft beim Deep Link, wartet notfalls einige Sekunden, übernimmt die Datei und zeigt eine Benachrichtigung.

- Plugins: `@tauri-apps/plugin-deep-link` (Kaltstart über `getCurrent()`, laufende App über `onOpenUrl()`), `@tauri-apps/plugin-notification`.
- Fremde Dateien in `Download/` lesen erfordert weiterhin `MANAGE_EXTERNAL_STORAGE`. Für eine selbst installierte App ist das in Ordnung, nicht aber für den Play Store. Die Berechtigung wird über ein kleines Kotlin-Stück angefragt (öffnet die Einstellungsseite).
- Einen HTTP-Server auf Android gibt es nicht: Er bräuchte einen dauerhaften Foreground-Service, und neuere Android-Versionen begrenzen solche Dienste zunehmend.

### 4.2 Linux: lokaler HTTP-Server (ähnlich Zotero), Deep Link als Fallback

- Die App läuft mit Tray-Icon im Hintergrund (Tauri: Tray + Autostart).
- Ein Server auf `127.0.0.1:<port>` nimmt `POST /import` entgegen. Rust (`tiny_http` o. ä., ca. 50 Zeilen) reicht das HTML per Event (`import-received`) an TS weiter.
- **Sicherheit:** Jede Webseite kann `localhost` ansprechen. Deshalb gilt:
  - geheimes Token im Header `X-CCR-Token`, das man beim Einrichten einmal ins Add-on kopiert,
  - zusätzlich wird die `Origin` geprüft (`moz-extension://…`).
- Für den Fallback registriert eine `.desktop`-Datei das Schema `capturedcontentreader://`.

### 4.3 Änderung im Add-on

Das Add-on versucht zuerst den Server und nimmt sonst den Download + Deep Link. Eine Plattform-Weiche ist nicht nötig.

```js
// src/lib/transport.js (Add-on); fetch im Background-Script, nicht im Content-Script
export async function deliver(html, filename) {
  const { ccrToken } = await browser.storage.local.get('ccrToken');
  if (ccrToken) {
    try {
      const r = await fetch('http://127.0.0.1:23120/import', {
        method: 'POST', headers: { 'X-CCR-Token': ccrToken }, body: html,
        signal: AbortSignal.timeout(1500),
      });
      if (r.ok) return { via: 'server' };
    } catch {}
  }
  triggerDownload(html, filename);
  return { via: 'download', deepLink: `capturedcontentreader://import?file=${encodeURIComponent(filename)}` };
}
```

### 4.4 Gemeinsamer Kern

Beide Wege münden in `ingestHtml(html)`, eine Portierung von `article_ingestion_service.dart`:
1. `<script id="cleanread-meta">` auslesen,
2. UUID erzeugen,
3. `content.html` und `meta.json` in den Artikelordner schreiben,
4. den neuen Artikel ins Modell aufnehmen.

## 5. Datenmodell

### 5.1 Dateien (unverändert, Wahrheit)

```
<datenordner>/<uuid>/
  content.html       # SingleFile-Ausgabe vom Add-on
  meta.json          # ArticleMeta
  notes.json         # ArticleNote[]
  highlights.json    # Highlight[]
```

Die Formate bleiben **exakt** wie in der Flutter-Version:

- **ArticleMeta:** `uuid, url, title, siteName?, publishedAt?, authors[], tags[], savedAt, readAt?, progress, note?, readerMode`
- **ArticleNote:** `id, content, createdAt, tags[]`
- **Highlight:** `id, text, xpath, textNodeIndex, startOffset, endOffset, color, type ('highlight'|'underline'), note?, tags[]`

### 5.2 Laufzeit: reaktives Objektmodell statt SQLite

Grundidee (Svelte-Weg): **Die Dateien sind die Speicherung, das `$state`-Modell im Speicher ist der Index.** Abgeleitete Daten (Tag-Liste, Ungelesen usw.) sind `$derived`, nicht SQL. **SQLite entfällt.**

```ts
// core/article.svelte.ts
export class Article {
  meta = $state<ArticleMeta>()!;
  highlights = $state<Highlight[]>([]);
  notes = $state<ArticleNote[]>([]);
  // + Speicherstatus, readOnly → siehe Abschnitt 7
}

// core/library.svelte.ts
class Library {
  articles = $state<Article[]>([]);
  byId     = $derived(new Map(this.articles.map((a) => [a.id, a])));
  tags     = $derived.by(() => /* Map<tag, TagUse[]> über meta.tags, highlights[].tags, notes[].tags */);
  tagNames = $derived([...this.tags.keys()].sort((a, b) => a.localeCompare(b)));
  unread   = $derived(this.articles.filter((a) => !a.meta.readAt));
}
export const library = new Library();
```

**Datenfluss am Beispiel „Tag zu einem Highlight hinzufügen“:**

```svelte
<TagInput bind:tags={highlight.tags} suggestions={library.tagNames} />
<!-- intern: tags.push(t) -->
```

`tags.push(t)` löst vier Dinge aus:
1. Die UI aktualisiert sich.
2. `library.tags` berechnet sich neu (Tag-Übersicht, Autovervollständigung).
3. Andere Ansichten aktualisieren sich, weil sie **dasselbe Objekt** anzeigen.
4. Der Autosave-Effect des Artikels schreibt `highlights.json`.

Es braucht dafür weder Service noch Provider noch Neuladen.

- Kleine Methoden auf `Article` (z. B. `addTag()`) nur dort, wo Regeln gelten (Tags trimmen, keine Duplikate). Sie ändern nur `$state` und speichern nicht selbst.
- Im Reader wird der Artikel per `setContext('article', …)` an die Kind-Komponenten weitergegeben.

### 5.3 Laden beim Start

Beim Start werden `meta`, `highlights` und `notes` **aller** Artikel in den Speicher geladen, `content.html` nicht. Ein einzelner Rust-Befehl `load_library(root)` liest alles in einem Durchgang (ca. 40 Zeilen). Das vermeidet tausende IPC-Aufrufe über `plugin-fs`, die auf Android spürbar langsam wären.

### 5.4 Grenzen

- Ausgelegt auf einige hundert bis wenige tausend Artikel. Bei zehntausenden käme wieder ein Index (SQLite) hinzu.
- Volltextsuche im Artikeltext würde SQLite FTS **nur als Suchindex** zurückbringen, nicht als Datenmodell.

## 6. Reader

### 6.1 Artikel als `srcdoc`-iframe

- Die App liest `content.html` und setzt den Inhalt mit `<iframe srcdoc={html} sandbox="allow-same-origin">`.
- Das iframe hat **dieselbe Herkunft** wie die App, daher hat Svelte direkten Zugriff auf `iframe.contentDocument`: kein `postMessage`, keine JSON-Bridge, kein Einschleusen von Skripten.
- Ohne `allow-scripts` kann die gespeicherte Seite kein JS ausführen. SingleFile entfernt Skripte ohnehin (`blockScripts`).
- Der Inhalt ist vom CSS der App getrennt: Tailwinds Reset (Preflight) zerstört das Layout des Artikels nicht.

### 6.2 Aufteilung von `highlight.js`

| Teil | Ort | Technik |
|---|---|---|
| Highlight-Engine: eigene Auswahl per Long-Press, Ausrichtung an Wortgrenzen, Range bauen, `<mark>` einpacken, XPath-Serialisierung, Wiederherstellen, Auto-Scroll | TS-Modul, arbeitet auf dem iframe-Dokument | **ohne Framework**, als **Portierung** des bestehenden Codes (die Touch-Feinheiten bleiben erhalten) |
| Farbmenü, Highlight-Detail (Notiz, Tags), Highlight-Liste | Svelte-Komponenten **über** dem iframe | Svelte + Tailwind |
| Anfasser und Lupe | Svelte-Overlay, positioniert über `getClientRects()` plus Versatz des iframe | Svelte + Tailwind |

Die Engine liest Highlights aus `Article.highlights` und meldet Änderungen am DOM (neues Highlight, Farbe, Löschen) per Callback. Sie ist **nicht** Eigentümerin der Daten. Aufteilung des Ports: `selection.ts`, `anchoring.ts`, `wrap.ts`.

### 6.3 Reader-Einstellungen

- Heute setzt `applySettings` auf **jedes** Element Inline-Styles mit `!important`. Künftig gibt es **ein** `<style id="cr-reader">` im iframe mit CSS-Variablen (`--cr-fs`, `--cr-lh`, `--cr-ff`, `--cr-bg`, `--cr-fg`, `--cr-m`).
- Die Einstellungen sind `$state`. Ein `$effect` schreibt das CSS ins iframe, ein Regler wirkt sofort.
- Gespeichert wird über `@tauri-apps/plugin-store` (`settings.json`) statt im `localStorage` des WebViews.

## 7. Speichern und Fehlerbehandlung (schlanke Variante)

Grundsatz: **Der Zustand im Speicher hat zur Laufzeit Vorrang und wird nie zurückgerollt.** Schlägt das Schreiben fehl, wird das sichtbar gemacht und erneut versucht. Zurückrollen würde Eingaben verwerfen, und lokale Schreibfehler sind fast nie vorübergehend.

Für den Start (ca. 100 Zeilen):

1. **Autosave per `$effect`**, ein Effect pro Artikel und Datei (`meta`/`highlights`/`notes`). Er vergleicht mit dem zuletzt geschriebenen Stand und bündelt Änderungen (300 ms).
2. **Atomar schreiben:** in `.tmp` schreiben, dann umbenennen. Ein eigener Rust-Befehl `write_json` gibt **strukturierte Fehlerarten** zurück (`permissionDenied`, `dirMissing`, `storageFull`, `other`), weil `plugin-fs` nur Fehlertexte liefert.
3. **Speicherstatus als `$state`** pro Artikel und Datei (`saved` | `pending` | `failed`), daraus abgeleitet `library.saveProblem`. **Ein** Banner im Layout zeigt „Nicht gespeichert, Erneut versuchen“. Komponenten, die Daten ändern, enthalten keine Fehlerbehandlung.
4. **Erneut versuchen**, wenn die App in den Vordergrund kommt, nach erteilter Berechtigung und per Button.
5. **`readOnly` bei unlesbaren Dateien:** Eine beschädigte `highlights.json` wird **nie** still durch `[]` ersetzt und überschrieben. Der heutige Code (`catch … return []`) hat dieses Risiko.
6. **Sofort speichern, wenn die App in den Hintergrund geht** (`visibilitychange` → `hidden`), weil Android die App sonst während der 300-ms-Wartezeit beenden kann.
7. **Artikelordner extern gelöscht** (`dirMissing` am Artikelordner): nicht neu anlegen, sondern nachfragen.

**Konflikte (Syncthing):** Vorerst gewinnt der letzte Schreibvorgang. Syncthings `.sync-conflict`-Dateien werden erkannt und in der App angezeigt.

**Spätere Erweiterungen, nur bei echtem Bedarf:**
- **Outbox:** Gescheiterte Schreibvorgänge werden im privaten App-Ordner gesichert und beim Start erneut versucht.
- Automatische Wiederholung mit wachsenden Pausen.
- Konflikterkennung über die erwartete `mtime` beim Schreiben, Drei-Wege-Abgleich per `id` für Highlights und Notizen.
- **Wechsel auf Automerge** (CRDT, `automerge-repo` + eigener Storage-Adapter + `automerge-repo-svelte-store`), falls derselbe Artikel häufig auf beiden Geräten parallel geändert wird. Preis: keine lesbaren JSON-Dateien mehr, Migration nötig. Das Modell aus `Article`, `$state` und `$derived` bleibt gleich, nur die Speicherschicht wird ausgetauscht.

**Geprüfte Alternativen:** Svelte bringt bewusst keine Speicherschicht mit. Dateibasierte Apps (Obsidian, Logseq) schreiben sie ebenfalls selbst.

| Alternative | Grund für die Ablehnung |
|---|---|
| TinyBase | Der Datei-Persister schreibt eine einzige JSON-Datei, das passt nicht zu den Ordnern pro Artikel |
| RxDB, PowerSync, ElectricSQL | Auf Server ausgelegt, überdimensioniert |
| `plugin-store` | Nur für Einstellungen geeignet |

## 8. Styling: Tailwind v4

- Gleiches Setup wie im Add-on (`@tailwindcss/vite`, `@import "tailwindcss"`).
- Tailwind wirkt in der App-UI und in den Overlays, **nicht** im Artikel-iframe. Dort gibt es nur eingefügtes normales CSS (Reader-Einstellungen, `<mark>`-Styles).
- Highlight-Farben werden einmal als `@theme`-Variablen definiert und von App und Reader-CSS gemeinsam genutzt.
- Tailwind v4 braucht Chrome 111+ bzw. Safari 16.4+. Auf Linux (WebKitGTK) und im aktuellen Android-System-WebView ist das gegeben. Für alte Geräte ohne WebView-Updates wäre Tailwind v3 die Ausweichlösung.
- Optional später: ein gemeinsames UI-Paket mit dem Add-on (pnpm-Workspace mit `packages/ui`, `apps/addon`, `apps/reader`), sobald es genug gemeinsame Komponenten gibt (TagInput, Formular für Metadaten und Autoren).

## 9. Projektstruktur

```
ccr/
├── src/
│   ├── lib/
│   │   ├── core/
│   │   │   ├── article.svelte.ts    # Article-Klasse ($state)
│   │   │   ├── library.svelte.ts    # Library + $derived-Indizes
│   │   │   ├── persist.svelte.ts    # Autosave, Speicherstatus, Retry
│   │   │   ├── ingest.ts            # HTML → Artikelordner
│   │   │   └── import.ts            # Deep Link + Server-Event → ingest
│   │   ├── reader/
│   │   │   ├── engine/              # Port von highlight.js (selection, anchoring, wrap)
│   │   │   ├── ArticleFrame.svelte
│   │   │   ├── HighlightMenu.svelte
│   │   │   ├── Handles.svelte
│   │   │   ├── ReaderSettings.svelte
│   │   │   └── settings.svelte.ts
│   │   └── shared/                  # TagInput, SaveBanner, …
│   └── routes/                      # Bibliothek, Reader, Tags, Onboarding
└── src-tauri/
    ├── src/lib.rs                   # Plugins, load_library, write_json, Import-Server (desktop)
    ├── capabilities/default.json
    └── gen/android/…                # Kotlin: MANAGE_EXTERNAL_STORAGE
```

**Verwendete Plugins:** `fs`, `deep-link`, `notification`, `store`, `opener`, auf Desktop zusätzlich Tray und Autostart.

**Grobe Verteilung (geschätzt):**

| Schicht | Anteil |
|---|---|
| Svelte-UI | ca. 60 % |
| TS-Kern | ca. 35 % |
| Rust | ca. 150 Zeilen (Registrierung, `load_library`, `write_json`, Server) |
| Kotlin | ca. 30 Zeilen |

## 10. Risiken: im Prototyp zuerst prüfen

1. **Android-Dateizugriff:** Kann Tauri mit `MANAGE_EXTERNAL_STORAGE` frei in `/storage/emulated/0/...` lesen und schreiben (Scopes von `plugin-fs` bzw. eigene Rust-Befehle)? Liefert `downloadDir()` dort den richtigen Pfad?
2. **Deep Link beim Kaltstart** auf Android und Linux.
3. **Highlight-Engine im `srcdoc`-iframe:**
   - Textauswahl, Touch und Long-Press unter WebKitGTK und im Android-WebView,
   - Ziehen der Anfasser über die Grenze des iframe hinweg (Pointer Capture auf dem Overlay).
4. **Große Artikel per `srcdoc`:** SingleFile bettet Bilder als Base64 ein, das ergibt mehrere MB. Alternative: eine Blob-URL (gleiche Herkunft).
5. **Ladezeit von `load_library`** auf Android, gemessen mit einer Kopie des echten Datenordners.

## 11. Nächste Schritte

1. **Prototyp:** Tauri-2-Projekt mit Svelte und Tailwind, das
   - den bestehenden Datenordner per `load_library` einliest,
   - einen Artikel im `srcdoc`-iframe anzeigt,
   - Highlights wiederherstellt,
   - auf den Deep Link reagiert.

   Das deckt die Risiken 1 bis 5 ab.
2. Highlight-Engine portieren, Overlays in Svelte.
3. Persistenz (Abschnitt 7) und Reader-Einstellungen.
4. Bibliothek, Tags, Notizen, Metadaten-Dialog, Onboarding.
5. Linux-Import-Server mit Tray und Autostart, Transport-Fallback im Add-on.
6. Android-Build mit Kotlin-Berechtigung, Benachrichtigungen.

## 12. Offene Fragen

- Wie oft wird derselbe Artikel auf beiden Geräten geändert, bevor Syncthing abgleicht? Das entscheidet, ob später auf Automerge gewechselt wird.
- Ein neues Repository oder ein Unterordner in diesem Repo?
- Soll das Token für den Import-Server in der App angezeigt und im Add-on eingefügt werden, oder gibt es einen einfacheren Kopplungsweg?
