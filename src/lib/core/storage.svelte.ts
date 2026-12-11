import { invoke } from "@tauri-apps/api/core";
import { settings } from "./settings.svelte.js";

// Speicherzugriff: Berechtigung „Zugriff auf alle Dateien“ und Wahl des Datenordners,
// über das lokale Plugin `src-tauri/plugins/storage-access`. Auf Linux gilt der
// Zugriff immer als erteilt.
// (Nicht `Storage` genannt, das ist schon ein Browser-Typ.)

class StorageAccess {
  /** Zugriff auf alle Dateien erteilt? `null` = noch nicht geprüft. */
  granted = $state<boolean | null>(null);

  async check(): Promise<void> {
    this.granted = await invoke<boolean>("plugin:storage-access|has_all_files_access");
  }

  /**
   * Öffnet die Systemeinstellung „Zugriff auf alle Dateien“ und übernimmt nach
   * der Rückkehr, ob der Zugriff jetzt erteilt ist.
   */
  async request(): Promise<void> {
    this.granted = await invoke<boolean>("plugin:storage-access|request_all_files_access");
  }

  /**
   * Lässt den Nutzer einen Ordner wählen und speichert dessen Dateipfad
   * (z. B. `/storage/emulated/0/Documents/CCR`). Liefert den Pfad, `null` bei Abbruch.
   */
  async chooseFolder(): Promise<string | null> {
    const path = await invoke<string | null>("plugin:storage-access|pick_folder");
    // Zur Prüfung auf Android: kommt ein normaler Pfad zurück?
    console.log("pickFolder →", path);
    if (path) await settings.setDataDir(path);
    return path;
  }
}

export const storage = new StorageAccess();
