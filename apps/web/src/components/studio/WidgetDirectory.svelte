<script lang="ts">
  import EmbedModal from "./EmbedModal.svelte";
  import { regionStore } from "../../lib/region.svelte";
  interface Widget { title: string; href: string; path: string; description: string }
  let { widgets }: { widgets: Widget[] } = $props();
  let current = $state<Widget>();
  let open = $state(false);
  let query = $state("");
  const filtered = $derived(widgets.filter(w =>
    (w.title + " " + w.description).toLowerCase().includes(query.toLowerCase().trim())
  ));
</script>
<label class="mt-6 block max-w-xl text-sm font-semibold">
  Find a widget
  <input class="field-input mt-1 w-full px-3 py-2 font-normal" type="search" bind:value={query} placeholder="Search for concrete, plywood or tile" />
</label>
<div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
  {#each filtered as widget (widget.path)}
    <article class="surface-card flex min-w-0 flex-col p-5">
      <h2 class="font-bold"><a class="hover:underline" href={widget.href}>{widget.title}</a></h2>
      <p class="mt-2 flex-1 text-sm text-[var(--text-secondary)]">{widget.description}</p>
      <div class="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold">
        <button class="rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-[var(--accent-blueprint-fg)]" onclick={() => { current = widget; open = true; }}>Get code</button>
        <a class="underline" href={widget.path} target="_blank" rel="noopener" aria-label={`Preview ${widget.title} in a new tab`}>Preview ↗</a>
      </div>
    </article>
  {:else}
    <p>No matching widgets. Try a material name.</p>
  {/each}
</div>
{#if current}
  <EmbedModal bind:open title={current.title} embedPath={current.path} marketStandard={regionStore.marketStandard} theme={regionStore.theme} />
{/if}
