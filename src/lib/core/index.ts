import { settings } from "./settings.svelte.js";
import { storage } from "./storage.svelte.js";
import { library } from "./library.svelte.js";

export { settings, storage, library };

let initialized: Promise<void> | undefined;

/**
 * Lädt den Zustand der App in fester Reihenfolge. Läuft nur beim ersten Aufruf,
 * spätere Aufrufe warten auf denselben Durchlauf. Schlägt er fehl, wird beim
 * nächsten Aufruf neu versucht.
 */
export function init(): Promise<void> {
  initialized ??= (async () => {
    await settings.load();
    await storage.check();
    if (isReady()) await library.ensureLoaded();
  })().catch((e) => {
    initialized = undefined;
    throw e;
  });
  return initialized;
}

/** Bereit für die Bibliothek: Ordner gewählt und Zugriff erteilt. */
export function isReady(): boolean {
  return settings.dataDir !== null && storage.granted === true;
}
