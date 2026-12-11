//! Dateizugriff auf den Datenordner.
//!
//! Die Befehle lesen und schreiben nur Rohdaten (JSON als `serde_json::Value`,
//! Text als `String`). Die Prüfung der Felder passiert im Frontend
//! (`src/lib/parse.ts`), damit dort klar ist, was ein Artikel enthält.
//!
//! Geladen wird in drei Stufen, nach dem, was gebraucht wird:
//! 1. `load_library`: nur `meta.json` aller Artikel, für die Liste.
//! 2. `load_annotation_summaries`: im Hintergrund Anzahl und Tags aus
//!    `highlights.json`/`notes.json` aller Artikel.
//! 3. `load_annotations`: Highlights und Notizen eines Artikels vollständig,
//!    beim Öffnen. (`content.html` kommt in Schritt 3 dazu.)

use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::time::Instant;

/// Ein Fehler beim Lesen einer einzelnen Datei eines Artikels.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileError {
    /// Dateiname, z. B. `meta.json`
    file: String,
    /// `unreadable` oder `invalidJson`
    kind: &'static str,
    message: String,
}

/// `meta.json` eines Artikelordners, für die Bibliothek.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RawMeta {
    /// Name des Ordners (= UUID des Artikels)
    id: String,
    meta: Option<Value>,
    errors: Vec<FileError>,
}

/// Ein Unterordner, der übersprungen wurde.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkippedDir {
    name: String,
    reason: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryScan {
    articles: Vec<RawMeta>,
    skipped: Vec<SkippedDir>,
    /// Dauer des Durchgangs in Rust
    elapsed_ms: u128,
}

/// Highlights und Notizen eines Artikels, für die Artikelseite. Fehlt eine
/// Datei, ist das Feld `null` (das ist normal, kein Fehler).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RawAnnotations {
    highlights: Option<Value>,
    notes: Option<Value>,
    errors: Vec<FileError>,
}

/// Kurzfassung der Highlights und Notizen eines Artikels: nur, was die
/// Bibliothek braucht (Anzahl, Tags).
#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AnnotationSummary {
    id: String,
    highlight_count: usize,
    note_count: usize,
    /// Tags aus Highlights und Notizen, ohne Doppelte
    tags: Vec<String>,
    errors: Vec<FileError>,
}

/// Liest eine Datei als Text. `Ok(None)`, wenn sie fehlt.
fn read_file(dir: &Path, file: &str) -> Result<Option<String>, FileError> {
    match fs::read_to_string(dir.join(file)) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(FileError {
            file: file.into(),
            kind: "unreadable",
            message: e.to_string(),
        }),
    }
}

/// Liest eine JSON-Datei. `Ok(None)`, wenn sie fehlt.
fn read_json<T: serde::de::DeserializeOwned>(dir: &Path, file: &str) -> Result<Option<T>, FileError> {
    let Some(text) = read_file(dir, file)? else {
        return Ok(None);
    };
    serde_json::from_str(&text).map(Some).map_err(|e| FileError {
        file: file.into(),
        kind: "invalidJson",
        message: e.to_string(),
    })
}

/// Liest `file` und schreibt einen Fehler nach `errors`, statt abzubrechen.
fn read_json_into<T: serde::de::DeserializeOwned>(
    dir: &Path,
    file: &str,
    errors: &mut Vec<FileError>,
) -> Option<T> {
    read_json(dir, file).unwrap_or_else(|e| {
        errors.push(e);
        None
    })
}

/// Alle Unterordner von `root` (ohne versteckte), als (Pfad, Name).
fn article_dirs(root: &Path) -> Result<Vec<(PathBuf, String)>, String> {
    let mut dirs = Vec::new();
    for entry in fs::read_dir(root).map_err(|e| format!("{}: {e}", root.display()))? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') || !entry.file_type().map(|t| t.is_dir()).unwrap_or(false) {
            continue;
        }
        dirs.push((entry.path(), name));
    }
    Ok(dirs)
}

