<script lang="ts" generics="T">
  // Liste, die nur die sichtbaren Zeilen (plus Puffer) rendert. Alle Zeilen
  // haben dieselbe Höhe `itemHeight` (px). Gescrollt wird die Seite selbst.
  import type { Snippet } from "svelte";

  interface Props {
    items: T[];
    itemHeight: number;
    key: (item: T) => string;
    row: Snippet<[T]>;
    /** Zusätzliche Zeilen ober- und unterhalb des sichtbaren Bereichs */
    overscan?: number;
  }
  let { items, itemHeight, key, row, overscan = 8 }: Props = $props();

  let scrollY = $state(0);
  let innerHeight = $state(0);
  let container: HTMLElement;
  // Abstand der Liste vom Seitenanfang; ändert sich, wenn darüber etwas aufklappt.
  let top = $state(0);

  $effect(() => {
    const observer = new ResizeObserver(() => {
      top = container.getBoundingClientRect().top + window.scrollY;
    });
    observer.observe(document.body);
    return () => observer.disconnect();
  });

  const start = $derived(Math.max(0, Math.floor((scrollY - top) / itemHeight) - overscan));
  const end = $derived(
    Math.min(items.length, Math.ceil((scrollY - top + innerHeight) / itemHeight) + overscan),
  );
  const visible = $derived(items.slice(start, end));
</script>

<svelte:window bind:scrollY bind:innerHeight />

<div bind:this={container} style:height="{items.length * itemHeight}px" class="relative">
  <div class="absolute inset-x-0" style:transform="translateY({start * itemHeight}px)">
    {#each visible as item (key(item))}
      <div style:height="{itemHeight}px">{@render row(item)}</div>
    {/each}
  </div>
</div>
