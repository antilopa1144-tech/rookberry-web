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
    Grid2x2,
    Share2,
  } from "@lucide/svelte";
  import {
    computePaverPatio,
    createDefaultPaverPatioInput,
    decodeShareState,
    formatArea,
    formatMm, MM_PER_FOOT,
    formatVolume,
    PAVER_PATIO_PRESETS,
    PAVER_PRESETS,
    SCENARIO_LIST,
    type MarketStandard,
    type PaverLoadClass,
    type PaverPatioInput,
    type PaverPattern,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadPaverPatioPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import PaverPatioCutaway3D from "./PaverPatioCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<PaverPatioInput>(createDefaultPaverPatioInput("us"));
  let diagramTab = $state<"2d-section" | "3d-cutaway">("2d-section");
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const pavers = $derived(PAVER_PRESETS[market]);
  const presets = $derived(PAVER_PATIO_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<PaverPatioInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computePaverPatio(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  function squareExample(feet: number, inches: number) {
    const slab = pavers.find(p => p.id === `us-slab-${inches}x${inches}`);
    if (!slab) return;
    input = { ...input, patioLengthMm: feet * MM_PER_FOOT, patioWidthMm: feet * MM_PER_FOOT,
      paverPresetId: slab.id, paverLengthMm: slab.lengthMm, paverWidthMm: slab.widthMm,
      pattern: "stack", jointGapMm: 0, adjacentToHouse: false, includeBorderCourse: false };
  }

  function applyPatioPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      patioLengthMm: p.patioLengthMm,
      patioWidthMm: p.patioWidthMm,
      pattern: p.pattern,
      adjacentToHouse: p.adjacentToHouse,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadPaverPatioPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "paver-patio",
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
      const decoded = decodeShareState<{ v: 1; input: PaverPatioInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultPaverPatioInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultPaverPatioInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Top Stage: 2D Sub-Base Cross-Section or 3D Paver Cutaway -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Patio grid and edging">
      <h3 class="font-semibold">Paver layout &amp; edging</h3>
      {#if market === "us"}
        <p class="text-xs">Load a freestanding patio with nominal slab sizes and no added joint. Set your actual joint below.</p>
        <div class="flex flex-wrap gap-2">
          {#each [[10,24],[12,12],[12,16]] as [feet,inches]}
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)]" onclick={() => squareExample(feet!, inches!)}>{feet}×{feet} ft · {inches}″ slabs</button>
          {/each}
        </div>
      {/if}
      {#if result.grid}
        <p aria-live="polite"><strong>{result.grid.columns} × {result.grid.rows} = {result.grid.positions} positions</strong> · {result.activeScenario.purchasePavers} pavers with waste</p>
        <p class="text-xs">Each edge piece counts as a position. The order uses area plus waste and assumes reusable cuts.</p>
      {/if}
      <p class="text-xs">{formatMm(result.exposedPerimeterMm, unitSystem)} exposed · {result.edgeRestraintPieces} edging strips · {result.edgeSpikesCount} spikes</p>
      <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)]" aria-pressed={input.adjacentToHouse} onclick={() => input.adjacentToHouse = !input.adjacentToHouse}>
        {input.adjacentToHouse ? "Include all four edges" : "Exclude one house-side length"}
      </button>
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway" ? "3D Patio Base & Pattern Cutaway" : "Patio Layer Cross-Section & Bond"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Base {formatMm(input.baseDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} + Sand {formatMm(input.sandDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · 2% Slope Fall: {formatMm(result.drainageDropMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
        </p>
      </div>

      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          onclick={() => (diagramTab = "2d-section")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-section'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Cross-Section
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
      <PaverPatioCutaway3D
        patioLengthMm={result.input.patioLengthMm}
        patioWidthMm={result.input.patioWidthMm}
        paverLengthMm={result.input.paverLengthMm}
        paverWidthMm={result.input.paverWidthMm}
        paverThicknessMm={result.paverPreset.thicknessMm}
        jointGapMm={result.input.jointGapMm}
        pattern={result.input.pattern}
        baseDepthMm={result.input.baseDepthMm}
        sandDepthMm={result.input.sandDepthMm}
        adjacentToHouse={result.input.adjacentToHouse}
        includeGeotextile={result.input.includeGeotextile}
        includeSupplies={result.input.includeSupplies}
        includeBorderCourse={result.input.includeBorderCourse ?? true}
      />
    {:else}
      <div class="blueprint-grid rounded-xl border border-[var(--border-structural)] p-3 sm:p-4">
        <svg viewBox="0 0 640 140" class="w-full" role="img" aria-label="Patio base, bedding sand, and paver cross-section">
          {#each [0, 1, 2, 3, 4, 5, 6] as idx (idx)}
            <rect
              x={36 + idx * 80}
              y="18"
              width="76"
              height="24"
              rx="2"
              fill={idx % 2 === 0 ? "#CBD5E1" : "#E2E8F0"}
              stroke="var(--accent-blueprint)"
              stroke-width="1.2"
            />
          {/each}
          <text x="320" y="34" text-anchor="middle" fill="#0F172A" font-size="11" font-weight="700" class="font-mono-num">
            {result.paverPreset.label.slice(0, 32)} ({input.pattern.replace("_", " ")})
          </text>
          <rect x="36" y="44" width="556" height="20" fill="#FDE68A" stroke="#B8730B" stroke-width="1" />
          <text x="320" y="58" text-anchor="middle" fill="#78350F" font-size="10" font-weight="600" class="font-mono-num">
            Bedding Sand: {formatMm(input.sandDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} ({formatVolume(result.beddingSandVolumeM3, unitSystem)})
          </text>
          <rect x="36" y="66" width="556" height="36" fill="#94A3B8" stroke="#475569" stroke-width="1" />
          <text x="320" y="88" text-anchor="middle" fill="#0F172A" font-size="11" font-weight="700" class="font-mono-num">
            Compacted Gravel Base: {formatMm(input.baseDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} ({formatVolume(result.gravelBaseVolumeM3, unitSystem)})
          </text>
          {#if input.includeGeotextile}
            <line x1="36" y1="105" x2="592" y2="105" stroke="var(--accent-blueprint)" stroke-width="3" stroke-dasharray="8 4" />
            <text x="320" y="124" text-anchor="middle" fill="var(--accent-blueprint)" font-size="10" font-weight="600" class="font-mono-num">
              Geotextile Separation Fabric · Edge Restraints: {result.edgeRestraintPieces} strips + {result.edgeSpikesCount} spikes
            </text>
          {:else}
            <text x="320" y="124" text-anchor="middle" fill="var(--text-secondary)" font-size="10" class="font-mono-num">
              Subgrade Soil · Edge Restraints: {result.edgeRestraintPieces} strips + {result.edgeSpikesCount} spikes
            </text>
          {/if}
        </svg>
      </div>
    {/if}
  </div>

  <section id="dimensions" class="studio-controls space-y-5" aria-label="Paver patio inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Patio Footprint &amp; Base Layers</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Calculates pavers by bond pattern plus compacted crushed stone, bedding sand, poly sand, and edging.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Patio Presets</span>
      <div class="flex flex-wrap gap-1.5">
        {#each presets as p (p.id)}
          <button
            type="button"
            onclick={() => applyPatioPreset(p.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {p.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Patio Length"
        bind:valueMm={input.patioLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={800}
        maxMm={50000}
      />
      <SmartDimensionInput
        label="Patio Width"
        bind:valueMm={input.patioWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={800}
        maxMm={50000}
      />
    </div>

    <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
      Paver Size Preset
      <select
        bind:value={input.paverPresetId}
        onchange={(e) => {
          const id = (e.currentTarget as HTMLSelectElement).value;
          const found = pavers.find((p) => p.id === id);
          if (found) {
            input = { ...input, paverPresetId: found.id, paverLengthMm: found.lengthMm, paverWidthMm: found.widthMm };
          }
        }}
        class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
      >
        {#each pavers as pv (pv.id)}
          <option value={pv.id}>{pv.label}</option>
        {/each}
      </select>
    </label>

    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Bond Pattern
        <select
          bind:value={input.pattern}
          onchange={(e) => (input.pattern = (e.currentTarget as HTMLSelectElement).value as PaverPattern)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="running_bond">Running Bond (+8%)</option>
          <option value="herringbone_90">90° Herringbone (+10%)</option>
          <option value="herringbone_45">45° Herringbone (+14%)</option>
          <option value="basketweave">Basketweave (+8%)</option>
          <option value="stack">Stack Bond (+5%)</option>
        </select>
      </label>

      <SmartDimensionInput label="Joint gap" bind:valueMm={input.jointGapMm} {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={0} maxMm={20} />

      <SmartDimensionInput
        label="Gravel Base Depth"
        bind:valueMm={input.baseDepthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={50}
        maxMm={350}
      />

      <SmartDimensionInput
        label="Bedding Sand Depth"
        bind:valueMm={input.sandDepthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={15}
        maxMm={60}
      />

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)] col-span-2">
        Load Application
        <select
          value={input.loadClass ?? "pedestrian"}
          onchange={(e) => {
            const lc = (e.currentTarget as HTMLSelectElement).value as PaverLoadClass;
            input.loadClass = lc;
            if (lc === "driveway" && input.baseDepthMm < 150) input.baseDepthMm = 150;
          }}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="pedestrian">Pedestrian Patio / Walkway (≥ 4" / 100 mm base)</option>
          <option value="driveway">Driveway Vehicle Load (≥ 6" / 150 mm base)</option>
        </select>
      </label>
    </div>

    <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.adjacentToHouse} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        1 Side Against House Wall
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeGeotextile} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Geotextile Fabric
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeSupplies} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Edging &amp; Spikes
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeBorderCourse} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Soldier Border Course
      </label>
      <label class="inline-flex items-center gap-2 sm:col-span-2">
        <input type="checkbox" bind:checked={input.includeSealer} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Penetrating Paver Sealer (2 coats)
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Paver patio estimate">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Estimate options">
        {#each SCENARIO_LIST as sc (sc.id)}
          {@const scSummary = result.scenarios.find((s) => s.id === sc.id)!}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg border p-2 text-left text-xs {input.scenario === sc.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 text-[var(--text-secondary)]'}"
          >
            {scSummary.label}
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Grid2x2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Pavers Required ({result.activeScenario.label})
          </div>
          <div class="font-mono-num mt-0.5 flex flex-wrap items-baseline gap-x-2 text-3xl font-bold text-[var(--accent-brass)]">
            <span>{result.activeScenario.purchasePavers.toLocaleString("en-US")}</span>
            <span class="text-base font-semibold text-[var(--text-primary)]">
              pavers · {result.activeScenario.purchasePacks} packs
            </span>
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Area: {formatArea(result.areaM2, unitSystem)} · Gravel: {formatVolume(result.gravelBaseVolumeM3, unitSystem)} · Poly Sand: {result.polymericSandBags} bags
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

      {#if result.warnings.length > 0}
        <div class="space-y-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          {#each result.warnings as warning (warning)}
            <div class="flex items-start gap-2">
              <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-brass)]" />
              <span>{warning}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Hardscape Takeoff &amp; Base Materials</h3>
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
    headline={`${result.activeScenario.purchasePavers.toLocaleString("en-US")} pavers`}
    sublabel={pricing.label}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/paver-patio-calculator"
  title="Paver Patio, Base & Edging"
  marketStandard={market}
  theme={regionStore.theme}
/>
