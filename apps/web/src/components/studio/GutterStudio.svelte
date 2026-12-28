<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice, validPrices } from "../../lib/pricing";
  import { onMount } from "svelte";
  import {
    AlertTriangle,
    Check,
    ChevronDown,
    Code2,
    Droplets,
    ExternalLink,
    FileDown,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    computeGutter,
    createDefaultGutterInput,
    decodeShareState,
    formatArea,
    formatLinear, formatMm, MM_PER_INCH, MM_PER_FOOT,
    SCENARIO_LIST,
    type GutterInput,
    type GutterProfile,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadGutterPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<GutterInput>(createDefaultGutterInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<GutterInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeGutter(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  // Downspout marker positions across roof eaves length
  const downspoutMarkers = $derived.by(() => {
    const perSide = Math.max(1, Math.ceil(result.recommendedDownspouts / result.input.roofSides));
    return Array.from({ length: perSide }, (_, idx) => {
      const t = perSide === 1 ? 0.88 : 0.08 + (idx / (perSide - 1)) * 0.84;
      return 60 + t * 520;
    });
  });

  async function copyShareUrl() {
    await copyShareStateUrl({
      v: 1,
      input: effectiveInput,
      customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined,
    });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadGutterPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "gutter",
      result.materials.map((item) => ({
        name: item.name,
        category: item.category,
        purchaseCount: item.purchaseCount,
        purchaseUnitLabel: item.purchaseUnitLabel,
        packSizeLabel: item.packSizeLabel,
        exactLabel: item.exactQtyLabel,
        unitPrice: customPrices[item.id] ?? 0,
        priceEntered: customPrices[item.id] != null,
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
      const decoded = decodeShareState<{ v: 1; input: GutterInput; customPrices?: Record<string, number> }>(shareParam);
      if (decoded?.v === 1 && decoded.input) {
        hydratedFromShare = true;
        regionStore.applyRegionPreset(decoded.input.marketStandard, false);
        regionStore.setUnitSystem(decoded.input.unitSystem, false);
        input = decoded.input;
        if (decoded.customPrices) customPrices = validPrices(decoded.customPrices);
        lastMarketSynced = decoded.input.marketStandard;
      }
    }
    if (!hydratedFromShare) {
      lastMarketSynced = regionStore.marketStandard;
      input = createDefaultGutterInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultGutterInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Gutter hanger spacing">
      <h3 class="font-semibold">Gutter hanger spacing calculator</h3>
      <p class="text-xs">Use the spacing specified for your system. These examples compare quantities only.</p>
      {#if market === "us"}
        <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => input = { ...input, roofLengthMm: 40 * MM_PER_FOOT,
          roofSides: 1, hangerSpacingMm: 24 * MM_PER_INCH, outsideCorners: 0, insideCorners: 0 }}>Load one 40 ft run</button>
      {/if}
      <div class="flex flex-wrap gap-2">
        {#each (market === "us" ? [16,18,24].map(n => n * MM_PER_INCH) : [400,500,600]) as gap}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={Math.abs(result.hangerSpacingMm - gap) < 0.001}
            onclick={() => input.hangerSpacingMm = gap}>{formatMm(gap, unitSystem, { style: "inches-only", metricUnit: "mm" })}</button>
        {/each}
      </div>
      <p class="text-xs">{result.input.roofSides} × {result.hangersPerRun} hangers including both ends + {result.outletHangers} extra at outlets</p>
      <strong class="block" aria-live="polite">{result.hangersCount} hangers · {Math.ceil(result.hangersCount / 10)} packs of 10</strong>
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          Roof Eave Catchment &amp; Downspout Flow Schematic
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Catchment {formatArea(result.catchmentAreaM2, unitSystem)} · Peak Flow {result.peakFlowLps.toFixed(2)} L/s ({Math.round(result.peakFlowLps * 15.85)} GPM) · {result.recommendedDownspouts} drops
        </p>
      </div>
      <span
        class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold {result.capacityStatus === 'adequate'
          ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
          : 'bg-[var(--accent-brass)]/15 text-[var(--accent-brass)]'}"
      >
        {result.capacityStatus === "adequate" ? "Within Reference Flow" : 'Consider 6" / 150 mm Upsize'}
      </span>
    </div>

    <div class="blueprint-grid rounded-xl border border-[var(--border-structural)] p-3 sm:p-4">
      <svg viewBox="0 0 640 185" class="w-full" role="img" aria-label="Roof catchment plan with gutter eaves run and recommended downspout drop positions">
        <!-- Roof Catchment Rectangle -->
        <rect x="60" y="24" width="520" height="72" rx="3" fill="#E2E8F0" stroke="#64748B" stroke-width="1.2" />
        <line x1="60" y1="60" x2="580" y2="60" stroke="#94A3B8" stroke-dasharray="6 4" stroke-width="1.5" />
        <text x="320" y="47" text-anchor="middle" fill="#334155" font-size="10" font-weight="600" class="font-mono-num">
          Roof Catchment · {formatArea(result.catchmentAreaM2, unitSystem)} @ {result.input.rainfallMmPerHour} mm/h peak rain
        </text>

        <!-- Primary Eave Gutter -->
        <rect x="56" y="96" width="528" height="9" rx="2" fill="var(--accent-blueprint)" />
        {#if result.input.roofSides === 2}
          <rect x="56" y="15" width="528" height="9" rx="2" fill="var(--accent-blueprint)" />
        {/if}

        {#each Array(result.hangersPerRun) as _, i}
          {@const x = 60 + i * 520 / (result.hangersPerRun - 1)}
          <path d={`M${x},95v11${result.input.roofSides === 2 ? " M" + x + ",14v11" : ""}`} stroke="#fff" stroke-width="1.5" />
        {/each}
        <!-- Downspout Drops & Splash Diverters -->
        {#each downspoutMarkers as dx, i (i)}
          <line x1={dx} y1="105" x2={dx} y2="148" stroke="#0F172A" stroke-width="5" stroke-linecap="round" />
          {#if result.input.roofSides === 2}<circle cx={dx} cy="19" r="4" fill="#F59E0B" />{/if}
          <circle cx={dx} cy="100" r="4" fill="#F59E0B" />
          {#if result.input.includeSplashBlocks}
            <polygon points={`${dx - 8},148 ${dx + 8},148 ${dx + 14},160 ${dx - 14},160`} fill="#64748B" />
          {/if}
        {/each}

        <text x="320" y="176" text-anchor="middle" fill="var(--text-secondary)" font-size="10" class="font-mono-num">
          Total Eaves: {formatLinear(result.totalGutterRunM, unitSystem)} · {result.gutterPieces} stock lengths · {result.hangersCount} fascia hangers
        </text>
      </svg>
    </div>
  </div>

  <section id="dimensions" class="studio-controls space-y-5" aria-label="Gutter sizing parameters">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Roof Eaves &amp; Storm Intensity</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Sizes 5" / 6" K-style or half-round gutters, downspout drops by peak L/s flow, hangers, corners, and leaf guards.
      </p>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Eaves / Roof Length"
        bind:valueMm={input.roofLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1500}
        maxMm={80000}
      />
      <SmartDimensionInput
        label="Roof Span / Depth"
        bind:valueMm={input.roofSpanMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1500}
        maxMm={30000}
      />
      <SmartDimensionInput
        label="Wall / Eave Drop Height"
        bind:valueMm={input.eaveDropHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1500}
        maxMm={12000}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Peak Storm Rainfall (mm/h)
        <input
          type="number"
          min={25}
          max={250}
          bind:value={input.rainfallMmPerHour}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Gutter Profile
        <select
          bind:value={input.profile}
          onchange={(e) => (input.profile = (e.currentTarget as HTMLSelectElement).value as GutterProfile)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="k5">{market === "us" ? '5" K-Style' : "112 mm Square/K"}</option>
          <option value="k6">{market === "us" ? '6" Heavy K-Style' : "150 mm Deep-Flow"}</option>
          <option value="half_round">{market === "us" ? '5" Half-Round' : "112 mm Half-Round"}</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Roof Eave Sides
        <select
          bind:value={input.roofSides}
          onchange={(e) => (input.roofSides = Number((e.currentTarget as HTMLSelectElement).value) as 1 | 2)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value={1}>1 Side (Shed / Porch)</option>
          <option value={2}>2 Sides (Gable Roof)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Inside Corners
        <input
          type="number"
          min={0}
          max={16}
          bind:value={input.insideCorners}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Outside Corners
        <input
          type="number"
          min={0}
          max={16}
          bind:value={input.outsideCorners}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <div class="grid grid-cols-1 gap-2 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeSplashBlocks} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Include Downspout Splash Blocks / Diverters
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeGuards} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Micro-Mesh Aluminum Leaf Guards
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Gutter & downspout estimate">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Cut allowance">
        {#each SCENARIO_LIST as sc (sc.id)}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg border p-2 text-left text-xs {input.scenario === sc.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 text-[var(--text-secondary)]'}"
          >
            {sc.label}
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Droplets class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Gutter Sections &amp; Downspout Drops
          </div>
          <div class="font-mono-num mt-0.5 flex flex-wrap items-baseline gap-x-2 text-3xl font-bold text-[var(--accent-brass)]">
            <span>{result.gutterPieces}</span>
            <span class="text-base font-semibold tracking-normal text-[var(--text-primary)]">
              lengths · {result.recommendedDownspouts} downspouts
            </span>
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Run: {formatLinear(result.totalGutterRunM, unitSystem)} · Peak Flow: {result.peakFlowLps.toFixed(2)} L/s · Hangers: {result.hangersCount}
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

      {#if result.capacityStatus === "upsize_recommended"}
        <div class="flex items-start gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-brass)]" />
          <span>Peak storm flow exceeds single-run reference capacity for this profile. Switch to 6&quot; Heavy K-Style / 150 mm Deep-Flow or add another downspout drop.</span>
        </div>
      {/if}
    </div>

    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Rainwater Drainage BOM</h3>
        <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
          {pricing.label}
        </span>
      </div>

      <div class="divide-y divide-[var(--border-structural)]">
        {#each result.materials as item (item.id)}
          {@const unitPrice = customPrices[item.id]}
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
                <input type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Price"
                  aria-label={`Unit price for ${item.name}`}
                  value={unitPrice ?? ""}
                  oninput={(e) => customPrices = editPrice(customPrices, item.id, e.currentTarget)}
                  class="field-input font-mono-num w-20 px-2 py-1 text-right text-xs"
                />
              </label>
              <span class="font-mono-num w-16 text-right text-xs font-semibold text-[var(--text-primary)]">
                {lineAmount(currencySymbol, item.purchaseCount, unitPrice)}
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

  <StickyEstimateBar
    headline={`${result.gutterPieces} lengths · ${result.recommendedDownspouts} drops`}
    sublabel={pricing.label}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/gutter-calculator"
  title="Gutter & Downspout Drainage Pro"
  marketStandard={market}
  theme={regionStore.theme}
/>