fn scan_library(root: &Path) -> Result<LibraryScan, String> {
    use rayon::prelude::*;

    let start = Instant::now();
    let results: Vec<Result<RawMeta, SkippedDir>> = article_dirs(root)?
        .into_par_iter()
        .map(|(path, name)| {
            // Direkt öffnen statt vorher `exists()` prüfen: spart einen Dateisystemaufruf.
            let mut errors = Vec::new();
            let meta = read_json_into(&path, "meta.json", &mut errors);
            if meta.is_none() && errors.is_empty() {
                return Err(SkippedDir {
                    name,
                    reason: "keine meta.json".into(),
                });
            }
            Ok(RawMeta {
                id: name,
                meta,
                errors,
            })
        })
        .collect();

    let mut articles = Vec::new();
    let mut skipped = Vec::new();
    for r in results {
        match r {
            Ok(a) => articles.push(a),
            Err(s) => skipped.push(s),
        }
    }
    Ok(LibraryScan {
        articles,
        skipped,
        elapsed_ms: start.elapsed().as_millis(),
    })
}

fn summarize_annotations(path: &Path, id: String) -> AnnotationSummary {
    // Nur die Felder, die gebraucht werden; der Rest wird beim Einlesen übersprungen.
    #[derive(serde::Deserialize)]
    struct Tagged {
        #[serde(default)]
        tags: Vec<String>,
    }

    let mut summary = AnnotationSummary {
        id,
        ..Default::default()
    };
    let highlights: Vec<Tagged> =
        read_json_into(path, "highlights.json", &mut summary.errors).unwrap_or_default();
    let notes: Vec<Tagged> =
        read_json_into(path, "notes.json", &mut summary.errors).unwrap_or_default();
    summary.highlight_count = highlights.len();
    summary.note_count = notes.len();
    let mut tags: Vec<String> = highlights.into_iter().chain(notes).flat_map(|t| t.tags).collect();
    tags.sort();
    tags.dedup();
    summary.tags = tags;
    summary
}

/// Liest `meta.json` aller Artikelordner unter `root` (parallel).
#[tauri::command]
pub async fn load_library(root: PathBuf) -> Result<LibraryScan, String> {
    tauri::async_runtime::spawn_blocking(move || scan_library(&root))
        .await
        .map_err(|e| e.to_string())?
}

/// Liest `highlights.json` und `notes.json` aller Artikelordner und liefert je
/// Artikel nur Anzahl und Tags. Für das Laden im Hintergrund nach `load_library`.
#[tauri::command]
pub async fn load_annotation_summaries(root: PathBuf) -> Result<Vec<AnnotationSummary>, String> {
    use rayon::prelude::*;
    tauri::async_runtime::spawn_blocking(move || {
        Ok(article_dirs(&root)?
            .into_par_iter()
            .map(|(path, name)| summarize_annotations(&path, name))
            .filter(|s| s.highlight_count + s.note_count > 0 || !s.errors.is_empty())
            .collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Liest `highlights.json` und `notes.json` eines Artikelordners vollständig.
#[tauri::command]
pub async fn load_annotations(dir: PathBuf) -> Result<RawAnnotations, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut errors = Vec::new();
        let highlights = read_json_into(&dir, "highlights.json", &mut errors);
        let notes = read_json_into(&dir, "notes.json", &mut errors);
        RawAnnotations {
            highlights,
            notes,
            errors,
        }
    })
    .await
    .map_err(|e| e.to_string())
}

/// Schreibt `data` als JSON nach `path`, atomar über `<path>.tmp` und `rename`.
#[tauri::command]
pub async fn write_json(path: PathBuf, data: Value) -> Result<(), String> {
    let text = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    let mut tmp = path.clone().into_os_string();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);

    let write = || -> std::io::Result<()> {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(text.as_bytes())?;
        file.sync_all()?;
        fs::rename(&tmp, &path)
    };
    write().map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("{}: {e}", path.display())
    })
}

/// Liest eine Textdatei.
#[tauri::command]
pub async fn read_text(path: PathBuf) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))
}

/// Löscht eine Datei.
#[tauri::command]
pub async fn remove_file(path: PathBuf) -> Result<(), String> {
    fs::remove_file(&path).map_err(|e| format!("{}: {e}", path.display()))
}
