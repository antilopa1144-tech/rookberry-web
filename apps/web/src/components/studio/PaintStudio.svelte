<script lang="ts">
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    Check,
    ChevronDown,
    Code2,
    ExternalLink,
    FileDown,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    computePaint,
    createDefaultPaintInput,
    decodeShareState,
    encodeShareState,
    formatArea,
    formatLiquid,
    PAINT_PRESETS,
    SCENARIO_LIST,
    type MarketStandard,
    type PaintCalculatorInput,
    type ScenarioId,
    type SurfaceTexture,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadPaintPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<PaintCalculatorInput>(createDefaultPaintInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(PAINT_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<PaintCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computePaint(effectiveInput));

  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      roomLengthMm: p.roomLengthMm,
      roomWidthMm: p.roomWidthMm,
      wallHeightMm: p.wallHeightMm,
      doorCount: p.doorCount,
      windowCount: p.windowCount,
    };
  }

  async function copyShareUrl() {
    const token = encodeShareState({ v: 1, input: effectiveInput });
    const url = new URL(window.location.href);
    url.searchParams.set("s", token);
    await navigator.clipboard.writeText(url.toString());
    window.history.replaceState({}, "", url.toString());
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadPaintPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "paint",
      result.materials.map((item) => ({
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
    addedMessage = `Added ${result.materials.length} items`;
    setTimeout(() => (addedMessage = null), 2400);
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }
    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<{ v: 1; input: PaintCalculatorInput }>(shareParam);
      if (decoded?.v === 1 && decoded.input) {
        hydratedFromShare = true;
        regionStore.applyRegionPreset(decoded.input.marketStandard, false);
        regionStore.setUnitSystem(decoded.input.unitSystem, false);
        input = decoded.input;
        lastMarketSynced = decoded.input.marketStandard;
      }
    }
    if (!hydratedFromShare) {
      lastMarketSynced = regionStore.marketStandard;
      input = createDefaultPaintInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultPaintInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Paint inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Room Surfaces &amp; Coats</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Matches optimal real-store cans (qt / gal / 5-gal or 1 L / 2.5 L / 5 L / 10 L) without waste.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Room Presets</span>
      <div class="flex flex-wrap gap-1.5">
        {#each presets as p (p.id)}
          <button
            type="button"
            onclick={() => applyPreset(p.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {p.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <SmartDimensionInput label="Length" bind:valueMm={input.roomLengthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={800} maxMm={30000} />
      <SmartDimensionInput label="Width" bind:valueMm={input.roomWidthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={800} maxMm={30000} />
      <SmartDimensionInput label="Height" bind:valueMm={input.wallHeightMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1500} maxMm={6000} />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Doors
        <input type="number" min={0} max={10} bind:value={input.doorCount} class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Windows
        <input type="number" min={0} max={15} bind:value={input.windowCount} class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Paint Coats
        <select bind:value={input.coats} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value={1}>1 Coat (Refresh)</option>
          <option value={2}>2 Coats (Standard)</option>
          <option value={3}>3 Coats (Dark-to-Light)</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Wall Texture
        <select bind:value={input.surfaceTexture} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value="smooth">Smooth Drywall</option>
          <option value="textured">Orange Peel / Textured (+15%)</option>
          <option value="porous">Raw Plaster / Masonry (+30%)</option>
        </select>
      </label>
    </div>

    <div class="flex flex-wrap gap-4 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeCeiling} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Paint Ceiling
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.accentWall} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Separate Accent Wall
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includePrimer} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Add Primer Coat
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeSupplies} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Tape &amp; Roller Kit
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Paint estimate">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Estimate options">
        {#each SCENARIO_LIST as sc (sc.id)}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg border p-2 text-left text-xs {input.scenario === sc.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 text-[var(--text-secondary)]'}"
          >
            {sc.shortLabel}
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Main Wall Paint ({input.coats} coats)
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.wallPaintPlan.displayName}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Exact: {formatLiquid(result.wallPaintLiters, market)} · Net walls: {formatArea(result.netWallAreaM2, unitSystem)} · Est. {currencySymbol}{estimatedTotalCost.toFixed(0)} all-in
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="button" onclick={handleAddToProject} class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]">
            {#if addedMessage}
              <Check class="h-3.5 w-3.5" />
              {addedMessage}
            {:else}
              <FolderPlus class="h-3.5 w-3.5" />
              Add All to Project
            {/if}
          </button>
          <button type="button" onclick={handleExportPdf} class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            PDF
          </button>
          <button type="button" onclick={copyShareUrl} class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Share
            {/if}
          </button>
          {#if !embed}
            <button type="button" onclick={() => (embedModalOpen = true)} class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Embed
            </button>
          {/if}
        </div>
      </div>
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Paint Cans &amp; Supplies List</h3>
        <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
          Est. {currencySymbol}{estimatedTotalCost.toFixed(0)}
        </span>
      </div>

      <div class="divide-y divide-[var(--border-structural)]">
        {#each result.materials as item (item.id)}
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
                  step="0.5"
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

      <div class="border-t border-[var(--border-structural)] pt-3">
        <button type="button" onclick={() => (showMathProof = !showMathProof)} class="flex w-full items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <span>How we calculated this (Math Proof)</span>
          <ChevronDown class="h-4 w-4 transition-transform {showMathProof ? 'rotate-180' : ''}" />
        </button>
        {#if showMathProof}
          <div class="mt-2.5 space-y-2 rounded-lg bg-[var(--bg-subtle)] p-3 text-xs">
            {#each result.mathProof as step (step.step)}
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <span class="font-medium text-[var(--text-primary)]">{step.step}</span>
                <span class="font-mono-num text-[var(--text-secondary)]">
                  {step.formula} = <strong class="text-[var(--text-primary)]">{step.result}</strong>
                </span>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </section>
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/paint-calculator"
  title="Paint & Primer Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
