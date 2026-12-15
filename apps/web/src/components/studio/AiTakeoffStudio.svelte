<script lang="ts">
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    ArrowUpRight,
    Check,
    ExternalLink,
    FileDown,
    FolderPlus,
    Info,
    Sparkles,
  } from "@lucide/svelte";
  import {
    AI_TAKEOFF_EXAMPLES,
    formatLinear,
    formatMm,
    parseProjectBrief,
    type MarketStandard,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadAiTakeoffPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";

  let promptText = $state<string>(AI_TAKEOFF_EXAMPLES.us[0]!);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let addedMessage = $state<string | null>(null);
  let customPrices = $state<Record<string, number>>({});

  let aiLoading = $state(false);
  let aiStatusMessage = $state<string | null>(null);
  let aiAnswerText = $state<string | null>(null);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const examples = $derived(AI_TAKEOFF_EXAMPLES[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const result = $derived(parseProjectBrief(promptText, market, unitSystem));

  const estimatedTotalCost = $derived(
    result.combinedMaterials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  async function handleExportPdf() {
    await downloadAiTakeoffPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddCombinedToProject() {
    if (result.combinedMaterials.length === 0) return;
    const { totalCount } = await addItemsToActiveProject(
      market,
      "ai-takeoff",
      result.combinedMaterials.map((item) => ({
        name: item.name,
        category: item.category,
        purchaseCount: item.purchaseCount,
        purchaseUnitLabel: item.purchaseUnitLabel,
        packSizeLabel: item.packSizeLabel,
        exactLabel: item.exactQtyLabel,
        unitPrice: customPrices[item.id] ?? item.defaultUnitPrice,
      })),
    );
    regionStore.setBomCount(totalCount);
    addedMessage = `Added ${result.combinedMaterials.length} items`;
    setTimeout(() => (addedMessage = null), 2400);
  }

  async function runCloudflareAiAnalysis() {
    aiLoading = true;
    aiStatusMessage = null;
    aiAnswerText = null;
    try {
      const res = await fetch("/api/ai-takeoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptText, region: market }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        error?: string;
        data?: { choices?: Array<{ message?: { content?: string } }> };
      };
      if (res.status === 503 && json.configured === false) {
        aiStatusMessage =
          "Live AI refinement is currently in preview — your instant deterministic takeoff and material breakdown below is already complete and ready to export.";
      } else if (!res.ok || !json.ok) {
        aiStatusMessage = json.error ?? `Edge endpoint returned HTTP ${res.status}.`;
      } else {
        const text = json.data?.choices?.[0]?.message?.content;
        aiAnswerText = text || JSON.stringify(json.data, null, 2);
      }
    } catch {
      aiStatusMessage =
        "Cloudflare AI Edge endpoint unreachable in current mode — deterministic takeoff below remains active.";
    } finally {
      aiLoading = false;
    }
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }
    lastMarketSynced = regionStore.marketStandard;
    const briefParam = params.get("brief");
    promptText =
      briefParam && briefParam.trim().length > 0
        ? briefParam.trim()
        : AI_TAKEOFF_EXAMPLES[regionStore.marketStandard][0]!;
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      promptText = AI_TAKEOFF_EXAMPLES[currentMarket][0]!;
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-4" aria-label="Project brief input">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Describe Your Construction Project</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Type dimensions and trades in plain English (ft/in or meters). Every studio link opens pre-filled.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Example Briefs</span>
      <div class="flex flex-col gap-1.5">
        {#each examples as example (example)}
          <button
            type="button"
            onclick={() => (promptText = example)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {example}
          </button>
        {/each}
      </div>
    </div>

    <label class="flex flex-col gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
      Project Scope Notes
      <textarea
        rows={5}
        bind:value={promptText}
        placeholder="e.g. 12' x 16' basement bedroom with 8ft ceiling: drywall, R-13 insulation, paint, and tile..."
        class="field-input w-full px-3 py-2 text-sm text-[var(--text-primary)]"
      ></textarea>
    </label>

    <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-xs">
      <div class="mb-1.5 font-semibold text-[var(--text-primary)]">Extracted Dimensions (SI Core)</div>
      <div class="font-mono-num flex flex-wrap gap-2 text-[11px] text-[var(--text-secondary)]">
        <span class="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-structural)]">
          L×W: {formatMm(result.parsed.lengthMm, unitSystem)} × {formatMm(result.parsed.widthMm, unitSystem)}
        </span>
        <span class="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-structural)]">
          H: {formatMm(result.parsed.heightMm, unitSystem)}
        </span>
        <span class="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-structural)]">
          Run: {formatLinear(result.parsed.runDistanceMm / 1000, unitSystem)}
        </span>
        {#if result.parsed.amps}
          <span class="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-structural)]">
            {result.parsed.amps}A {result.parsed.voltage ? `@ ${result.parsed.voltage}V` : ""}
          </span>
        {/if}
      </div>
    </div>

    <button
      type="button"
      disabled={aiLoading}
      onclick={runCloudflareAiAnalysis}
      class="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-blueprint)] hover:opacity-90 disabled:opacity-60"
    >
      <Sparkles class="h-3.5 w-3.5" />
      {aiLoading ? "Querying Cloudflare AI Gateway..." : "Run Cloudflare AI Gateway Analysis"}
    </button>

    {#if aiStatusMessage}
      <div class="flex items-start gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
        <Info class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-blueprint)]" />
        <span>{aiStatusMessage}</span>
      </div>
    {/if}

    {#if aiAnswerText}
      <div class="rounded-lg border border-[var(--accent-blueprint)] bg-[var(--bg-surface)] p-3 text-xs whitespace-pre-wrap text-[var(--text-primary)]">
        {aiAnswerText}
      </div>
    {/if}
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Multi-trade takeoff estimate">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-total">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Matched Calculators ({result.modules.length} Trades Detected)
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            Est. {currencySymbol}{estimatedTotalCost.toFixed(0)}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            {result.combinedMaterials.length} combined material lines · Click any card below to tweak 2D/3D layout
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="button" onclick={handleAddCombinedToProject} class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]">
            {#if addedMessage}
              <Check class="h-3.5 w-3.5" />
              {addedMessage}
            {:else}
              <FolderPlus class="h-3.5 w-3.5" />
              Add Combined BOM
            {/if}
          </button>
          <button type="button" onclick={handleExportPdf} class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            PDF
          </button>
        </div>
      </div>

      <!-- Per-Trade Deep Link Cards -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {#each result.modules as mod (mod.toolId)}
          <a
            href={mod.deepLinkHref}
            class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3.5 transition-colors hover:border-[var(--accent-blueprint)]"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-blueprint)]">
                {mod.badge}
              </span>
              <ArrowUpRight class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            </div>
            <div class="mt-2 text-sm font-bold text-[var(--text-primary)]">{mod.title}</div>
            <div class="font-mono-num mt-0.5 text-lg font-bold text-[var(--accent-brass)]">{mod.headlineMetric}</div>
            <div class="mt-0.5 text-xs text-[var(--text-secondary)]">{mod.summary}</div>
          </a>
        {/each}
      </div>
    </div>

    <!-- Combined Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Combined Multi-Trade Shopping List</h3>
        <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
          Est. {currencySymbol}{estimatedTotalCost.toFixed(0)}
        </span>
      </div>

      <div class="divide-y divide-[var(--border-structural)]">
        {#each result.combinedMaterials as item (item.id)}
          {@const unitPrice = customPrices[item.id] ?? item.defaultUnitPrice}
          {@const links = getRetailerLinks(market, item.affiliateQuery)}
          <div class="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline gap-2">
                <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent-blueprint)]">
                  {item.purchaseCount} {item.purchaseUnitLabel}
                </span>
                <span class="text-sm font-semibold text-[var(--text-primary)]">{item.name}</span>
              </div>
              <p class="mt-0.5 text-xs text-[var(--text-secondary)]">
                {item.subtitle} · Exact: <span class="font-mono-num">{item.exactQtyLabel}</span>
              </p>
              <div class="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                {#each links as link (link.name)}
                  <a href={link.url} target="_blank" rel="noopener sponsored" class="inline-flex items-center gap-0.5 text-[var(--accent-blueprint)] hover:underline">
                    {link.name}
                    <ExternalLink class="h-2.5 w-2.5" />
                  </a>
                {/each}
              </div>
            </div>

            <div class="flex items-center gap-2 self-end sm:self-center">
              <label class="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <span>{currencySymbol}</span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  aria-label={`Unit price for ${item.name}`}
                  value={unitPrice}
                  oninput={(e) => {
                    const val = Number((e.currentTarget as HTMLInputElement).value);
                    customPrices = { ...customPrices, [item.id]: Number.isFinite(val) ? val : 0 };
                  }}
                  class="field-input font-mono-num w-16 px-2 py-1 text-right text-xs"
                />
              </label>
              <span class="font-mono-num w-16 text-right text-xs font-semibold text-[var(--text-primary)]">
                {currencySymbol}{(item.purchaseCount * unitPrice).toFixed(0)}
              </span>
            </div>
          </div>
        {/each}
      </div>
    </div>
  </section>
</div>
