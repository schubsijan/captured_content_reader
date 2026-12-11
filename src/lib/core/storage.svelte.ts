import { hasAllFilesAccess, pickFolder, requestAllFilesAccess } from "#lib/storage-access.js";
import { settings } from "./settings.svelte.js";

// Speicherzugriff: Berechtigung „Zugriff auf alle Dateien“ und Wahl des Datenordners.
// (Nicht `Storage` genannt, das ist schon ein Browser-Typ.)

class StorageAccess {
  /** Zugriff auf alle Dateien erteilt? `null` = noch nicht geprüft. */
  granted = $state<boolean | null>(null);

  async check(): Promise<void> {
    this.granted = await hasAllFilesAccess();
  }

  /** Öffnet die Systemeinstellung und übernimmt das Ergebnis nach der Rückkehr. */
  async request(): Promise<void> {
    this.granted = await requestAllFilesAccess();
  }

  /** Lässt den Nutzer einen Ordner wählen und speichert ihn. Liefert den Pfad, `null` bei Abbruch. */
  async chooseFolder(): Promise<string | null> {
    const path = await pickFolder();
    // Zur Prüfung auf Android: kommt ein normaler Pfad zurück?
    console.log("pickFolder →", path);
    if (path) await settings.setDataDir(path);
    return path;
  }
}

export const storage = new StorageAccess();
