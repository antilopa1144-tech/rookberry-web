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
    Plus,
    Share2,
    Trash2,
  } from "@lucide/svelte";
  import {
    computeFraming,
    createDefaultFramingInput,
    decodeShareState,
    formatMm, MM_PER_INCH, MM_PER_FOOT,
    FRAMING_PRESETS,
    SCENARIO_LIST,
    type FramingCalculatorInput,
    type FramingOpeningInput,
    type MarketStandard,
    type ScenarioId,
    type StudSize,
    type WallType,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadFramingPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import FramingCutaway3D from "./FramingCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<FramingCalculatorInput>(createDefaultFramingInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let diagramTab = $state<"2d-elevation" | "3d-cutaway">("2d-elevation");
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(FRAMING_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<FramingCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeFraming(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  const spacingOptions = $derived((market === "us" ? [16,24].map(n => n * MM_PER_INCH) : [400,600])
    .map(studSpacingMm => ({
      studSpacingMm, count: computeFraming({ ...effectiveInput, studSpacingMm }).fullStudCount,
    })));

  function plainWall(feet: number) {
    input = { ...input, wallLengthMm: feet * MM_PER_FOOT, wallHeightMm: 8 * MM_PER_FOOT,
      studSpacingMm: 16 * MM_PER_INCH, openings: [], cornerCount: 0, includeBlocking: false };
  }

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      wallLengthMm: p.wallLengthMm,
      wallHeightMm: p.wallHeightMm,
      studSize: p.studSize,
      doubleTopPlate: p.doubleTopPlate,
      openings: p.openings.map((o) => ({ ...o })),
    };
  }

  function addOpening(kind: "door" | "window") {
    const isUs = market === "us";
    const op: FramingOpeningInput =
      kind === "door"
        ? {
            id: `door-${Date.now()}`,
            kind: "door",
            offsetMm: 600,
            widthMm: isUs ? 914.4 : 900,
            heightMm: isUs ? 2032 : 2050,
            sillHeightMm: 0,
          }
        : {
            id: `win-${Date.now()}`,
            kind: "window",
            offsetMm: 1200,
            widthMm: isUs ? 914.4 : 1200,
            heightMm: isUs ? 1219.2 : 1200,
            sillHeightMm: isUs ? 812.8 : 850,
          };
    input = { ...input, openings: [...input.openings, op] };
  }

  function removeOpening(id: string) {
    input = { ...input, openings: input.openings.filter((o) => o.id !== id) };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    if (result.materials.length === 0 || result.exceedsStockLength) return;
    await downloadFramingPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    if (result.materials.length === 0 || result.exceedsStockLength) return;
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "framing",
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
    if (!persisted) {
      addedMessage = "Storage unavailable";
      setTimeout(() => (addedMessage = null), 2400);
      return;
    }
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
      const decoded = decodeShareState<{ v: 1; input: FramingCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultFramingInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultFramingInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });

  const wallW = $derived(result.input.wallLengthMm);
  const wallH = $derived(result.input.wallHeightMm);
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- 2D Framing Elevation & 3D Architectural Cutaway -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Stud spacing comparison">
      <h3 class="font-semibold">Studs by wall length</h3>
      {#if market === "us"}
        <p class="text-xs">Load an 8 ft high wall at 16″ on center. This clears openings, corner backing and blocking.</p>
        <div class="flex flex-wrap gap-2">
          {#each [8,10,12,16,20] as feet}
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => plainWall(feet)}>{feet} ft</button>
          {/each}
        </div>
      {/if}
      <p class="text-xs">Compare regular studs including both ends. Use the spacing on your plans.</p>
      <div class="grid grid-cols-2 gap-2">
        {#each spacingOptions as opt}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={Math.abs(opt.studSpacingMm - input.studSpacingMm) < 0.01}
            onclick={() => input.studSpacingMm = opt.studSpacingMm}>
            {formatMm(opt.studSpacingMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} OC
            <strong class="block text-base">{opt.count} studs</strong>
          </button>
        {/each}
      </div>
      <p class="text-xs" aria-live="polite">{result.fullStudCount} regular + {result.baseStudSticks - result.fullStudCount} additional stock + {result.totalStudSticks - result.baseStudSticks} spare · <strong>{result.totalStudSticks} sticks</strong></p>
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway" ? "3D Wall Framing & Envelope Cutaway" : "2D Stud & Header Framing Elevation"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Stud Cut: {formatMm(result.studLengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · Max Header: {result.headerSummaryLabel}
        </p>
      </div>

      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          onclick={() => (diagramTab = "2d-elevation")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-elevation'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Elevation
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
      <FramingCutaway3D
        wallLengthMm={result.input.wallLengthMm}
        wallHeightMm={result.input.wallHeightMm}
        studSize={result.input.studSize}
        doubleTopPlate={result.input.doubleTopPlate}
        studPositionsMm={result.studPositionsMm}
        openingFrames={result.openingFrames}
        includeSheathing={result.input.includeSheathing}
        includeBlocking={result.input.includeBlocking ?? false}
        includeSillGasket={result.input.includeSillGasket ?? true}
        includeHousewrap={result.input.includeHousewrap ?? true}
        includeInsulation={result.input.includeInsulation ?? true}
        wallType={result.input.wallType ?? "exterior"}
        cornerCount={result.input.cornerCount ?? 2}
      />
    {:else}
    <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-4">
      <svg viewBox={`0 0 ${wallW} ${wallH}`} class="max-h-64 w-full" role="img" aria-label="Wall framing elevation">
        <!-- Bottom plate -->
        <rect x="0" y={wallH - 38} width={wallW} height="38" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="4" />
        <!-- Top plate(s) -->
        <rect x="0" y="0" width={wallW} height={input.doubleTopPlate ? 76 : 38} class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="4" />
        <!-- Common studs -->
        {#each result.studPositionsMm as sx (sx)}
          <rect
            x={sx}
            y={input.doubleTopPlate ? 76 : 38}
            width="38"
            height={wallH - (input.doubleTopPlate ? 114 : 76)}
            class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"
            stroke-width="3"
          />
        {/each}
        <!-- Openings: King, Jack, Header, Sill, Cripples -->
        {#each result.openingFrames as op (op.id)}
          {@const topPlateH = input.doubleTopPlate ? 76 : 38}
          {@const openTopY = wallH - 38 - op.sillHeightMm - op.heightMm}
          <!-- King studs -->
          <rect x={op.kingStudsX[0]} y={topPlateH} width="38" height={wallH - topPlateH - 38} class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="3" />
          <rect x={op.kingStudsX[1]} y={topPlateH} width="38" height={wallH - topPlateH - 38} class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="3" />
          <!-- Jack studs -->
          <rect x={op.jackStudsX[0]} y={openTopY} width="38" height={wallH - 38 - openTopY} class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="3" />
          <rect x={op.jackStudsX[1] - 38} y={openTopY} width="38" height={wallH - 38 - openTopY} class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="3" />
          <!-- Header -->
          <rect x={op.offsetMm} y={Math.max(topPlateH, openTopY - op.headerHeightMm)} width={op.widthMm} height={op.headerHeightMm} class="fill-[var(--status-waste-soft)] stroke-[var(--status-waste)]" stroke-width="4" />
          <!-- Window sill & bottom cripples -->
          {#if op.kind === "window"}
            <rect x={op.offsetMm} y={wallH - 38 - op.sillHeightMm} width={op.widthMm} height="38" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="3" />
            {#each op.cripplesBelowX as cx (cx)}
              <rect x={cx} y={wallH - op.sillHeightMm} width="38" height={Math.max(0, op.sillHeightMm - 38)} class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="3" />
            {/each}
          {/if}
          <!-- Top cripples -->
          {#each op.cripplesAboveX as cx (cx)}
            <rect x={cx} y={topPlateH} width="38" height={Math.max(0, openTopY - op.headerHeightMm - topPlateH)} class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="3" />
          {/each}
        {/each}
      </svg>
    </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Wall framing inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Wall Dimensions &amp; Lumber</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Places studs on-center, king/jack studs, headers, cripples, and calculates US board feet.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Wall Presets</span>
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

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Wall Length"
        bind:valueMm={input.wallLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={600}
        maxMm={30000}
      />
      <SmartDimensionInput
        label="Wall Height"
        bind:valueMm={input.wallHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1200}
        maxMm={5000}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Lumber Size
        <select bind:value={input.studSize} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value="2x4">2×4 (45×95 mm)</option>
          <option value="2x6">2×6 (45×145 mm)</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Stud Spacing
        <select bind:value={input.studSpacingMm} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          {#if market === "us"}
            <option value={406.4}>16" OC (Standard)</option>
            <option value={609.6}>24" OC (Wide)</option>
          {:else}
            <option value={600}>600 mm centres</option>
            <option value={400}>400 mm centres</option>
          {/if}
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Wall Type
        <select
          value={input.wallType ?? "exterior"}
          onchange={(e) => {
            const wt = (e.currentTarget as HTMLSelectElement).value as WallType;
            input.wallType = wt;
            if (wt === "interior") {
              input.includeSheathing = false;
              input.includeHousewrap = false;
              input.includeSillGasket = false;
            } else {
              input.includeSheathing = true;
              input.includeHousewrap = true;
              input.includeSillGasket = true;
              input.includeInsulation = true;
            }
          }}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="exterior">Exterior Load-Bearing</option>
          <option value="interior">Interior Partition</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        3-Stud Corners
        <select
          value={input.cornerCount ?? 2}
          onchange={(e) => (input.cornerCount = Number((e.currentTarget as HTMLSelectElement).value) as 0 | 1 | 2)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value={0}>0 Corners (Straight Run)</option>
          <option value={1}>1 California Corner (+2 studs)</option>
          <option value={2}>2 California Corners (+4 studs)</option>
        </select>
      </label>
    </div>

    <!-- Openings -->
    <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-medium text-[var(--text-secondary)]">
          Framed Openings ({input.openings.length})
        </span>
        <div class="flex gap-1.5">
          <button
            type="button"
            onclick={() => addOpening("door")}
            class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)]"
          >
            <Plus class="h-3 w-3" /> Door
          </button>
          <button
            type="button"
            onclick={() => addOpening("window")}
            class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)]"
          >
            <Plus class="h-3 w-3" /> Window
          </button>
        </div>
      </div>

      {#each input.openings as op (op.id)}
        <div class="grid grid-cols-12 items-center gap-1.5 rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2">
          <span class="col-span-2 text-xs font-semibold capitalize text-[var(--text-primary)]">{op.kind}</span>
          <div class="col-span-3">
            <SmartDimensionInput
              label="Start"
              bind:valueMm={op.offsetMm}
              {unitSystem}
              defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
              compact
            />
          </div>
          <div class="col-span-3">
            <SmartDimensionInput
              label="Width"
              bind:valueMm={op.widthMm}
              {unitSystem}
              defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
              style="inches-only"
              metricUnit="mm"
              compact
            />
          </div>
          <div class="col-span-3">
            <SmartDimensionInput
              label="Height"
              bind:valueMm={op.heightMm}
              {unitSystem}
              defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
              style="inches-only"
              metricUnit="mm"
              compact
            />
          </div>
          <button
            type="button"
            onclick={() => removeOpening(op.id)}
            aria-label="Remove opening"
            class="col-span-1 flex h-7 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--status-waste)]"
          >
            <Trash2 class="h-3.5 w-3.5" />
          </button>
        </div>
      {/each}
    </div>

    <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Plates, Envelope &amp; Cavity Assembly</span>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-medium text-[var(--text-primary)]">
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.doubleTopPlate} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Double Top Plate
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeSheathing} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          OSB Wall Sheathing
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeHousewrap} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Breathable Housewrap (WRB)
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeInsulation} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Cavity Batt Insulation
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeBlocking} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Mid-Height Fire Blocking
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeSillGasket} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Foam Sill Gasket + Anchors
        </label>
      </div>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Wall framing elevation">

    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-structural)] pb-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            {input.studSize} Framing Lumber ({SCENARIO_LIST.find((s) => s.id === input.scenario)?.label})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.totalStudSticks} studs · {result.totalBoardFeet} BF
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            + {result.platePieces} plates · {result.sheathingSheets} OSB sheets · {pricing.label}
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            onclick={handleAddToProject}
            disabled={result.materials.length === 0 || result.exceedsStockLength}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)] disabled:cursor-not-allowed disabled:opacity-45"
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
            disabled={result.materials.length === 0 || result.exceedsStockLength}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            PDF
          </button>
          <button type="button" onclick={copyShareUrl} class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]">
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              Share
            {/if}
          </button>
          {#if !embed}
            <button type="button" onclick={() => (embedModalOpen = true)} class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]">
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              Embed
            </button>
          {/if}
        </div>
      </div>

      <div class="studio-options">
        {#each SCENARIO_LIST as sc (sc.id)}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg px-2 py-1.5 text-center text-xs transition-colors {input.scenario === sc.id
              ? 'bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            {sc.shortLabel}
          </button>
        {/each}
      </div>
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Framing Lumber &amp; Hardware List</h3>
        <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
          {pricing.label}
        </span>
      </div>

      <div class="divide-y divide-[var(--border-structural)]">
        {#if result.warnings.length > 0}
          <div class="space-y-1.5 pb-3 text-xs text-[var(--status-waste)]">
            {#each result.warnings as warning (warning)}
              <div class="flex items-start gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-2.5">
                <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{warning}</span>
              </div>
            {/each}
          </div>
        {/if}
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
    headline={result.exceedsStockLength ? "Exceeds stock length" : `${result.totalStudSticks} studs · ${result.totalBoardFeet} BF`}
    sublabel={pricing.label}
    onAdd={result.exceedsStockLength ? undefined : handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/wall-framing-calculator"
  title="Wall Framing & Board Feet Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
