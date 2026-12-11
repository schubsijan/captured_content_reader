import type { ArticleMeta, ArticleNote, FileError, Highlight, RawMeta } from "./types.js";
import { ParseError, parseHighlights, parseMeta, parseNotes } from "#lib/parse.js";
import { joinPath, loadAnnotations } from "#lib/files.js";

// Ein Artikel. `meta` ist immer geladen (für die Bibliothek), Highlights und
// Notizen erst, wenn der Artikel geöffnet wird. Autosave kommt später.

/** Führt `fn` aus und hängt einen `ParseError` als Dateifehler an `errors` an. */
function attempt<T>(file: string, errors: FileError[], fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    if (!(e instanceof ParseError)) throw e;
    errors.push({ file, kind: "invalidData", message: e.message });
    return undefined;
  }
}

export class Article {
  /** Ordnername = UUID */
  readonly id: string;
  /** Pfad des Artikelordners */
  readonly dir: string;
  meta = $state() as ArticleMeta;
  /** `null` = noch nicht geladen (siehe `loadAnnotations`) */
  highlights = $state<Highlight[] | null>(null);
  notes = $state<ArticleNote[] | null>(null);
  /** Fehler beim Lesen oder Prüfen einzelner Dateien. */
  errors = $state<FileError[]>([]);

  private constructor(id: string, dir: string, meta: ArticleMeta, errors: FileError[]) {
    this.id = id;
    this.dir = dir;
    this.meta = meta;
    this.errors = errors;
  }

  /**
   * Baut einen Artikel aus der `meta.json` von `load_library`. Liefert `null`,
   * wenn sie unbrauchbar ist; die Fehler landen dann in `failed`.
   */
  static fromRaw(raw: RawMeta, root: string, failed: FileError[]): Article | null {
    const errors = [...raw.errors];
    const meta = raw.meta == null ? undefined : attempt("meta.json", errors, () => parseMeta(raw.meta));
    if (!meta) {
      failed.push(...errors);
      return null;
    }
    return new Article(raw.id, joinPath(root, raw.id), meta, errors);
  }

  /** Lädt Highlights und Notizen, falls noch nicht geschehen. */
  async loadAnnotations(): Promise<void> {
    if (this.highlights && this.notes) return;
    const raw = await loadAnnotations(this.dir);
    const errors = [...raw.errors];
    this.highlights =
      raw.highlights == null
        ? []
        : (attempt("highlights.json", errors, () => parseHighlights(raw.highlights)) ?? []);
    this.notes =
      raw.notes == null ? [] : (attempt("notes.json", errors, () => parseNotes(raw.notes)) ?? []);
    const others = this.errors.filter((e) => e.file !== "highlights.json" && e.file !== "notes.json");
    this.errors = [...others, ...errors];
  }
}
