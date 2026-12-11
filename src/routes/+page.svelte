<script lang="ts">
  // Bibliothek: Liste der Artikel (Spike, Schritt 2)
  import { Button } from "#lib/components/ui/button/index.js";
  import { library, settings } from "#lib/core/index.js";
  import { writeTest } from "#lib/files.js";
  import type { Article } from "#lib/core/article.svelte.js";
  import VirtualList from "#lib/components/virtual-list.svelte";

  let writeResult = $state<string | null>(null);

  async function runWriteTest() {
    writeResult = "läuft …";
    try {
      writeResult = `✓ geschrieben, gelesen, gelöscht in ${await writeTest(settings.dataDir!)} ms`;
    } catch (e) {
      writeResult = `✗ ${e}`;
    }
  }

  const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" });
  const formatDate = (iso: string) => dateFormat.format(new Date(iso));
</script>

<main class="flex flex-col gap-4 p-4">
  <header>
    <h1 class="text-xl font-bold">Bibliothek</h1>
    <p class="text-muted-foreground text-sm break-all">Ordner: {settings.dataDir}</p>
    <nav class="text-primary text-sm underline"><a href="/onboarding">→ Onboarding</a></nav>
  </header>

  <section class="bg-muted rounded-md p-3 text-sm">
    {#if library.loading}
      <p>Lädt …</p>
    {:else if library.error}
      <p class="text-destructive">Ordner nicht lesbar: {library.error}</p>
    {:else}
      <p>
        {library.articles.length} Artikel ·
        {library.annotationsLoaded ? `${library.tagNames.length} Tags` : "Tags werden geladen …"} ·
        {library.skipped.length} Ordner übersprungen
      </p>
      {#if library.timing}
        <p>
          Ladezeit: Rust {library.timing.rustMs} ms, gesamt {library.timing.totalMs} ms
          {#if library.timing.annotationsMs}· Highlights/Notizen nach {library.timing.annotationsMs} ms{/if}
        </p>
      {/if}
    {/if}
    <div class="mt-2 flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" onclick={() => library.load()} disabled={library.loading}>
        Neu laden
      </Button>
      <Button size="sm" variant="outline" onclick={runWriteTest}>Schreibtest</Button>
      {#if writeResult}<span>{writeResult}</span>{/if}
    </div>
  </section>

  {#if library.allErrors.length || library.skipped.length}
    <details class="text-sm">
      <summary class="text-destructive">
        {library.allErrors.length} Ladefehler, {library.skipped.length} übersprungene Ordner
      </summary>
      <ul class="mt-2 flex flex-col gap-1">
        {#each library.allErrors as e, i (i)}
          <li class="break-all">
            <code>{e.articleId}/{e.file}</code> ({e.kind}): {e.message}
          </li>
        {/each}
        {#each library.skipped as s (s.name)}
          <li class="text-muted-foreground break-all"><code>{s.name}</code>: {s.reason}</li>
        {/each}
      </ul>
    </details>
  {/if}

  {#snippet row(article: Article)}
    <a href="/reader/{article.id}" class="flex h-full flex-col justify-center border-b">
      <p class="line-clamp-2 leading-snug font-medium">{article.meta.title}</p>
      <p class="text-muted-foreground truncate text-sm">
        {article.meta.siteName ?? "–"} · {formatDate(article.meta.savedAt)}
        {#if library.summaries[article.id]?.highlightCount}
          · {library.summaries[article.id].highlightCount} Highlights
        {/if}
        {#if article.errors.length}<span class="text-destructive">· Fehler</span>{/if}
      </p>
    </a>
  {/snippet}
  <VirtualList items={library.sorted} itemHeight={80} key={(a) => a.id} {row} />
</main>
