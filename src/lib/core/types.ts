// Datenformat der Artikelordner, Feldnamen exakt wie in den JSON-Dateien der
// Flutter-Version. Datumswerte bleiben ISO-Strings (ohne Zeitzone, lokale Zeit).

/** `meta.json` */
export interface ArticleMeta {
  uuid: string;
  url: string;
  title: string;
  siteName: string | null;
  publishedAt: string | null;
  authors: string[];
  tags: string[];
  savedAt: string;
  /** Wird von Flutter weiter geschrieben, maßgeblich ist `readAt`. */
  isRead: boolean;
  readAt: string | null;
  /** 0 … 1 */
  progress: number;
  note: string | null;
  /** Fehlt in älteren Dateien. */
  readerMode: boolean;
}

export type HighlightType = "highlight" | "underline";

/** Ein Eintrag in `highlights.json` (Array). */
export interface Highlight {
  id: string;
  text: string;
  xpath: string;
  textNodeIndex: number;
  startOffset: number;
  endOffset: number;
  /** z. B. `#30A6E1` */
  color: string;
  /** Fehlt in älteren Dateien, dann `highlight`. */
  type: HighlightType;
  note: string | null;
  /** Fehlt in älteren Dateien. */
  tags: string[];
}

/** Ein Eintrag in `notes.json` (Array). */
export interface ArticleNote {
  id: string;
  content: string;
  createdAt: string;
  tags: string[];
}

// --- Rückgaben der Rust-Befehle aus `src-tauri/src/files.rs` ---

export interface FileError {
  file: string;
  kind: "unreadable" | "invalidJson" | "invalidData";
  message: string;
}

/** `load_library`: `meta.json` eines Artikels */
export interface RawMeta {
  id: string;
  meta: unknown;
  errors: FileError[];
}

export interface SkippedDir {
  name: string;
  reason: string;
}

export interface LibraryScan {
  articles: RawMeta[];
  skipped: SkippedDir[];
  elapsedMs: number;
}

/** `load_annotation_summaries`: Anzahl und Tags aus Highlights und Notizen eines Artikels */
export interface AnnotationSummary {
  id: string;
  highlightCount: number;
  noteCount: number;
  tags: string[];
  errors: FileError[];
}

/** `load_annotations`: Highlights und Notizen eines Artikels, ungeprüft */
export interface RawAnnotations {
  highlights: unknown;
  notes: unknown;
  errors: FileError[];
}
