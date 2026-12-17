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
    Share2,
  } from "@lucide/svelte";
  import {
    computeTile,
    createDefaultTileInput,
    decodeShareState,
    encodeShareState,
    formatArea,
    formatMm,
    getUiStrings,
    SCENARIO_LIST,
    TILE_ROOM_PRESETS,
    TILE_STANDARDS,
    type MarketStandard,
    type ScenarioId,
    type TileCalculatorInput,
    type TilePattern,
    type TileStartMode,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadTilePdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import FloorCutaway3D, { type FloorCutawayPiece } from "./FloorCutaway3D.svelte";

  let { embed = false, initialMarket = undefined }: { embed?: boolean; initialMarket?: MarketStandard } = $props();
  const ui = $derived(getUiStrings(regionStore.uiLang));

  let input = $state<TileCalculatorInput>(createDefaultTileInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let viewMode = $state<"2d" | "iso">("2d");
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const std = $derived(TILE_STANDARDS[market]);
  const roomPresets = $derived(TILE_ROOM_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<TileCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeTile(effectiveInput));

  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  function selectTilePreset(id: string) {
    const t = std.tiles.find((item) => item.id === id);
    if (!t) return;
    input = {
      ...input,
      tilePresetId: t.id,
      tileLengthMm: t.tileLengthMm,
      tileWidthMm: t.tileWidthMm,
      tileThicknessMm: t.tileThicknessMm,
      groutWidthMm: t.defaultGroutMm,
      boxCoverageM2: t.boxCoverageM2,
    };
  }

  function applyRoomPreset(id: string) {
    const r = roomPresets.find((item) => item.id === id);
    if (!r) return;
    input = {
      ...input,
      roomLengthMm: r.roomLengthMm,
      roomWidthMm: r.roomWidthMm,
    };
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
    await downloadTilePdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "tile",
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
      const decoded = decodeShareState<{ v: 1; input: TileCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultTileInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  const tile3dPieces = $derived.by<FloorCutawayPiece[]>(() => {
    if (result.diagonalPreview) {
      const sideMm = result.diagonalPreview.halfDiagMm * Math.SQRT2;
      return result.diagonalPreview.cells.map((d) => ({
        cxMm: d.cx,
        cyMm: d.cy,
        lengthMm: sideMm,
        widthMm: sideMm,
        rotationRad: Math.PI / 4,
        whole: d.whole,
      }));
    }
    return result.previewCells.map((c) => ({
      cxMm: c.xMm + c.widthMm / 2,
      cyMm: c.yMm + c.heightMm / 2,
      lengthMm: c.widthMm,
      widthMm: c.heightMm,
      rotationRad: 0,
      whole: c.whole,
    }));
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultTileInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Interactive 2D / 2.5D Tile Preview -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Tile Cut &amp; Pattern Blueprint</h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          {result.wholeTiles} whole · {result.cutTiles} cut ·
          Edge cuts L/R: {formatMm(result.cutEdges.leftMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} / {formatMm(result.cutEdges.rightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
        </p>
      </div>

      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          onclick={() => (viewMode = "2d")}
          class="rounded-full px-3 py-1 transition-colors {viewMode === '2d'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)]'}"
        >
          2D Plan
        </button>
        <button
          type="button"
          onclick={() => (viewMode = "iso")}
          class="rounded-full px-3 py-1 transition-colors {viewMode === 'iso'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)]'}"
        >
          3D Cutaway
        </button>
      </div>
    </div>

    {#if viewMode === "iso"}
      <FloorCutaway3D
        surfaceMode="tile"
        roomLengthMm={input.roomLengthMm}
        roomWidthMm={input.roomWidthMm}
        pieces={tile3dPieces}
        jointGapMm={input.groutWidthMm}
        finishThicknessMm={result.tilePreset.tileThicknessMm}
        includeUnderlayment={true}
      />
    {:else}
    <div class="overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-4">
      <div>
        {#if result.diagonalPreview}
          <svg
            viewBox={`0 0 ${input.roomLengthMm} ${input.roomWidthMm}`}
            class="max-h-72 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)]"
            role="img"
            aria-label="45-degree diagonal tile layout"
          >
            <defs>
              <clipPath id="room-clip">
                <rect x="0" y="0" width={input.roomLengthMm} height={input.roomWidthMm} />
              </clipPath>
            </defs>
            <g clip-path="url(#room-clip)">
              {#each result.diagonalPreview.cells as d (d.id)}
                {@const hd = result.diagonalPreview.halfDiagMm}
                <polygon
                  points={`${d.cx},${d.cy - hd} ${d.cx + hd},${d.cy} ${d.cx},${d.cy + hd} ${d.cx - hd},${d.cy}`}
                  stroke-width={Math.max(4, input.groutWidthMm * 1.4)}
                  class={d.whole
                    ? "fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
                    : "fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"}
                />
              {/each}
            </g>
          </svg>
        {:else}
          <svg
            viewBox={`0 0 ${input.roomLengthMm} ${input.roomWidthMm}`}
            class="max-h-72 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)]"
            role="img"
            aria-label="2D tile grid layout"
          >
            {#each result.previewCells as cell (cell.id)}
              <rect
                x={cell.xMm}
                y={cell.yMm}
                width={cell.widthMm}
                height={cell.heightMm}
                stroke-width={Math.max(4, input.roomLengthMm * 0.002)}
                class={cell.whole
                  ? "fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
                  : "fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"}
              >
                <title>
                  {cell.whole ? "Whole Tile" : "Cut Tile"}: {formatMm(cell.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(cell.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
                </title>
              </rect>
            {/each}
          </svg>
        {/if}
      </div>

      <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <div class="flex items-center gap-3">
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)]"></span>
            Whole tile
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)]"></span>
            Cut border
          </span>
        </div>
        {#if result.previewTruncated}
          <span>Preview capped for performance; counts reflect full room.</span>
        {/if}
      </div>
    </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Tile calculator inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Room &amp; Tile Pattern</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Preview balanced vs. edge start cuts, eliminate narrow border slivers, and compute grout &amp; thinset.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Room Presets</span>
      <div class="flex flex-wrap gap-1.5">
        {#each roomPresets as r (r.id)}
          <button
            type="button"
            onclick={() => applyRoomPreset(r.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {r.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Room / Wall Length"
        bind:valueMm={input.roomLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={300}
        maxMm={30000}
      />
      <SmartDimensionInput
        label="Room / Wall Width"
        bind:valueMm={input.roomWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={300}
        maxMm={30000}
      />
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
        Tile / Plank Preset
        <select
          value={input.tilePresetId}
          onchange={(e) => selectTilePreset((e.currentTarget as HTMLSelectElement).value)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          {#each std.tiles as t (t.id)}
            <option value={t.id}>{t.label}</option>
          {/each}
        </select>
      </label>

      <SmartDimensionInput
        label="Tile Length"
        bind:valueMm={input.tileLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={50}
        maxMm={2400}
      />
      <SmartDimensionInput
        label="Tile Width"
        bind:valueMm={input.tileWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={50}
        maxMm={2400}
      />
      <SmartDimensionInput
        label="Grout Joint Width"
        bind:valueMm={input.groutWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={0}
        maxMm={20}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Box Coverage (m²)
        <input
          type="number"
          step="0.05"
          min={0.1}
          max={20}
          bind:value={input.boxCoverageM2}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <!-- Pattern Selector -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Laying Pattern</span>
      <div class="grid grid-cols-2 gap-1.5">
        {#each [
          { id: "straight", label: "Straight Grid" },
          { id: "offset-half", label: "1/2 Brick Offset" },
          { id: "offset-third", label: "1/3 Plank Stagger" },
          { id: "diagonal", label: "45° Diagonal" },
        ] as opt (opt.id)}
          <button
            type="button"
            onclick={() => (input.pattern = opt.id as TilePattern)}
            class="rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors {input.pattern === opt.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)] font-semibold'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            {opt.label}
          </button>
        {/each}
      </div>
    </div>

    {#if input.pattern !== "diagonal"}
      <div class="space-y-1.5">
        <span class="block text-xs font-medium text-[var(--text-secondary)]">Start Alignment</span>
        <div class="grid grid-cols-2 gap-1.5">
          {#each [
            { id: "center", label: "Balanced Center" },
            { id: "edge", label: "Corner / Edge Start" },
          ] as opt (opt.id)}
            <button
              type="button"
              onclick={() => (input.startMode = opt.id as TileStartMode)}
              class="rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors {input.startMode === opt.id
                ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)] font-semibold'
                : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
            >
              {opt.label}
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Setting Materials, Membrane &amp; Trim</span>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-medium text-[var(--text-primary)]">
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeSupplies} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Thinset, Grout &amp; Spacers
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeWaterproofing} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Waterproofing / Ditra Membrane
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeLevelingClips} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Lippage Leveling Clips
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeSiliconeCaulk} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Perimeter 100% Silicone Caulk
        </label>
      </div>
      <div class="pt-1">
        <SmartDimensionInput
          label="Exposed Aluminum Edge Trim (Schluter)"
          valueMm={input.edgeTrimLengthMm ?? 0}
          onchange={(v) => (input.edgeTrimLengthMm = v)}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={0}
          maxMm={50000}
        />
      </div>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Tile layout results">
    {#if result.warnings.length > 0}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] p-3 text-xs text-[var(--text-primary)]">
        <div class="flex items-start gap-2">
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brass)]" />
          <div class="space-y-0.5">
            {#each result.warnings as w}
              <p>{w}</p>
            {/each}
          </div>
        </div>
        {#if input.startMode === "edge" && input.pattern !== "diagonal"}
          <button
            type="button"
            onclick={() => (input.startMode = "center")}
            class="rounded-full bg-[var(--accent-blueprint)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-blueprint-fg)]"
          >
            Center Layout
          </button>
        {/if}
      </div>
    {/if}


    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-structural)] pb-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Purchase Total ({result.activeScenario.label})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.activeScenario.purchaseBoxes} boxes
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            {result.activeScenario.purchaseTiles} tiles ({formatArea(result.activeScenario.purchasedAreaM2, unitSystem)}) ·
            Area: {formatArea(result.roomAreaM2, unitSystem)} · Est. {currencySymbol}{estimatedTotalCost.toFixed(0)}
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
              Embed
            </button>
          {/if}
        </div>
      </div>

      <div class="studio-options" role="group" aria-label="Tile waste scenario">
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
            <div class="text-[11px] font-medium text-[var(--text-secondary)]">
              +{sData.effectiveWastePercent}% ({sc.id})
            </div>
            <div class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              {sData.purchaseBoxes} boxes
            </div>
          </button>
        {/each}
      </div>
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Tile, Thinset &amp; Grout Shopping List</h3>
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
    headline={`${result.activeScenario.purchaseBoxes} ${result.activeScenario.purchaseBoxes === 1 ? "box" : "boxes"}`}
    sublabel={`Est. ${currencySymbol}${estimatedTotalCost.toFixed(0)} · ${result.wholeTiles + result.cutTiles} tiles`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/tile-calculator"
  title="Tile & Flooring Layout Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
