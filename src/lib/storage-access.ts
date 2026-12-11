import { invoke } from "@tauri-apps/api/core";

// Aufrufe an das lokale Plugin `src-tauri/plugins/storage-access`.
// Auf Linux liefern beide immer `true`.

/** Hat die App Zugriff auf alle Dateien? */
export function hasAllFilesAccess(): Promise<boolean> {
  return invoke<boolean>("plugin:storage-access|has_all_files_access");
}

/**
 * Öffnet die Systemeinstellung „Zugriff auf alle Dateien“ und liefert nach der
 * Rückkehr, ob der Zugriff jetzt erteilt ist.
 */
export function requestAllFilesAccess(): Promise<boolean> {
  return invoke<boolean>("plugin:storage-access|request_all_files_access");
}

/**
 * Lässt den Nutzer einen Ordner wählen und liefert dessen Dateipfad
 * (z. B. `/storage/emulated/0/Documents/CCR`), `null` bei Abbruch.
 */
export function pickFolder(): Promise<string | null> {
  return invoke<string | null>("plugin:storage-access|pick_folder");
}
