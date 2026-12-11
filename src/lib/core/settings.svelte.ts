import { load as loadStore, type Store } from "@tauri-apps/plugin-store";

// Einstellungen der App, gespeichert in `settings.json` im App-Datenordner.

class Settings {
  /** Der beim Onboarding gewählte Datenordner, oder `null`. */
  dataDir = $state<string | null>(null);

  #store: Promise<Store> | undefined;

  #getStore(): Promise<Store> {
    this.#store ??= loadStore("settings.json", { defaults: {}, autoSave: false });
    return this.#store;
  }

  /** Liest die gespeicherten Einstellungen in den Zustand. */
  async load(): Promise<void> {
    const store = await this.#getStore();
    this.dataDir = (await store.get<string>("dataDir")) ?? null;
  }

  async setDataDir(path: string): Promise<void> {
    const store = await this.#getStore();
    await store.set("dataDir", path);
    await store.save();
    this.dataDir = path;
  }
}

export const settings = new Settings();
