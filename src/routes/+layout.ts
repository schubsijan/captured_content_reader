import { redirect } from "@sveltejs/kit";
import { init, isReady } from "#lib/core/index.js";

// Tauri doesn't have a Node.js server to do proper SSR
// so we use adapter-static with a fallback to index.html to put the site in SPA mode
// See: https://svelte.dev/docs/kit/single-page-apps
// See: https://v2.tauri.app/start/frontend/sveltekit/ for more info
export const ssr = false;

// Türsteher: Zustand laden und ohne Ordner oder Berechtigung zum Onboarding.
// Gibt nichts zurück, Seiten lesen direkt aus `#lib/core`.
export async function load({ url }) {
  await init();
  if (!isReady() && url.pathname !== "/onboarding") redirect(307, "/onboarding");
}
