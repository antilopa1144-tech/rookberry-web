<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice, validPrices } from "../../lib/pricing";
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    AlertTriangle,
    Check,
    ChevronDown,
    Code2,
    ExternalLink,
    FileDown,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    computeRoofing,
    createDefaultRoofingInput,
    decodeShareState,
    formatArea,
    formatMm, MM_PER_FOOT, SQFT_PER_M2, shingleTakeoff, SCENARIOS,
    ROOFING_PRESETS,
    SCENARIO_LIST,
    type MarketStandard,
    type RoofMaterialType,
    type RoofType,
    type RoofingCalculatorInput,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadRoofingPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import RoofingCutaway3D from "./RoofingCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<RoofingCalculatorInput>(createDefaultRoofingInput("us"));
  let diagramTab = $state<"2d-profile" | "3d-cutaway">("2d-profile");
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(ROOFING_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<RoofingCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeRoofing(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  let measuredSqFt = $state<number | undefined>(1200);
  const surfaceEstimate = $derived(measuredSqFt && measuredSqFt > 0 && measuredSqFt <= 1000000
    ? shingleTakeoff(measuredSqFt / SQFT_PER_M2, "us", SCENARIOS[input.scenario].wastePercent) : null);

  function loadShed() {
    input = { ...input, roofType: "shed", materialType: "shingles", buildingLengthMm: 12 * MM_PER_FOOT,
      buildingWidthMm: 10 * MM_PER_FOOT, overhangMm: 0, pitchRisePer12: 4, includeRidgeVent: false,
      includePipeBoots: 0, includeStarterStrip: true };
  }

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      roofType: p.roofType,
      buildingLengthMm: p.buildingLengthMm,
      buildingWidthMm: p.buildingWidthMm,
      overhangMm: p.overhangMm,
      pitchRisePer12: p.pitchRisePer12,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadRoofingPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "roofing",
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
      const decoded = decodeShareState<{ v: 1; input: RoofingCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultRoofingInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultRoofingInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });

  // 2D Cross-section pitch diagram
  const roofSvg = $derived.by(() => {
    const baseW = 440;
    const peakH = Math.min(180, Math.max(24, (baseW / (input.roofType === "shed" ? 1 : 2)) * (input.pitchRisePer12 / 12)));
    const baselineY = 200;
    const apexY = baselineY - peakH;
    const apexX = input.roofType === "shed" ? 80 : 300;
    return { apexX, apexY, baselineY };
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Live Pitch Cross-Section or 3D Roof Cutaway -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    {#if market === "us"}
      <details class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Measured roof area">
        <summary class="cursor-pointer py-2 font-semibold">Already know the roof area? Estimate bundles</summary>
        <p class="text-xs">Use the sloped surface including overhangs. This separate estimate does not change Results or your saved plan.</p>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {#each [100,1200,1500,2000] as area}
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={measuredSqFt === area} onclick={() => measuredSqFt = area}>{area} sq ft</button>
          {/each}
        </div>
        <label class="flex flex-wrap items-center gap-2 text-xs">Roof surface (sq ft)
          <input type="number" inputmode="decimal" min="0.01" step="any" max="1000000" bind:value={measuredSqFt} class="field-input w-32 px-3 py-2" />
        </label>
        {#if surfaceEstimate}
          <p aria-live="polite">{Number(surfaceEstimate.squares.toFixed(3))} {surfaceEstimate.squares === 1 ? "square" : "squares"} · {surfaceEstimate.netBundles} bundles before waste</p>
          <strong class="block">Buy {surfaceEstimate.orderBundles} bundles with {SCENARIOS[input.scenario].wastePercent}% waste</strong>
          <p class="text-xs">Assumes 3 bundles per 100 sq ft. Starter and cap shingles are separate.</p>
        {:else}
          <p role="status">Enter an area above zero and up to 1,000,000 sq ft.</p>
        {/if}
      </details>
      <div class="space-y-2 text-xs">
        <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={loadShed}>Load 10×12 ft shed in building plan</button>
        {#if input.materialType === "shingles"}
          <p aria-live="polite">Building plan · {formatArea(result.roofAreaM2, unitSystem)} at {input.pitchRisePer12}:12 · {result.activeScenario.bundlesOrUnits} field bundles including {result.activeScenario.wastePercent}% waste</p>
        {/if}
      </div>
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway" ? "3D Roof Assembly & Pitch Cutaway" : "2D Roof Pitch Profile"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Ridge rise: {formatMm(result.ridgeHeightMm, unitSystem)} · Pitch {input.pitchRisePer12}:12 ({result.pitchAngleDeg}°)
        </p>
      </div>

      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          onclick={() => (diagramTab = "2d-profile")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-profile'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Profile
        </button>
        <button
          type="button"
          onclick={() => (diagramTab = "3d-cutaway")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '3d-cutaway'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          3D Cutaway
        </button>
      </div>
    </div>

    {#if diagramTab === "3d-cutaway"}
      <RoofingCutaway3D
        roofType={result.input.roofType}
        buildingLengthMm={result.input.buildingLengthMm}
        buildingWidthMm={result.input.buildingWidthMm}
        overhangMm={result.input.overhangMm}
        pitchRisePer12={result.input.pitchRisePer12}
        materialType={result.input.materialType}
        includeUnderlayment={result.input.includeUnderlayment}
        includeFlashing={result.input.includeFlashing}
        includeDecking={result.input.includeDecking ?? false}
        includeRidgeVent={result.input.includeRidgeVent ?? true}
      />
    {:else}
    <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-4">
      <svg viewBox="0 0 600 230" class="h-44 w-full" role="img" aria-label="Roof pitch cross section">
        <rect x="100" y={roofSvg.baselineY} width="400" height="16" class="fill-[var(--bg-subtle)] stroke-[var(--border-strong)]" />
        <polygon
          points={`80,${roofSvg.baselineY} ${roofSvg.apexX},${roofSvg.apexY} 520,${roofSvg.baselineY}`}
          stroke-width="2"
          class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
        />
        <line x1={roofSvg.apexX} y1={roofSvg.apexY} x2={roofSvg.apexX} y2={roofSvg.baselineY} stroke="var(--accent-brass)" stroke-dasharray="6 4" stroke-width="1.5" />
        <text x="300" y="226" text-anchor="middle" class="fill-[var(--text-secondary)] font-mono-num text-[11px]">
          Pitch {input.pitchRisePer12}:12 ({result.pitchAngleDeg}°) · Slope Factor ×{result.slopeFactor.toFixed(3)}
        </text>
      </svg>
    </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Roofing inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Roof Footprint &amp; Pitch</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Converts flat building footprint to sloped roof area, US roofing squares, bundles, and underlayment.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Quick Presets</span>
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

    <div class="grid grid-cols-3 gap-1.5">
      {#each [
        { id: "gable", label: "Gable" },
        { id: "hip", label: "Hip (+5%)" },
        { id: "shed", label: "Shed / Lean-To" },
      ] as opt (opt.id)}
        <button
          type="button"
          onclick={() => (input.roofType = opt.id as RoofType)}
          class="rounded-lg border px-2 py-2 text-xs font-medium {input.roofType === opt.id
            ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
            : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'}"
        >
          {opt.label}
        </button>
      {/each}
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Building Length"
        bind:valueMm={input.buildingLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={60000}
      />
      <SmartDimensionInput
        label="Building Width (Span)"
        bind:valueMm={input.buildingWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={40000}
      />
      <SmartDimensionInput
        label="Eave / Rake Overhang"
        bind:valueMm={input.overhangMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={0}
        maxMm={1500}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Roofing Material
        <select bind:value={input.materialType} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value="shingles">Asphalt Shingles</option>
          <option value="tiles">Interlocking Roof Tiles</option>
          <option value="metal">Standing Seam Metal</option>
        </select>
      </label>
    </div>

    <!-- Interactive Pitch Slider -->
    <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-3.5">
      <div class="flex items-center justify-between text-xs">
        <span class="font-medium text-[var(--text-secondary)]">Roof Pitch / Slope</span>
        <span class="font-mono-num font-bold text-[var(--accent-blueprint)]">
          {input.pitchRisePer12.toFixed(1)}:12 ({result.pitchAngleDeg}° · ×{result.slopeFactor.toFixed(3)})
        </span>
      </div>
      <input
        type="range"
        min={2}
        max={14}
        step={0.5}
        bind:value={input.pitchRisePer12}
        class="mt-2 w-full accent-[var(--accent-blueprint)]"
      />
    </div>

    <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Decking, Barrier &amp; Ventilation</span>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-medium text-[var(--text-primary)]">
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeUnderlayment} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Underlayment &amp; Ice Shield
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeFlashing} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Drip Edge, Ridge Cap &amp; Nails
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeDecking} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          OSB / CDX Roof Decking
        </label>
        {#if input.materialType === "shingles"}
          <label class="inline-flex items-center gap-2">
            <input type="checkbox" bind:checked={input.includeStarterStrip} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
            Starter Strip Shingles
          </label>
        {/if}
        {#if input.roofType !== "shed"}
          <label class="inline-flex items-center gap-2">
            <input type="checkbox" bind:checked={input.includeRidgeVent} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
            Continuous Ridge Vent
          </label>
        {/if}
        <label class="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <span>Vent Pipe Boots</span>
          <input
            type="number"
            min={0}
            max={20}
            value={input.includePipeBoots ?? 2}
            oninput={(e) => {
              if (e.currentTarget.value !== "") {
                input.includePipeBoots = Math.max(0, Math.min(20, Math.round(e.currentTarget.valueAsNumber || 0)));
              }
            }}
            class="field-input font-mono-num !min-h-[34px] w-16 px-2 py-1 text-center text-xs text-[var(--text-primary)]"
          />
        </label>
      </div>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Roofing takeoff results">
    {#if result.warnings.length > 0}
      <div class="flex items-start gap-2 rounded-xl border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] p-3 text-xs text-[var(--text-primary)]">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brass)]" />
        <div class="space-y-0.5">
          {#each result.warnings as w}
            <p>{w}</p>
          {/each}
        </div>
      </div>
    {/if}


    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-structural)] pb-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Sloped Roof Area ({result.activeScenario.label})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {market === "us"
              ? `${result.activeScenario.squares.toFixed(1)} Squares`
              : formatArea(result.activeScenario.areaM2, unitSystem)}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            {formatArea(result.activeScenario.areaM2, unitSystem)} · Rafter run: {formatMm(result.rafterLengthMm, unitSystem)} · {pricing.label}
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            onclick={handleAddToProject}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
          >
            {#if addedMessage}
              <Check class="h-3.5 w-3.5" />
              {addedMessage}
            {:else}
              <FolderPlus class="h-3.5 w-3.5" />
              Add All to Project
            {/if}
          </button>
          <button
            type="button"
            onclick={handleExportPdf}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            PDF
          </button>
          <button
            type="button"
            onclick={copyShareUrl}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              Share
            {/if}
          </button>
          {#if !embed}
            <button
              type="button"
              onclick={() => (embedModalOpen = true)}
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              Embed
            </button>
          {/if}
        </div>
      </div>

      <div class="studio-options">
        {#each SCENARIO_LIST as sc (sc.id)}
          {@const sData = result.scenarios[sc.id]}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg px-2.5 py-1.5 text-left transition-colors {input.scenario === sc.id
              ? 'bg-[var(--bg-surface)] shadow-xs'
              : 'hover:bg-[var(--bg-surface)]/50'}"
          >
            <div class="text-[11px] font-medium text-[var(--text-secondary)]">+{sData.wastePercent}% ({sc.id})</div>
            <div class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              {market === "us" ? `${sData.squares.toFixed(1)} sq` : formatArea(sData.areaM2, unitSystem)}
            </div>
          </button>
        {/each}
      </div>
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Roofing Materials &amp; Accessories</h3>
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
        <button
          type="button"
          onclick={() => (showMathProof = !showMathProof)}
          class="flex w-full items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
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
    headline={market === "us" ? `${result.activeScenario.squares.toFixed(1)} Squares` : formatArea(result.activeScenario.areaM2, unitSystem)}
    sublabel={pricing.label}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/roofing-calculator"
  title="Roofing Pitch & Squares Calculator"
  marketStandard={market}
  theme={regionStore.theme}
/>
