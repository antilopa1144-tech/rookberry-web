<script lang="ts">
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
    computeDrywall,
    createDefaultDrywallInput,
    decodeShareState,
    DRYWALL_BOARD_TYPES,
    DRYWALL_FINISH_LEVELS,
    DRYWALL_ROOM_PRESETS,
    DRYWALL_STANDARDS,
    encodeShareState,
    formatArea,
    formatMm,
    getTerminology,
    getUiStrings,
    SCENARIO_LIST,
    type DrywallBoardType,
    type DrywallCalculatorInput,
    type DrywallFinishLevel,
    type DrywallOpeningInput,
    type DrywallScope,
    type MarketStandard,
    type ScenarioId,
    type SheetOrientation,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadDrywallPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import DrywallCutaway3D from "./DrywallCutaway3D.svelte";

  let { embed = false, initialMarket = undefined }: { embed?: boolean; initialMarket?: MarketStandard } = $props();
  const ui = $derived(getUiStrings(regionStore.uiLang));

  let input = $state<DrywallCalculatorInput>(createDefaultDrywallInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let diagramTab = $state<"elevation" | "3d-cutaway" | "cut-plan">("elevation");
  let showMathProof = $state(false);
  let showAdvancedSpecs = $state(false);
  let hoveredPiece = $state<{ label: string; dims: string } | null>(null);
  let svgElevationEl = $state<SVGSVGElement | null>(null);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const std = $derived(DRYWALL_STANDARDS[market]);
  const terms = $derived(getTerminology(market));
  const roomPresets = $derived(DRYWALL_ROOM_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<DrywallCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeDrywall(effectiveInput));

  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const unitPrice = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * unitPrice;
    }, 0),
  );

  function applyRoomPreset(presetId: string) {
    const preset = roomPresets.find((p) => p.id === presetId);
    if (!preset) return;
    input = {
      ...input,
      scope: preset.scope,
      wallLengthMm: preset.wallLengthMm,
      roomWidthMm: preset.roomWidthMm,
      wallHeightMm: preset.wallHeightMm,
      openings: preset.openings.map((o) => ({ ...o })),
    };
  }

  function addOpening(kind: "door" | "window") {
    const isUs = market === "us";
    const newOpening: DrywallOpeningInput =
      kind === "door"
        ? {
            id: `door-${Date.now()}`,
            label: isUs ? "Interior Door (36\"×80\")" : "Interior Door (830×2000)",
            widthMm: isUs ? 914.4 : 830,
            heightMm: isUs ? 2032 : 2000,
            count: 1,
          }
        : {
            id: `win-${Date.now()}`,
            label: isUs ? "Window (36\"×48\")" : "Window (1200×1200)",
            widthMm: isUs ? 914.4 : 1200,
            heightMm: isUs ? 1219.2 : 1200,
            count: 1,
          };
    input = { ...input, openings: [...input.openings, newOpening] };
  }

  function removeOpening(id: string) {
    input = { ...input, openings: input.openings.filter((o) => o.id !== id) };
  }

  async function copyShareUrl() {
    const token = encodeShareState({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    const url = new URL(window.location.href);
    url.searchParams.set("s", token);
    await navigator.clipboard.writeText(url.toString());
    window.history.replaceState({}, "", url.toString());
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadDrywallPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  function downloadSvgBlueprint() {
    if (!svgElevationEl) return;
    const serialized = new XMLSerializer().serializeToString(svgElevationEl);
    const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rookberry-drywall-elevation.svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "drywall",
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
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = `Added ${result.materials.length} items`;
    } else {
      addedMessage = "Storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2400);
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam ?? initialMarket);
    } else if (initialMarket && !regionParam && !params.get("s")) {
      regionStore.applyRegionPreset(initialMarket, false);
    }

    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<{ v: 1; input: DrywallCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
      if (decoded?.v === 1 && decoded.input) {
        hydratedFromShare = true;
        regionStore.applyRegionPreset(decoded.input.marketStandard, false);
        regionStore.setUnitSystem(decoded.input.unitSystem, false);
        input = decoded.input;
        if (decoded.customPrices) customPrices = { ...decoded.customPrices };
        lastMarketSynced = decoded.input.marketStandard;
      }
    }

    if (!hydratedFromShare) {
      lastMarketSynced = regionStore.marketStandard;
      input = createDefaultDrywallInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultDrywallInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });

  const wallW = $derived(result.primarySheetLayout.input.surfaceWidthMm);
  const wallH = $derived(result.primarySheetLayout.input.surfaceHeightMm);
  const primaryPlacements = $derived(result.primarySheetLayout.layers[0]?.placements ?? []);
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- CANVAS-FIRST 2D BLUEPRINT STAGE -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway"
            ? "3D Drywall Wall Assembly & Finish Cutaway"
            : diagramTab === "cut-plan"
              ? "1D Sheet Cut Optimization"
              : "2D Sheet Elevation & Cut Map"}
        </h3>
        <p class="text-xs text-[var(--text-secondary)]">
          Primary wall ({formatMm(wallW, unitSystem)} × {formatMm(wallH, unitSystem)}) ·
          {DRYWALL_BOARD_TYPES[result.boardType].shortLabel} · {result.finishLevel}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
          <button
            type="button"
            onclick={() => (diagramTab = "elevation")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === 'elevation'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            Wall Elevation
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
          <button
            type="button"
            onclick={() => (diagramTab = "cut-plan")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === 'cut-plan'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            Sheet Cuts ({result.primarySheetLayout.stock.length})
          </button>
        </div>
        {#if diagramTab === "elevation"}
          <button
            type="button"
            onclick={downloadSvgBlueprint}
            title="Download scaled SVG blueprint"
            class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <FileDown class="h-3 w-3 text-[var(--accent-brass)]" />
            SVG
          </button>
        {/if}
      </div>
    </div>

    {#if diagramTab === "3d-cutaway"}
      <DrywallCutaway3D
        wallLengthMm={wallW}
        wallHeightMm={wallH}
        studSpacingMm={result.input.studSpacingMm}
        layers={result.input.layers}
        boardType={result.boardType}
        finishLevel={result.finishLevel}
        includeFraming={result.input.includeFraming}
        includeFinishing={result.input.includeFinishing}
        includeInsulation={result.input.includeInsulation ?? false}
        marketStandard={market}
        placements={primaryPlacements}
      />
    {:else if diagramTab === "elevation"}
      {@const dimTick = Math.max(40, wallW * 0.015)}
      {@const topDimY = -120}
      {@const leftDimX = -150}
      {@const dimFont = Math.max(95, Math.min(wallW, wallH) * 0.044)}
      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-3">
        <svg
          bind:this={svgElevationEl}
          viewBox={`-340 -230 ${wallW + 460} ${wallH + 340}`}
          class="max-h-72 w-full"
          role="img"
          aria-label="2D wall drywall sheet elevation"
        >
          <!-- Top CAD Width Extension & Dimension Line -->
          <line x1="0" y1="0" x2="0" y2={topDimY - dimTick} stroke="var(--border-strong)" stroke-width={Math.max(5, wallW * 0.002)} />
          <line x1={wallW} y1="0" x2={wallW} y2={topDimY - dimTick} stroke="var(--border-strong)" stroke-width={Math.max(5, wallW * 0.002)} />
          <line x1="0" y1={topDimY} x2={wallW} y2={topDimY} stroke="var(--accent-brass)" stroke-width={Math.max(6, wallW * 0.0025)} />
          <text
            x={wallW / 2}
            y={topDimY - dimTick * 0.65}
            text-anchor="middle"
            font-size={dimFont}
            class="fill-[var(--accent-brass)] font-mono-num font-semibold"
          >
            {formatMm(wallW, unitSystem)}
          </text>

          <!-- Left CAD Height Extension & Dimension Line -->
          <line x1="0" y1="0" x2={leftDimX - dimTick} y2="0" stroke="var(--border-strong)" stroke-width={Math.max(5, wallW * 0.002)} />
          <line x1="0" y1={wallH} x2={leftDimX - dimTick} y2={wallH} stroke="var(--border-strong)" stroke-width={Math.max(5, wallW * 0.002)} />
          <line x1={leftDimX} y1="0" x2={leftDimX} y2={wallH} stroke="var(--accent-brass)" stroke-width={Math.max(6, wallW * 0.0025)} />
          <text
            x={leftDimX - dimTick * 0.8}
            y={wallH / 2}
            text-anchor="middle"
            transform={`rotate(-90 ${leftDimX - dimTick * 0.8} ${wallH / 2})`}
            font-size={dimFont}
            class="fill-[var(--accent-brass)] font-mono-num font-semibold"
          >
            {formatMm(wallH, unitSystem)}
          </text>

          {#each primaryPlacements as piece (piece.id)}
            {@const pieceDims = `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`}
            <g
              class="cad-piece cursor-pointer hover:opacity-85"
              onmouseenter={() => (hoveredPiece = { label: piece.whole ? "Full Sheet" : "Cut Piece", dims: pieceDims })}
              onmouseleave={() => (hoveredPiece = null)}
            >
              <title>
                {piece.whole ? "Full Sheet" : "Cut Piece"}: {pieceDims}
              </title>
              <rect
                x={piece.xMm}
                y={piece.yMm}
                width={piece.widthMm}
                height={piece.heightMm}
                stroke-width={Math.max(wallW, wallH) * 0.004}
                class={piece.whole
                  ? "fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
                  : "fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"}
              />
              {#if piece.widthMm > wallW * 0.14 && piece.heightMm > wallH * 0.14}
                <text
                  x={piece.xMm + piece.widthMm / 2}
                  y={piece.yMm + piece.heightMm / 2}
                  text-anchor="middle"
                  dominant-baseline="middle"
                  font-size={Math.max(100, Math.min(wallW, wallH) * 0.052)}
                  class="fill-[var(--text-primary)] font-mono-num font-semibold"
                >
                  {piece.whole ? "FULL" : `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`}
                </text>
              {/if}
            </g>
          {/each}
        </svg>

        <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-structural)] pt-2 text-xs text-[var(--text-secondary)]">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1">
              <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)]"></span>
              Full {terms.sheetUnit} ({result.primarySheetLayout.wholePlacements})
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)]"></span>
              Cut piece ({result.primarySheetLayout.cutPieces})
            </span>
          </div>
          <div class="font-mono-num flex items-center gap-3">
            {#if hoveredPiece}
              <span class="font-semibold text-[var(--accent-brass)]">
                {hoveredPiece.label}: {hoveredPiece.dims}
              </span>
            {:else}
              {#each result.primarySheetLayout.comparisons as cmp (cmp.orientation)}
                <span>
                  {cmp.orientation === "horizontal" ? "Horiz" : "Vert"}: {cmp.baseSheets} ({cmp.wastePercent}% waste)
                </span>
              {/each}
            {/if}
          </div>
        </div>
      </div>
    {:else}
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {#each result.primarySheetLayout.stock as st (st.index)}
          <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
            <div class="mb-1.5 flex items-center justify-between text-xs">
              <strong class="font-mono-num text-[var(--text-primary)]">Sheet #{st.index}</strong>
              <span class="font-mono-num text-[var(--text-secondary)]">
                {st.cuts.length} cut{st.cuts.length === 1 ? "" : "s"}
              </span>
            </div>
            <svg
              viewBox={`0 0 ${result.primarySheetLayout.orientedSheetWidthMm} ${result.primarySheetLayout.orientedSheetHeightMm}`}
              class="max-h-36 w-full rounded border border-[var(--border-structural)] bg-[var(--bg-subtle)]"
            >
              {#each st.cuts as cut, i (cut.pieceId + i)}
                <rect
                  x={cut.xMm}
                  y={cut.yMm}
                  width={cut.widthMm}
                  height={cut.heightMm}
                  stroke-width="10"
                  class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
                />
              {/each}
            </svg>
          </div>
        {/each}
      </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Drywall parameters">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">
        Room & {terms.drywall} Specs
      </h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Auto-switches sheet sizes, framing spacing, and compound containers by region.
      </p>
    </div>

    <!-- Room Starters -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Room Presets</span>
      <div class="flex flex-wrap gap-1.5">
        {#each roomPresets as preset (preset.id)}
          <button
            type="button"
            onclick={() => applyRoomPreset(preset.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {preset.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Scope -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Project Scope</span>
      <div class="grid grid-cols-2 gap-1.5">
        {#each [
          { id: "room-walls", label: "4 Room Walls" },
          { id: "room-and-ceiling", label: "Walls + Ceiling" },
          { id: "single-wall", label: "Single Wall" },
          { id: "partition", label: "2-Sided Partition" },
        ] as opt (opt.id)}
          <button
            type="button"
            onclick={() => (input.scope = opt.id as DrywallScope)}
            class="rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors {input.scope === opt.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)] font-semibold'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            {opt.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Dimensions -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label={input.scope === "room-walls" || input.scope === "room-and-ceiling" ? "Room Length" : "Wall Length"}
        bind:valueMm={input.wallLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={500}
        maxMm={30000}
      />

      {#if input.scope === "room-walls" || input.scope === "room-and-ceiling"}
        <SmartDimensionInput
          label="Room Width"
          bind:valueMm={input.roomWidthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={500}
          maxMm={30000}
        />
      {/if}

      <SmartDimensionInput
        label="Ceiling / Wall Height"
        bind:valueMm={input.wallHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={6000}
      />
    </div>

    <!-- Openings -->
    <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-medium text-[var(--text-secondary)]">
          Doors & Windows ({input.openings.reduce((s, o) => s + o.count, 0)})
        </span>
        <div class="flex gap-1.5">
          <button
            type="button"
            onclick={() => addOpening("door")}
            class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            <Plus class="h-3 w-3" /> Door
          </button>
          <button
            type="button"
            onclick={() => addOpening("window")}
            class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            <Plus class="h-3 w-3" /> Window
          </button>
        </div>
      </div>

      {#if input.openings.length === 0}
        <p class="text-xs text-[var(--text-secondary)]">No openings deducted.</p>
      {:else}
        <div class="space-y-2">
          {#each input.openings as opening (opening.id)}
            <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
              <div class="flex items-center gap-1.5">
                <input
                  type="text"
                  bind:value={opening.label}
                  aria-label="Opening label"
                  class="field-input min-w-0 flex-1 px-2.5 py-1 text-xs font-medium"
                />
                <div class="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                  <span>×</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    bind:value={opening.count}
                    aria-label="Opening count"
                    class="field-input font-mono-num w-11 px-1 py-1 text-center text-xs"
                  />
                </div>
                <button
                  type="button"
                  onclick={() => removeOpening(opening.id)}
                  aria-label="Delete opening"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--status-waste-soft)] hover:text-[var(--status-waste)]"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div class="flex items-center gap-1.5">
                  <span class="font-mono-num text-[10px] font-semibold text-[var(--text-secondary)]">W</span>
                  <div class="min-w-0 flex-1">
                    <SmartDimensionInput
                      bind:valueMm={opening.widthMm}
                      {unitSystem}
                      defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
                      style="inches-only"
                      metricUnit="mm"
                      compact
                    />
                  </div>
                </div>
                <div class="flex items-center gap-1.5">
                  <span class="font-mono-num text-[10px] font-semibold text-[var(--text-secondary)]">H</span>
                  <div class="min-w-0 flex-1">
                    <SmartDimensionInput
                      bind:valueMm={opening.heightMm}
                      {unitSystem}
                      defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
                      style="inches-only"
                      metricUnit="mm"
                      compact
                    />
                  </div>
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Board Core & Finish Grade Specs (Q2 / Q3 / Q4) -->
    <div class="space-y-3 border-t border-[var(--border-structural)] pt-3">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Board Core Type
          <select
            value={input.boardType ?? "standard"}
            onchange={(e) => (input.boardType = (e.currentTarget as HTMLSelectElement).value as DrywallBoardType)}
            class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
          >
            {#each Object.values(DRYWALL_BOARD_TYPES) as bt (bt.id)}
              <option value={bt.id}>{bt.label}</option>
            {/each}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Finish Level (Mud &amp; Skim)
          <select
            value={input.finishLevel ?? "Q3"}
            onchange={(e) => (input.finishLevel = (e.currentTarget as HTMLSelectElement).value as DrywallFinishLevel)}
            class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
          >
            {#each Object.values(DRYWALL_FINISH_LEVELS) as fl (fl.id)}
              <option value={fl.id}>{fl.label}</option>
            {/each}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Outside Corners (Bead Sticks)
          <input
            type="number"
            min={0}
            max={20}
            value={input.outsideCornersCount ?? 2}
            oninput={(e) => {
              if (e.currentTarget.value !== "") {
                input.outsideCornersCount = Math.max(0, Math.min(20, Math.round(e.currentTarget.valueAsNumber || 0)));
              }
            }}
            class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
          />
        </label>

        <label class="flex items-center gap-2 self-end pb-2 text-xs font-medium text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeInsulation} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Acoustic Cavity Mineral Wool
        </label>
      </div>
    </div>

    <!-- Collapsible Advanced Sheet & Framing Specs -->
    <div class="border-t border-[var(--border-structural)] pt-3">
      <button
        type="button"
        onclick={() => (showAdvancedSpecs = !showAdvancedSpecs)}
        class="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 px-3 py-2 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
      >
        <div>
          <span class="font-semibold text-[var(--text-primary)]">Advanced Sheet &amp; Framing Specs</span>
          <span class="font-mono-num mt-0.5 block text-[11px] text-[var(--text-secondary)]">
            {std.sheets.find((s) => s.id === input.sheetPresetId)?.label ?? ""} · {input.layers}× Layer
          </span>
        </div>
        <ChevronDown class="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform {showAdvancedSpecs ? 'rotate-180' : ''}" />
      </button>

      {#if showAdvancedSpecs}
        <div class="mt-3 space-y-3">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
              {terms.drywall} {terms.sheetUnit} size
              <select bind:value={input.sheetPresetId} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
                {#each std.sheets as s (s.id)}
                  <option value={s.id}>{s.label}</option>
                {/each}
              </select>
            </label>

            <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Stud Spacing
              <select bind:value={input.studSpacingMm} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
                {#each std.studSpacings as sp (sp.valueMm)}
                  <option value={sp.valueMm}>{sp.label}</option>
                {/each}
              </select>
            </label>

            <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Hanging Orientation
              <select bind:value={input.orientation} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
                <option value="auto">Auto (Optimal)</option>
                <option value="horizontal">Horizontal (Railroad)</option>
                <option value="vertical">Vertical (Stand-up)</option>
              </select>
            </label>

            <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Layers
              <select bind:value={input.layers} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
                <option value={1}>Single Layer (Standard)</option>
                <option value={2}>Double Layer (Acoustic / Fire)</option>
              </select>
            </label>
          </div>

          <div class="flex flex-wrap gap-4 pt-1 text-xs font-medium text-[var(--text-primary)]">
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.includeFraming} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
              Include {terms.framingSystem}
            </label>
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.includeFinishing} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
              Include Mud, Tape & Primer
            </label>
          </div>
        </div>
      {/if}
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Drywall results">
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


    <!-- Lightweight Inspector Telemetry + Actions -->
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-structural)] pb-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Purchase Total ({result.activeScenario.label})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.activeScenario.purchaseSheets} {result.activeScenario.purchaseSheets === 1 ? terms.sheetUnit : terms.sheetUnitPlural}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Net coverage: {formatArea(result.geometry.totalCoverageAreaM2, unitSystem)} · Exact: {result.activeScenario.exactSheets.toFixed(1)} · Est. {currencySymbol}{estimatedTotalCost.toFixed(0)} all-in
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
              {ui.addToBom}
            {/if}
          </button>
          <button
            type="button"
            onclick={handleExportPdf}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            {ui.exportPdf}
          </button>
          <button
            type="button"
            onclick={copyShareUrl}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              {ui.shareLink}
            {/if}
          </button>
          {#if !embed}
            <button
              type="button"
              onclick={() => (embedModalOpen = true)}
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              {ui.embedWidget}
            </button>
          {/if}
        </div>
      </div>

      <div class="studio-options" role="group" aria-label="Waste allowance scenario">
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
            <div class="text-[11px] font-medium text-[var(--text-secondary)]">{sc.shortLabel}</div>
            <div class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              {sData.purchaseSheets} {sData.purchaseSheets === 1 ? terms.sheetUnit : terms.sheetUnitPlural}
            </div>
          </button>
        {/each}
      </div>
    </div>

    <!-- Companion Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {ui.materialsTitle}
        </h3>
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
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener sponsored"
                    class="inline-flex items-center gap-0.5 text-[var(--accent-blueprint)] hover:underline"
                  >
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

      <!-- Transparent Math Proof -->
      <div class="border-t border-[var(--border-structural)] pt-3">
        <button
          type="button"
          onclick={() => (showMathProof = !showMathProof)}
          class="flex w-full items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <span>{ui.mathProof}</span>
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
    headline={`${result.activeScenario.purchaseSheets} ${result.activeScenario.purchaseSheets === 1 ? terms.sheetUnit : terms.sheetUnitPlural}`}
    sublabel={`Est. ${currencySymbol}${estimatedTotalCost.toFixed(0)} · ${result.activeScenario.label}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/drywall-calculator"
  title={`${terms.drywall} Studio`}
  marketStandard={market}
  theme={regionStore.theme}
/>
