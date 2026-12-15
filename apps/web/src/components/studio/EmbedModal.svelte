<script lang="ts">
  import { Check, Copy, X } from "@lucide/svelte";
  import { SITE_CONFIG, type MarketStandard } from "@kerfkit/core";
  import { focusTrap } from "../../lib/focus-trap";

  let {
    open = $bindable<boolean>(false),
    embedPath,
    title,
    marketStandard = "us",
    theme = "dark",
  }: {
    open: boolean;
    embedPath: string;
    title: string;
    marketStandard?: MarketStandard;
    theme?: "light" | "dark";
  } = $props();

  let selectedMarket = $state<MarketStandard>(marketStandard);
  let selectedTheme = $state<"light" | "dark">(theme);
  let copied = $state(false);

  $effect(() => {
    if (open) {
      selectedMarket = marketStandard;
      selectedTheme = theme;
    }
  });

  const iframeSrc = $derived(
    `${SITE_CONFIG.url}${embedPath}?region=${selectedMarket}&theme=${selectedTheme}`,
  );

  const snippet = $derived(
    `<iframe src="${iframeSrc}" title="${title}" width="100%" height="680" style="border:1px solid #d8dee6;border-radius:12px;" loading="lazy"></iframe>`,
  );

  async function copySnippet() {
    await navigator.clipboard.writeText(snippet);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }
</script>

{#if open}
  <div
    use:focusTrap
    tabindex="-1"
    onclick={(e) => {
      if (e.target === e.currentTarget) open = false;
    }}
    onkeydown={(e) => {
      if (e.key === "Escape") open = false;
    }}
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="embed-modal-title"
  >
    <div class="surface-card w-full max-w-xl p-5 shadow-xl">
      <div class="flex items-start justify-between gap-4 border-b border-[var(--border-structural)] pb-3">
        <div>
          <h3 id="embed-modal-title" class="text-base font-semibold text-[var(--text-primary)]">
            Embed {title}
          </h3>
          <p class="mt-0.5 text-xs text-[var(--text-secondary)]">
            Drop this ad-free calculator directly into any WordPress, Notion, Webflow, or HTML page.
          </p>
        </div>
        <button
          type="button"
          onclick={() => (open = false)}
          aria-label="Close embed dialog"
          class="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="mt-4 grid grid-cols-2 gap-3">
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Default region
          <select bind:value={selectedMarket} class="field-input px-2.5 py-1.5 text-sm">
            <option value="us">United States (ft / in)</option>
            <option value="uk">United Kingdom (Metric)</option>
            <option value="eu">Europe (Metric)</option>
          </select>
        </label>
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Color theme
          <select bind:value={selectedTheme} class="field-input px-2.5 py-1.5 text-sm">
            <option value="light">Drafting Light</option>
            <option value="dark">Shop Floor Dark</option>
          </select>
        </label>
      </div>

      <div class="mt-4">
        <label class="text-xs font-medium text-[var(--text-secondary)]" for="embed-code-box">
          HTML iframe snippet
        </label>
        <textarea
          id="embed-code-box"
          readonly
          rows={4}
          value={snippet}
          class="field-input font-mono-num mt-1 w-full p-2.5 text-xs leading-relaxed"
        ></textarea>
      </div>

      <div class="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onclick={() => (open = false)}
          class="rounded-lg border border-[var(--border-structural)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          Close
        </button>
        <button
          type="button"
          onclick={copySnippet}
          class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] hover:bg-[var(--accent-blueprint-hover)]"
        >
          {#if copied}
            <Check class="h-3.5 w-3.5" />
            Copied snippet
          {:else}
            <Copy class="h-3.5 w-3.5" />
            Copy embed code
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}
