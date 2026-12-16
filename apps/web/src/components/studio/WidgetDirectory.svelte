<script lang="ts">
  import { Check, Copy, Eye, ShieldCheck } from "@lucide/svelte";
  import { SITE_CONFIG, type MarketStandard } from "@kerfkit/core";
  import EmbedModal from "./EmbedModal.svelte";
  import { regionStore } from "../../lib/region.svelte";

  interface Widget {
    title: string;
    href: string;
    path: string;
    description: string;
  }

  let { widgets }: { widgets: Widget[] } = $props();
  let current = $state<Widget>();
  let open = $state(false);
  let query = $state("");

  // Partner Widget 2.0 Configurator state
  let selectedPath = $state<string>("");
  let configMarket = $state<MarketStandard>("us");
  let configTheme = $state<"light" | "dark">("light");
  let configHeight = $state<560 | 680 | 820>(680);
  let previewOpen = $state(false);
  let copiedQuick = $state(false);

  $effect(() => {
    if (!selectedPath && widgets.length > 0) {
      selectedPath = widgets[0]!.path;
    }
  });

  const activeWidget = $derived(
    widgets.find((w) => w.path === selectedPath) ?? widgets[0],
  );

  const previewUrl = $derived(
    activeWidget
      ? `${SITE_CONFIG.url}${activeWidget.path}?region=${configMarket}&theme=${configTheme}`
      : "",
  );

  const embedSnippet = $derived(
    activeWidget
      ? `<iframe src="${previewUrl}" title="${activeWidget.title}" width="100%" height="${configHeight}" style="border:1px solid #d8dee6;border-radius:12px;" loading="lazy"></iframe>`
      : "",
  );

  const filtered = $derived(
    widgets.filter((w) =>
      (w.title + " " + w.description).toLowerCase().includes(query.toLowerCase().trim()),
    ),
  );

  async function copyQuickSnippet() {
    if (!embedSnippet) return;
    await navigator.clipboard.writeText(embedSnippet);
    copiedQuick = true;
    setTimeout(() => (copiedQuick = false), 2000);
  }
</script>

<!-- Partner Widget 2.0 Live Configurator -->
<section class="surface-card mt-6 space-y-4 p-5" aria-label="Interactive partner embed configurator">
  <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] pb-3">
    <div>
      <h2 class="text-base font-bold text-[var(--text-primary)]">Partner Widget Configurator</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Pick a calculator, lock default market &amp; units, preview live, and paste 1 line of static HTML.
      </p>
    </div>
    <span class="font-mono-num inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
      <ShieldCheck class="h-3.5 w-3.5" />
      Zero Tracking · Pure Static Embed
    </span>
  </div>

  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <label class="flex flex-col gap-1 text-xs font-semibold text-[var(--text-secondary)]">
      Calculator Tool
      <select bind:value={selectedPath} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
        {#each widgets as w (w.path)}
          <option value={w.path}>{w.title}</option>
        {/each}
      </select>
    </label>

    <label class="flex flex-col gap-1 text-xs font-semibold text-[var(--text-secondary)]">
      Region Lock
      <select bind:value={configMarket} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
        <option value="us">US (ft / 1/16&quot; · USD)</option>
        <option value="uk">UK (Metric · GBP)</option>
        <option value="eu">EU (DIN Metric · EUR)</option>
      </select>
    </label>

    <label class="flex flex-col gap-1 text-xs font-semibold text-[var(--text-secondary)]">
      Color Theme
      <select bind:value={configTheme} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
        <option value="light">Drafting Light</option>
        <option value="dark">Shop Floor Dark</option>
      </select>
    </label>

    <label class="flex flex-col gap-1 text-xs font-semibold text-[var(--text-secondary)]">
      Embed Height
      <select bind:value={configHeight} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
        <option value={560}>560 px (Compact)</option>
        <option value={680}>680 px (Standard)</option>
        <option value={820}>820 px (Full Studio)</option>
      </select>
    </label>
  </div>

  <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
    <input
      type="text"
      readonly
      value={embedSnippet}
      aria-label="Embed HTML iframe code"
      class="field-input font-mono-num flex-1 px-3 py-2 text-xs text-[var(--text-secondary)]"
    />
    <div class="flex shrink-0 gap-2">
      <button
        type="button"
        onclick={copyQuickSnippet}
        class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)]"
      >
        {#if copiedQuick}
          <Check class="h-3.5 w-3.5" />
          Copied
        {:else}
          <Copy class="h-3.5 w-3.5" />
          Copy HTML
        {/if}
      </button>
      <button
        type="button"
        onclick={() => (previewOpen = !previewOpen)}
        class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
      >
        <Eye class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
        {previewOpen ? "Hide Live Preview" : "Live Preview"}
      </button>
    </div>
  </div>

  {#if previewOpen && activeWidget}
    <div class="overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-2">
      <iframe
        src={activeWidget.path + `?region=${configMarket}&theme=${configTheme}`}
        title={activeWidget.title}
        width="100%"
        height={configHeight}
        style="border:1px solid #d8dee6;border-radius:10px;"
        loading="lazy"
      ></iframe>
    </div>
  {/if}
</section>

<label class="mt-6 block max-w-xl text-sm font-semibold">
  Find a widget
  <input
    class="field-input mt-1 w-full px-3 py-2 font-normal"
    type="search"
    bind:value={query}
    placeholder="Search for concrete, plywood, brick or tile"
  />
</label>

<div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
  {#each filtered as widget (widget.path)}
    <article class="surface-card flex min-w-0 flex-col p-5">
      <h2 class="font-bold"><a class="hover:underline" href={widget.href}>{widget.title}</a></h2>
      <p class="mt-2 flex-1 text-sm text-[var(--text-secondary)]">{widget.description}</p>
      <div class="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold">
        <button
          type="button"
          class="rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-[var(--accent-blueprint-fg)]"
          onclick={() => {
            current = widget;
            open = true;
          }}
        >
          Get code
        </button>
        <a
          class="underline"
          href={widget.path}
          target="_blank"
          rel="noopener"
          aria-label={`Preview ${widget.title} in a new tab`}
        >
          Preview ↗
        </a>
      </div>
    </article>
  {:else}
    <p>No matching widgets. Try a material name.</p>
  {/each}
</div>

{#if current}
  <EmbedModal
    bind:open
    title={current.title}
    embedPath={current.path}
    marketStandard={regionStore.marketStandard}
    theme={regionStore.theme}
  />
{/if}
