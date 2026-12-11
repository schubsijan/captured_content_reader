import { redirect } from "@sveltejs/kit";
import { getDataDir } from "#lib/settings.js";
import { hasAllFilesAccess } from "#lib/storage-access.js";

// Startlogik: Ohne gespeicherten Ordner oder ohne Berechtigung geht es zum Onboarding.
export async function load() {
  const [dataDir, granted] = await Promise.all([getDataDir(), hasAllFilesAccess()]);
  if (!dataDir || !granted) redirect(307, "/onboarding");
  return { dataDir };
}
