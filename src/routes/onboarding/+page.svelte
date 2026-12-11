<script lang="ts">
  // Onboarding: Berechtigung + Ordnerwahl (Spike, Schritt 1)
  import { goto } from "$app/navigation";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Card from "#lib/components/ui/card/index.js";
  import { isReady, settings, storage } from "#lib/core/index.js";

  // Zustand liegt in `settings` und `storage` (geladen von `init()` im Layout).
  let busy = $state(false);
  let error = $state<string | null>(null);

  async function run(action: () => Promise<unknown>) {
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

  const request = () => run(() => storage.request());
  const choose = () => run(() => storage.chooseFolder());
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
      {#if storage.granted === null}
        <p class="text-muted-foreground text-sm">Wird geprüft …</p>
      {:else if storage.granted}
        <p class="text-sm">✓ Zugriff erteilt.</p>
      {:else}
        <p class="text-muted-foreground text-sm">
          Noch kein Zugriff. In den Einstellungen „Zugriff auf alle Dateien erlauben“ aktivieren
          und zurückkehren.
        </p>
      {/if}
    </Card.Content>
    {#if storage.granted === false}
      <Card.Footer>
        <Button onclick={request} disabled={busy}>Zugriff erlauben</Button>
      </Card.Footer>
    {/if}
  </Card.Root>

  <Card.Root class={storage.granted ? "" : "opacity-50"}>
    <Card.Header>
      <Card.Title>2. Datenordner</Card.Title>
      <Card.Description>
        Der Ordner, in dem deine Artikel liegen (z. B. der Syncthing-Ordner).
      </Card.Description>
    </Card.Header>
    <Card.Content>
      {#if settings.dataDir}
        <p class="text-sm break-all">✓ {settings.dataDir}</p>
      {:else}
        <p class="text-muted-foreground text-sm">Noch kein Ordner gewählt.</p>
      {/if}
    </Card.Content>
    <Card.Footer class="gap-2">
      <Button variant={settings.dataDir ? "outline" : "default"} onclick={choose} disabled={!storage.granted || busy}>
        {settings.dataDir ? "Anderen Ordner wählen" : "Ordner wählen"}
      </Button>
    </Card.Footer>
  </Card.Root>

  {#if error}
    <p class="text-destructive text-sm">{error}</p>
  {/if}

  <Button onclick={() => goto("/")} disabled={!isReady()}>Weiter zur Bibliothek</Button>
</main>
