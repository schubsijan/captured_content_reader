<script lang="ts">
  // Reader: Artikel-HTML im iframe (Spike, Schritt 3 und 4)
  import { page } from "$app/state";
  import { library } from "#lib/core/index.js";

  const id = $derived(page.params.id);
  const article = $derived(id ? library.get(id) : undefined);
</script>

<main class="flex flex-col gap-4 p-4">
  <a href="/" class="text-primary underline">← Bibliothek</a>

  {#if article}
    <h1 class="text-xl font-bold">{article.meta.title}</h1>
    <details class="text-xs">
      <summary class="text-muted-foreground">JSON</summary>
      <pre class="bg-muted mt-1 overflow-x-auto rounded p-2">{JSON.stringify(
          { meta: article.meta, highlights: article.highlights, notes: article.notes, errors: article.errors },
          null,
          2,
        )}</pre>
    </details>
  {:else}
    <p class="text-muted-foreground">Artikel <code>{id}</code> nicht gefunden.</p>
  {/if}
</main>
