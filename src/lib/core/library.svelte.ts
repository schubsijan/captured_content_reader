import { Article } from "./article.svelte.js";
import { settings } from "./settings.svelte.js";
import type { AnnotationSummary, FileError, SkippedDir } from "./types.js";
import { loadAnnotationSummaries, loadLibrary } from "#lib/files.js";

// Alle Artikel aus dem Datenordner. Geladen wird in zwei Stufen:
// 1. `load()`: nur `meta.json`, danach ist die Liste da.
// 2. gleich danach im Hintergrund Anzahl und Tags der Highlights und Notizen
//    (`summaries`). Wer die Tags braucht, wartet auf `annotationsReady`.

export interface ArticleError extends FileError {
  articleId: string;
}

class Library {
  articles = $state<Article[]>([]);
  /** Ordner ohne `meta.json` */
  skipped = $state<SkippedDir[]>([]);
  /** Artikel, die wegen einer unbrauchbaren `meta.json` fehlen. */
  failed = $state<ArticleError[]>([]);
  /** Fehler beim Lesen des Ordners selbst. */
  error = $state<string | null>(null);
  loading = $state(false);
  /** Messwerte des letzten Ladens: Rust allein und insgesamt (inkl. Brücke und Prüfung). */
  timing = $state<{ rustMs: number; totalMs: number; annotationsMs?: number } | null>(null);

  /** Anzahl und Tags der Highlights und Notizen je Artikel-ID (nur Artikel, die welche haben). */
  summaries = $state<Record<string, AnnotationSummary>>({});
  /** `true`, sobald `summaries` vollständig ist. */
  annotationsLoaded = $state(false);
  /** Erfüllt, sobald `summaries` vollständig ist (oder das Laden fehlschlug). */
  annotationsReady: Promise<void> = Promise.resolve();

  /** Ordner, aus dem `articles` stammt. */
  #loadedFrom: string | null = null;
  /** Zählt Ladevorgänge, damit ein veraltetes Hintergrundladen nichts überschreibt. */
  #generation = 0;

  /** Neueste zuerst */
  sorted = $derived(this.articles.toSorted((a, b) => b.meta.savedAt.localeCompare(a.meta.savedAt)));

  /** Alle Tags aus Metadaten, Highlights und Notizen, alphabetisch. Vollständig erst mit `annotationsLoaded`. */
  tagNames = $derived(
    [
      ...new Set([
        ...this.articles.flatMap((a) => a.meta.tags),
        ...Object.values(this.summaries).flatMap((s) => s.tags),
      ]),
    ].toSorted((a, b) => a.localeCompare(b)),
  );

  /** Alle Dateifehler, auch die von geladenen Artikeln und aus den Kurzfassungen */
  allErrors = $derived([
    ...this.failed,
    ...this.articles.flatMap((a) => a.errors.map((e) => ({ ...e, articleId: a.id }))),
    ...Object.values(this.summaries).flatMap((s) => s.errors.map((e) => ({ ...e, articleId: s.id }))),
  ]);

  get(id: string): Article | undefined {
    return this.articles.find((a) => a.id === id);
  }

  /** Lädt neu, wenn noch nichts oder ein anderer Ordner geladen ist. */
  async ensureLoaded(): Promise<void> {
    if (settings.dataDir && this.#loadedFrom !== settings.dataDir) await this.load();
  }

  /** Lädt die Metadaten und startet danach das Laden der Kurzfassungen im Hintergrund. */
  async load(): Promise<void> {
    const root = settings.dataDir;
    if (!root) return;
    const generation = ++this.#generation;
    this.loading = true;
    this.error = null;
    const start = performance.now();
    try {
      const scan = await loadLibrary(root);
      const articles: Article[] = [];
      const failed: ArticleError[] = [];
      for (const raw of scan.articles) {
        const errors: FileError[] = [];
        const article = Article.fromRaw(raw, root, errors);
        if (article) articles.push(article);
        else failed.push(...errors.map((e) => ({ ...e, articleId: raw.id })));
      }
      this.articles = articles;
      this.skipped = scan.skipped;
      this.failed = failed;
      this.timing = { rustMs: scan.elapsedMs, totalMs: Math.round(performance.now() - start) };
      this.#loadedFrom = root;
      console.log(
        `load_library: ${articles.length} Artikel, ${scan.skipped.length} übersprungen, ` +
          `${failed.length} Fehler · Rust ${scan.elapsedMs} ms, gesamt ${this.timing.totalMs} ms`,
      );
      // Nicht abwarten: Die Liste soll sofort erscheinen.
      this.annotationsReady = this.#loadSummaries(root, generation, start);
    } catch (e) {
      this.error = String(e);
    } finally {
      this.loading = false;
    }
  }

  async #loadSummaries(root: string, generation: number, start: number): Promise<void> {
    this.annotationsLoaded = false;
    try {
      const list = await loadAnnotationSummaries(root);
      if (generation !== this.#generation) return;
      this.summaries = Object.fromEntries(list.map((s) => [s.id, s]));
      if (this.timing) this.timing.annotationsMs = Math.round(performance.now() - start);
      console.log(`load_annotation_summaries: ${list.length} Artikel mit Highlights/Notizen, fertig nach ${this.timing?.annotationsMs} ms`);
    } catch (e) {
      if (generation === this.#generation) this.error = `Highlights/Notizen: ${e}`;
    } finally {
      if (generation === this.#generation) this.annotationsLoaded = true;
    }
  }
}

export const library = new Library();
