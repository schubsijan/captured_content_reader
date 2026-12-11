<script lang="ts">
  // Onboarding: Berechtigung + Ordnerwahl (Spike, Schritt 1)
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Card from "#lib/components/ui/card/index.js";
  import { hasAllFilesAccess, pickFolder, requestAllFilesAccess } from "#lib/storage-access.js";
  import { getDataDir, setDataDir } from "#lib/settings.js";

  // null = wird noch geprüft
  let granted = $state<boolean | null>(null);
  let dataDir = $state<string | null>(null);
  let busy = $state(false);
  let error = $state<string | null>(null);

  onMount(async () => {
    try {
      [granted, dataDir] = await Promise.all([hasAllFilesAccess(), getDataDir()]);
    } catch (e) {
      error = String(e);
    }
  });

  async function run(action: () => Promise<void>) {
    busy = true;
    error = null;
    try {
      await action();
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }

  const request = () =>
    run(async () => {
      granted = await requestAllFilesAccess();
    });

  const choose = () =>
    run(async () => {
      const path = await pickFolder();
      // Zur Prüfung auf Android: kommt ein normaler Pfad zurück?
      console.log("pickFolder →", path);
      if (path) {
        await setDataDir(path);
        dataDir = path;
      }
    });
</script>

<main class="flex flex-col gap-4 p-4">
  <h1 class="text-xl font-bold">Onboarding</h1>

  <Card.Root>
    <Card.Header>
      <Card.Title>1. Speicherzugriff</Card.Title>
      <Card.Description>
        Die App liest deine gespeicherten Artikel direkt aus einem Ordner auf dem Gerät und
        übernimmt neue Artikel aus dem Download-Ordner. Dafür braucht sie Zugriff auf alle Dateien.
      </Card.Description>
    </Card.Header>
    <Card.Content>
      {#if granted === null}
        <p class="text-muted-foreground text-sm">Wird geprüft …</p>
      {:else if granted}
        <p class="text-sm">✓ Zugriff erteilt.</p>
      {:else}
        <p class="text-muted-foreground text-sm">
          Noch kein Zugriff. In den Einstellungen „Zugriff auf alle Dateien erlauben“ aktivieren
          und zurückkehren.
        </p>
      {/if}
    </Card.Content>
    {#if granted === false}
      <Card.Footer>
        <Button onclick={request} disabled={busy}>Zugriff erlauben</Button>
      </Card.Footer>
    {/if}
  </Card.Root>

  <Card.Root class={granted ? "" : "opacity-50"}>
    <Card.Header>
      <Card.Title>2. Datenordner</Card.Title>
      <Card.Description>
        Der Ordner, in dem deine Artikel liegen (z. B. der Syncthing-Ordner).
      </Card.Description>
    </Card.Header>
    <Card.Content>
      {#if dataDir}
        <p class="text-sm break-all">✓ {dataDir}</p>
      {:else}
        <p class="text-muted-foreground text-sm">Noch kein Ordner gewählt.</p>
      {/if}
    </Card.Content>
    <Card.Footer class="gap-2">
      <Button variant={dataDir ? "outline" : "default"} onclick={choose} disabled={!granted || busy}>
        {dataDir ? "Anderen Ordner wählen" : "Ordner wählen"}
      </Button>
    </Card.Footer>
  </Card.Root>

  {#if error}
    <p class="text-destructive text-sm">{error}</p>
  {/if}

  <Button onclick={() => goto("/")} disabled={!granted || !dataDir}>Weiter zur Bibliothek</Button>
</main>
