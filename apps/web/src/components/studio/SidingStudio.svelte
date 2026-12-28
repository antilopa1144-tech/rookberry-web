<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { editPrice, priceSummary, validPrices } from "../../lib/pricing";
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
    computeSiding,
    createDefaultSidingInput,
    decodeShareState,
    formatArea,
    formatLinear,
    formatMm, MM_PER_FOOT,
    SCENARIO_LIST,
    SIDING_PRESETS,
    type MarketStandard,
    type ScenarioId,
    type SidingInput,
    type SidingMaterialType,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadSidingPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import SidingCutaway3D from "./SidingCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<SidingInput>(createDefaultSidingInput("us"));
  let diagramTab = $state<"2d-elevation" | "3d-cutaway">("2d-elevation");
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(SIDING_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<SidingInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeSiding(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  function loadShed() {
    // Two 12 ft ends and two 16 ft sides have an average run of 14 ft.
    input = { ...input, materialType: "vinyl-lap", wallCount: 4, wallLengthMm: 14 * MM_PER_FOOT,
      wallHeightMm: 8 * MM_PER_FOOT, gableWidthMm: 12 * MM_PER_FOOT, gableHeightMm: 3 * MM_PER_FOOT,
      gableCount: 2, outsideCorners: 4, insideCorners: 0, windowCount: 0, doorCount: 0 };
  }

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      materialType: p.materialType,
      wallLengthMm: p.wallLengthMm,
      wallHeightMm: p.wallHeightMm,
      wallCount: p.wallCount,
      gableWidthMm: p.gableWidthMm,
      gableHeightMm: p.gableHeightMm,
      gableCount: p.gableCount,
      windowCount: p.windowCount,
      windowWidthMm: p.windowWidthMm,
      windowHeightMm: p.windowHeightMm,
      doorCount: p.doorCount,
      doorWidthMm: p.doorWidthMm,
      doorHeightMm: p.doorHeightMm,
      outsideCorners: p.outsideCorners,
      insideCorners: p.insideCorners,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadSidingPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "siding",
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
      const decoded = decodeShareState<{ v: 1; input: SidingInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultSidingInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultSidingInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });

  // Facade elevation SVG scaling helper
  const svgW = $derived(Math.max(4000, result.input.wallLengthMm));
  const svgWallH = $derived(Math.max(2000, result.input.wallHeightMm));
  const svgGableH = $derived(result.input.gableCount > 0 ? result.input.gableHeightMm : 0);
  const svgTotalH = $derived(svgWallH + svgGableH);
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- 2D Facade Elevation or 3D Wall Cladding Cutaway -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    {#if market === "us"}
      <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Siding squares and pieces">
        <h3 class="font-semibold">Siding squares &amp; pieces</h3>
        <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={loadShed}>Load 12×16 ft vinyl shed</button>
        <p class="text-xs">Shed example · four 8 ft walls averaging 14 ft long, two 12×3 ft gables, no openings. Add doors and windows below.</p>
        <p aria-live="polite">{formatArea(result.wallAreaM2, unitSystem)} walls + {formatArea(result.gableAreaM2, unitSystem)} gables − {formatArea(result.openingsAreaM2, unitSystem)} openings</p>
        <strong class="block">{result.squaresUs} siding squares before waste</strong>
        {#if result.vinyl}
          <label class="flex flex-wrap items-center gap-2 text-xs">Pieces in a 200 sq ft carton
            <select class="field-input w-24 px-2 py-2" value={result.input.vinylPiecesPerCarton}
              onchange={(e) => input.vinylPiecesPerCarton = Number(e.currentTarget.value)}>
              {#each [16,20,22,24,26,28,30] as n}<option value={n}>{n}</option>{/each}
            </select>
          </label>
          <p class="text-xs">Check the package label. One square covers 100 sq ft.</p>
          <p aria-live="polite"><strong>{result.vinyl.piecesPerSquare} pieces per square</strong> · {result.vinyl.piecesWithWaste} pieces with waste · {result.vinyl.cartons} whole cartons</p>
        {/if}
      </section>
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway" ? "3D Exterior Cladding & Envelope Cutaway" : "2D Facade & Gable Elevation Diagram"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Gross {formatArea(result.grossAreaM2, unitSystem)} − Openings {formatArea(result.openingsAreaM2, unitSystem)} = Net {formatArea(result.netAreaM2, unitSystem)}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-blueprint)]">
          {result.squaresUs} US Squares
        </span>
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
    </div>

    {#if diagramTab === "3d-cutaway"}
      <SidingCutaway3D
        materialType={result.input.materialType}
        wallLengthMm={result.input.wallLengthMm}
        wallHeightMm={result.input.wallHeightMm}
        gableHeightMm={result.input.gableHeightMm}
        gableCount={result.input.gableCount}
        windowCount={result.input.windowCount}
        doorCount={result.input.doorCount}
        includeFurringStrips={result.input.includeFurringStrips ?? false}
        includeRigidFoam={result.input.includeRigidFoam ?? false}
        includeFlashingTape={result.input.includeFlashingTape ?? true}
      />
    {:else}
      <svg
        viewBox={`-500 -400 ${svgW + 1000} ${svgTotalH + 850}`}
        class="h-64 w-full"
        role="img"
        aria-label="House facade and gable siding diagram"
      >
        <!-- Gable Triangle -->
        {#if result.input.gableCount > 0 && svgGableH > 0}
          <polygon
            points={`0,${svgGableH} ${svgW / 2},0 ${svgW},${svgGableH}`}
            class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-blueprint)]"
            stroke-width={Math.max(35, svgW * 0.005)}
          />
        {/if}

        <!-- Main Wall Facade -->
        <rect
          x="0"
          y={svgGableH}
          width={svgW}
          height={svgWallH}
          class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
          stroke-width={Math.max(40, svgW * 0.006)}
        />

        <!-- Horizontal Siding Course Lines -->
        {#each Array.from({ length: 12 }, (_, i) => i + 1) as course}
          {@const cy = svgGableH + (svgWallH / 13) * course}
          <line
            x1="0"
            y1={cy}
            x2={svgW}
            y2={cy}
            stroke="currentColor"
            stroke-opacity="0.18"
            stroke-width={Math.max(12, svgW * 0.002)}
          />
        {/each}

        <!-- Starter Strip (bottom amber edge) -->
        <line
          x1="0"
          y1={svgTotalH}
          x2={svgW}
          y2={svgTotalH}
          stroke="#f59e0b"
          stroke-width={Math.max(55, svgW * 0.008)}
        />

        <!-- Sample Window & Door Openings on Front Elevation -->
        {#if result.input.doorCount > 0}
          <rect
            x={svgW * 0.18}
            y={svgTotalH - Math.min(svgWallH * 0.85, result.input.doorHeightMm)}
            width={Math.min(svgW * 0.16, result.input.doorWidthMm)}
            height={Math.min(svgWallH * 0.85, result.input.doorHeightMm)}
            class="fill-[var(--bg-surface)] stroke-[var(--accent-brass)]"
            stroke-width={Math.max(25, svgW * 0.004)}
          />
        {/if}
        {#if result.input.windowCount > 0}
          <rect
            x={svgW * 0.56}
            y={svgGableH + svgWallH * 0.28}
            width={Math.min(svgW * 0.18, result.input.windowWidthMm)}
            height={Math.min(svgWallH * 0.45, result.input.windowHeightMm)}
            class="fill-[var(--bg-surface)] stroke-[var(--accent-brass)]"
            stroke-width={Math.max(25, svgW * 0.004)}
          />
        {/if}

        <text
          x={svgW / 2}
          y={svgTotalH + 340}
          text-anchor="middle"
          font-size={Math.max(220, svgW * 0.032)}
          class="fill-[var(--text-secondary)] font-mono-num"
        >
          Wall {formatMm(result.input.wallLengthMm, unitSystem)} × {formatMm(result.input.wallHeightMm, unitSystem)} ({result.input.wallCount} walls)
        </text>
      </svg>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Siding calculator inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Facade Geometry &amp; Cladding</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Supports rectangular walls, gable peaks, window/door deductions, housewrap, and corner trim.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">House &amp; Facade Starters</span>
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

    <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
      Siding / Cladding Material
      <select
        value={input.materialType}
        onchange={(e) => (input.materialType = (e.currentTarget as HTMLSelectElement).value as SidingMaterialType)}
        class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
      >
        <option value="vinyl-lap">Vinyl Lap Siding (2-Square Carton)</option>
        <option value="fiber-cement">Fiber Cement Lap Plank (Hardie / Cedral)</option>
        <option value="wood-clapboard">Wood Clapboard / Cedar Bevel</option>
        <option value="timber-cladding">Timber Shiplap / Tongue &amp; Groove Cladding</option>
      </select>
    </label>

    <div class="grid grid-cols-3 gap-2.5">
      <SmartDimensionInput
        label="Avg Wall Length"
        bind:valueMm={input.wallLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={50000}
      />
      <SmartDimensionInput
        label="Wall Height"
        bind:valueMm={input.wallHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={15000}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Wall Count
        <input
          type="number"
          min={1}
          max={12}
          bind:value={input.wallCount}
          class="field-input font-mono-num px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <div class="grid grid-cols-3 gap-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
      <SmartDimensionInput
        label="Gable Span"
        bind:valueMm={input.gableWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={0}
        maxMm={40000}
      />
      <SmartDimensionInput
        label="Gable Peak Height"
        bind:valueMm={input.gableHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={0}
        maxMm={12000}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Gable Peaks
        <input
          type="number"
          min={0}
          max={8}
          bind:value={input.gableCount}
          class="field-input font-mono-num px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Windows
        <input type="number" min={0} max={60} bind:value={input.windowCount} class="field-input font-mono-num px-2.5 py-1.5 text-sm" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Doors
        <input type="number" min={0} max={20} bind:value={input.doorCount} class="field-input font-mono-num px-2.5 py-1.5 text-sm" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Out Corners
        <input type="number" min={0} max={24} bind:value={input.outsideCorners} class="field-input font-mono-num px-2.5 py-1.5 text-sm" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        In Corners
        <input type="number" min={0} max={24} bind:value={input.insideCorners} class="field-input font-mono-num px-2.5 py-1.5 text-sm" />
      </label>
    </div>

    <div class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3">
      <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        Rainscreen, Insulation &amp; Weather Envelope
      </div>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeFurringStrips ?? false}
          onchange={(e) => (input.includeFurringStrips = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Ventilated Rainscreen Furring Strips (16" / 400 mm O.C.)
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeRigidFoam ?? false}
          onchange={(e) => (input.includeRigidFoam = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Continuous Exterior Rigid Foam Sheathing (1" / 25 mm)
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeFlashingTape ?? true}
          onchange={(e) => (input.includeFlashingTape = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Window/Door Butyl Flashing &amp; Housewrap Seam Tape
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeCaulk ?? true}
          onchange={(e) => (input.includeCaulk = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Color-Matched Exterior Perimeter Caulk
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Siding facade elevation and takeoff">
    {#if !result.materials.length}
      <p role="alert">Openings cover the entire wall or exceed its area. Check dimensions and counts before ordering.</p>
    {/if}

    <!-- Scenarios & Material BOM -->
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
          <div class="text-xs font-medium text-[var(--text-secondary)]">Net Cladding Takeoff</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--accent-brass)]">
            {result.materials[0]?.purchaseCount} {result.materials[0]?.purchaseUnitLabel}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            {formatArea(result.netAreaM2, unitSystem)} ({result.squaresUs} sq) · {pricing.label}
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
              Add to Project BOM
            {/if}
          </button>
          <button
            type="button"
            onclick={handleExportPdf}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            PDF ({regionStore.config.paperFormat === "letter" ? "Letter" : "A4"})
          </button>
          <button
            type="button"
            onclick={copyShareUrl}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Share
            {/if}
          </button>
          {#if !embed}
            <button
              type="button"
              onclick={() => (embedModalOpen = true)}
              class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Embed
            </button>
          {/if}
        </div>
      </div>

      <!-- Shopping List -->
      <div class="divide-y divide-[var(--border-structural)] rounded-lg border border-[var(--border-structural)]">
        {#each result.materials as item (item.id)}
          {@const unitPrice = customPrices[item.id]}
          <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
            <div class="min-w-0 flex-1">
              <div class="font-semibold text-[var(--text-primary)]">{item.name}</div>
              <div class="text-[var(--text-secondary)]">
                {item.subtitle} · Exact: <span class="font-mono-num">{item.exactQtyLabel}</span>
              </div>
              <div class="mt-1 flex flex-wrap gap-1.5">
                {#each getRetailerLinks(market, item.affiliateQuery) as shop}
                  <a
                    href={shop.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--accent-blueprint)] hover:underline"
                  >
                    {shop.name} <ExternalLink class="h-2.5 w-2.5" />
                  </a>
                {/each}
              </div>
            </div>
            <div class="flex items-center gap-3">
              <span class="font-mono-num font-bold text-[var(--text-primary)]">
                {item.purchaseCount} {item.purchaseUnitLabel}
              </span>
              <label class="flex items-center gap-1 text-[var(--text-secondary)]">
                <span>{currencySymbol}</span>
                <input type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Price"
                  aria-label={`Unit price for ${item.name}`} value={unitPrice ?? ""}
                  oninput={(e) => customPrices = editPrice(customPrices, item.id, e.currentTarget)}
                  class="field-input font-mono-num w-20 px-1.5 py-1 text-right text-xs"
                />
              </label>
            </div>
          </div>
        {/each}
      </div>

      <!-- Math Proof Accordion -->
      <div>
        <button
          type="button"
          onclick={() => (showMathProof = !showMathProof)}
          class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-blueprint)]"
        >
          <ChevronDown class="h-3.5 w-3.5 transition-transform {showMathProof ? 'rotate-180' : ''}" />
          {showMathProof ? "Hide math proof" : "Show step-by-step math proof"}
        </button>
        {#if showMathProof}
          <div class="mt-2 space-y-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3 text-xs">
            {#each result.mathProof as step}
              <div class="flex flex-wrap justify-between gap-2">
                <span class="font-medium text-[var(--text-primary)]">{step.step}</span>
                <span class="font-mono-num text-[var(--text-secondary)]">{step.formula} = <strong>{step.result}</strong></span>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </section>
  <StickyEstimateBar
    headline={`${result.materials[0]?.purchaseCount ?? 0} ${result.materials[0]?.purchaseUnitLabel ?? "units"}`}
    sublabel={`${pricing.label} · ${result.squaresUs} sq`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/siding-calculator"
  title="Siding, Cladding & Trim Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
