<script lang="ts">
  // Reader: Artikel-HTML im iframe (Spike, Schritt 3 und 4)
  import { page } from "$app/state";

  const id = $derived(page.params.id);
</script>

<main class="p-4">
  <h1 class="text-xl font-bold">Reader</h1>
  <p class="text-gray-500">Artikel-ID: <code>{id}</code></p>

  <a href="/" class="mt-4 inline-block text-blue-600 underline">← Bibliothek</a>
</main>
