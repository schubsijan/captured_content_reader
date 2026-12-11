import { library } from "#lib/core/index.js";

// Türsteher: Highlights und Notizen des Artikels laden, bevor die Seite erscheint.
// `parent()` abwarten, damit das Layout die Bibliothek schon geladen hat.
export async function load({ params, parent }) {
  await parent();
  await library.get(params.id)?.loadAnnotations();
}
