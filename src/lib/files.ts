import { invoke } from "@tauri-apps/api/core";
import type { AnnotationSummary, LibraryScan, RawAnnotations } from "#lib/core/types.js";

// Aufrufe der Rust-Befehle aus `src-tauri/src/files.rs`.

/** Liest `meta.json` aller Artikelordner unter `root`. */
export function loadLibrary(root: string): Promise<LibraryScan> {
  return invoke<LibraryScan>("load_library", { root });
}

/** Anzahl und Tags aus `highlights.json`/`notes.json` aller Artikel unter `root`. */
export function loadAnnotationSummaries(root: string): Promise<AnnotationSummary[]> {
  return invoke<AnnotationSummary[]>("load_annotation_summaries", { root });
}

/** `highlights.json` und `notes.json` eines Artikelordners. */
export function loadAnnotations(dir: string): Promise<RawAnnotations> {
  return invoke<RawAnnotations>("load_annotations", { dir });
}

/** Schreibt `data` atomar als JSON nach `path`. */
export function writeJson(path: string, data: unknown): Promise<void> {
  return invoke("write_json", { path, data });
}

export function readText(path: string): Promise<string> {
  return invoke<string>("read_text", { path });
}

export function removeFile(path: string): Promise<void> {
  return invoke("remove_file", { path });
}

export function joinPath(...parts: string[]): string {
  return parts.join("/").replace(/\/+/g, "/");
}

/**
 * Schreibtest (Spike 2c): `_spike-test.json` in `dir` schreiben, wieder lesen,
 * vergleichen und löschen. Wirft bei einem Fehler, liefert sonst die Dauer in ms.
 */
export async function writeTest(dir: string): Promise<number> {
  const start = performance.now();
  const path = joinPath(dir, "_spike-test.json");
  const data = { test: true, writtenAt: new Date().toISOString() };
  await writeJson(path, data);
  const back = JSON.parse(await readText(path));
  await removeFile(path);
  if (JSON.stringify(back) !== JSON.stringify(data)) {
    throw new Error(`Gelesen ≠ geschrieben: ${JSON.stringify(back)}`);
  }
  return Math.round(performance.now() - start);
}
