import { load, type Store } from "@tauri-apps/plugin-store";

// Einstellungen der App, gespeichert in `settings.json` im App-Datenordner.

let store: Promise<Store> | undefined;

function settings(): Promise<Store> {
  store ??= load("settings.json", { defaults: {}, autoSave: false });
  return store;
}

/** Der beim Onboarding gewählte Datenordner, oder `null`. */
export async function getDataDir(): Promise<string | null> {
  return (await (await settings()).get<string>("dataDir")) ?? null;
}

export async function setDataDir(path: string): Promise<void> {
  const s = await settings();
  await s.set("dataDir", path);
  await s.save();
}
