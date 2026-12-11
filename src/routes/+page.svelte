<script lang="ts">
  // Bibliothek: Liste der Artikel (Spike, Schritt 2)
  import { settings } from "#lib/core/index.js";
</script>

<main class="p-4">
  <h1 class="text-xl font-bold">Bibliothek</h1>
  <p class="text-muted-foreground text-sm break-all">Ordner: {settings.dataDir}</p>
  <p class="text-muted-foreground">Noch keine Artikel geladen.</p>

  <nav class="mt-4 flex flex-col gap-2 text-primary underline">
    <a href="/onboarding">→ Onboarding</a>
    <a href="/reader/test-id">→ Reader (test-id)</a>
  </nav>
</main>
