<script lang="ts">
  import { Check, Copy, ExternalLink, Store } from "@lucide/svelte";
  import { SITE_CONFIG, type MarketStandard } from "@kerfkit/core";

  interface WidgetOption {
    title: string;
    href: string;
    path: string;
    description: string;
  }

  let { widgets }: { widgets: WidgetOption[] } = $props();

  let selectedPath = $state<string>(widgets[0]?.path ?? "/embed/concrete-calculator");
  let market = $state<MarketStandard>("us");
  let theme = $state<"light" | "dark">("light");
  let heightPx = $state<640 | 740 | 840>(740);
  let partnerName = $state("");
  let ctaUrl = $state("");
  let copied = $state(false);

  const activeWidget = $derived(widgets.find((w) => w.path === selectedPath) ?? widgets[0]);

  const validCtaUrl = $derived.by(() => {
    const raw = ctaUrl.trim();
    if (!raw) return "";
    try {
      const u = new URL(raw);
      return u.protocol === "https:" && u.hostname ? u.toString() : null;
    } catch {
      return null;
    }
  });

  const embedSrc = $derived.by(() => {
    if (!activeWidget) return "";
    const params = new URLSearchParams({
      region: market,
      theme,
    });
    const cleanName = partnerName.trim().slice(0, 60);
    if (cleanName && validCtaUrl) {
      params.set("partner", cleanName);
      params.set("ctaUrl", validCtaUrl);
    }
    return `${SITE_CONFIG.url}${activeWidget.path}?${params.toString()}`;
  });

  const localPreviewSrc = $derived.by(() => {
    if (!activeWidget) return "";
    const params = new URLSearchParams({
      region: market,
      theme,
    });
    const cleanName = partnerName.trim().slice(0, 60);
    if (cleanName && validCtaUrl) {
      params.set("partner", cleanName);
      params.set("ctaUrl", validCtaUrl);
    }
    return `${activeWidget.path}?${params.toString()}`;
  });

  const embedHtml = $derived(
    activeWidget
      ? `<iframe src="${embedSrc}" title="${activeWidget.title}" width="100%" height="${heightPx}" style="border:1px solid #d8dee6;border-radius:12px;" loading="lazy"></iframe>`
      : "",
  );

  async function copyHtml() {
    if (!embedHtml) return;
    await navigator.clipboard.writeText(embedHtml);
    copied = true;
    setTimeout(() => (copied = false), 2200);
  }
</script>

<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
  <section class="surface-card space-y-4 p-5 lg:col-span-5" aria-label="Partner widget settings">
    <div class="flex items-center gap-2 border-b border-[var(--border-structural)] pb-3">
      <Store class="h-4 w-4 text-[var(--accent-brass)]" />
      <h2 class="text-sm font-bold text-[var(--text-primary)]">Configure Storefront Widget</h2>
    </div>

    <label class="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
      Calculator Tool
      <select bind:value={selectedPath} class="field-input w-full px-3 py-2 text-sm text-[var(--text-primary)]">
        {#each widgets as w (w.path)}
          <option value={w.path}>{w.title}</option>
        {/each}
      </select>
    </label>

    <div class="grid grid-cols-3 gap-2.5">
      <label class="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
        Region
        <select bind:value={market} class="field-input w-full px-2.5 py-2 text-xs text-[var(--text-primary)]">
          <option value="us">US Imperial</option>
          <option value="uk">UK Metric</option>
          <option value="eu">EU DIN Metric</option>
        </select>
      </label>
      <label class="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
        Theme
        <select bind:value={theme} class="field-input w-full px-2.5 py-2 text-xs text-[var(--text-primary)]">
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <label class="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
        Height (px)
        <select bind:value={heightPx} class="field-input font-mono-num w-full px-2.5 py-2 text-xs text-[var(--text-primary)]">
          <option value={640}>640</option>
          <option value={740}>740</option>
          <option value={840}>840</option>
        </select>
      </label>
    </div>

    <div class="space-y-3 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/60 p-3.5">
      <div class="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
        Optional Store CTA Banner
      </div>
      <label class="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
        Supplier / Store Name
        <input
          type="text"
          maxlength={60}
          bind:value={partnerName}
          placeholder="e.g. BuildRight Lumber & Supply"
          class="field-input w-full px-3 py-1.5 text-sm text-[var(--text-primary)]"
        />
      </label>
      <label class="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
        Store Category or Cart URL (HTTPS)
        <input
          type="url"
          bind:value={ctaUrl}
          placeholder="https://yourstore.example/concrete-bags"
          class="field-input w-full px-3 py-1.5 text-sm text-[var(--text-primary)]"
        />
      </label>
      {#if ctaUrl.trim() && validCtaUrl === null}
        <p class="text-[11px] text-amber-700 dark:text-amber-300">
          Store link must start with https:// (e.g. https://yourstore.com/shop).
        </p>
      {/if}
    </div>

    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-[var(--text-primary)]">Embed Code (Zero-Tracking HTML)</span>
        <button
          type="button"
          onclick={copyHtml}
          class="inline-flex items-center gap-1 rounded-full bg-[var(--accent-blueprint)] px-3 py-1 text-xs font-semibold text-[var(--accent-blueprint-fg)]"
        >
          {#if copied}
            <Check class="h-3.5 w-3.5" />
            Copied!
          {:else}
            <Copy class="h-3.5 w-3.5" />
            Copy Embed Code
          {/if}
        </button>
      </div>
      <textarea
        readonly
        rows={4}
        value={embedHtml}
        aria-label="Partner widget iframe HTML code"
        class="field-input font-mono-num w-full p-2.5 text-[11px] text-[var(--text-primary)]"
      ></textarea>
      <a
        href={localPreviewSrc}
        target="_blank"
        rel="noopener"
        class="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-blueprint)] hover:underline"
      >
        Open standalone preview <ExternalLink class="h-3 w-3" />
      </a>
    </div>
  </section>

  <section class="surface-card overflow-hidden p-4 lg:col-span-7" aria-label="Live partner widget preview">
    <div class="mb-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
      <span class="font-semibold text-[var(--text-primary)]">Live Embed Preview</span>
      <span class="font-mono-num">{market.toUpperCase()} · {theme}</span>
    </div>
    <iframe
      src={localPreviewSrc}
      title="Rookberry Partner Widget Live Preview"
      width="100%"
      height={Math.min(heightPx, 640)}
      style="border:1px solid var(--border-structural);border-radius:10px;"
    ></iframe>
  </section>
</div>
