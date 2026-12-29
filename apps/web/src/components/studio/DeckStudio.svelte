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
    computeDeck,
    createDefaultStairInput,
    createDefaultDeckInput,
    DECK_STANDARDS,
    DECK_STARTERS,
    decodeShareState,
    formatArea,
    formatLinear,
    formatMm,
    MM_PER_INCH,
    getUiStrings,
    SCENARIO_LIST,
    type DeckCalculatorInput,
    type DeckOrientation,
    type DeckStagger,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadDeckPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import StairComparison from "./StairComparison.svelte";
  let stairs = $state(createDefaultStairInput("us"));
  import DeckCutaway3D from "./DeckCutaway3D.svelte";

  let { embed = false, initialMarket = undefined }: { embed?: boolean; initialMarket?: MarketStandard } = $props();
  const ui = $derived(getUiStrings(regionStore.uiLang));

  let input = $state<DeckCalculatorInput>(createDefaultDeckInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let diagramTab = $state<"deck-plan" | "3d-cutaway" | "cut-plan">("deck-plan");
  let showJoistsOverlay = $state(true);
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const std = $derived(DECK_STANDARDS[market]);
  const starters = $derived(DECK_STARTERS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const activeBoardPreset = $derived(
    std.boards.find((b) => b.id === input.boardPresetId) ?? std.boards[0]!,
  );

  const effectiveInput = $derived<DeckCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeDeck(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  function selectBoardPreset(id: string) {
    const b = std.boards.find((item) => item.id === id);
    if (!b) return;
    input = {
      ...input,
      boardPresetId: b.id,
      boardLengthMm: b.defaultLengthMm,
      boardWidthMm: b.boardWidthMm,
      gapMm: b.defaultGapMm,
      joistSpacingMm: b.recommendedJoistSpacingMm,
    };
  }

  function applyStarter(id: string) {
    const s = starters.find((item) => item.id === id);
    if (!s) return;
    input = {
      ...input,
      deckLengthMm: s.deckLengthMm,
      deckWidthMm: s.deckWidthMm,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadDeckPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "deck",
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
      const decoded = decodeShareState<{ v: 1; input: DeckCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultDeckInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultDeckInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Interactive 2D Deck Blueprint -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway"
            ? "3D Structural Deck Cutaway"
            : diagramTab === "cut-plan"
              ? "1D Board Cut Optimization"
              : "2D Decking & Framing Blueprint"}
        </h3>
        <p class="text-xs text-[var(--text-secondary)]">
          {result.joistCount} joists · {result.framingSummary.beamRows} doubled girder{result.framingSummary.beamRows === 1 ? "" : "s"} · {result.framingSummary.pierCount} concrete piers
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        {#if diagramTab === "deck-plan"}
          <label class="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <input type="checkbox" bind:checked={showJoistsOverlay} class="h-3.5 w-3.5 accent-[var(--accent-blueprint)]" />
            Show Joists
          </label>
        {/if}
        <div class="inline-flex flex-wrap rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
          <button
            type="button"
            onclick={() => (diagramTab = "deck-plan")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === 'deck-plan'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            Deck Plan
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
            Board Cuts ({result.stock.length})
          </button>
        </div>
      </div>
    </div>

    <div class="space-y-2 rounded-xl bg-[var(--bg-subtle)] p-3 text-sm">
      <strong>{formatMm(result.input.deckLengthMm, unitSystem)} × {formatMm(result.input.deckWidthMm, unitSystem)} · {result.rows} rows · Buy {result.activeScenario.purchaseBoards} boards</strong>
      <p class="text-xs">{formatMm(result.input.boardLengthMm, unitSystem)} stock · {result.baseBoards} for cuts + {result.activeScenario.reserveBoards} spare · Final row {formatMm(result.lastRowWidthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}</p>
      <div class="flex flex-wrap items-center gap-2 text-xs">
        Gap {formatMm(result.input.gapMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
        {#each (market === "us" ? [1/8, 3/16, 1/4].map(v => v * MM_PER_INCH) : [3, 5, 6]) as gap}
          <button type="button" class="rounded-lg border px-3 py-2 aria-pressed:bg-[var(--accent-brass-soft)]"
            aria-pressed={Math.abs(result.input.gapMm - gap) < 0.001} onclick={() => input.gapMm = gap}>
            {formatMm(gap, unitSystem, { style: "inches-only", metricUnit: "mm" })}
          </button>
        {/each}
      </div>
      <p class="text-xs text-[var(--text-secondary)]">Compare gaps here. Use the spacing specified for your decking.</p>
    </div>

    {#if diagramTab === "3d-cutaway"}
      <DeckCutaway3D
        runLengthMm={result.runLengthMm}
        crossWidthMm={result.crossWidthMm}
        gapMm={result.input.gapMm}
        placements={result.placements}
        joistPositionsMm={result.joistPositionsMm}
        framingSummary={result.framingSummary}
        materialKind={result.boardPreset.materialKind}
        includeFraming={result.input.includeFraming}
        includeJoistTape={result.input.includeJoistTape ?? true}
        includeFascia={result.input.includeFascia ?? true}
        includeRailing={result.input.includeRailing ?? false}
      />
    {:else if diagramTab === "deck-plan"}
      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-3">
        <svg
          viewBox={`0 0 ${result.runLengthMm} ${result.crossWidthMm}`}
          class="max-h-72 w-full"
          role="img"
          aria-label="2D deck board layout and joist plan"
        >
          {#if showJoistsOverlay}
            {#each result.joistPositionsMm as jx (jx)}
              <line
                x1={jx}
                y1={0}
                x2={jx}
                y2={result.crossWidthMm}
                stroke="#dc2626"
                stroke-opacity="0.4"
                stroke-width={Math.max(12, result.runLengthMm * 0.006)}
                stroke-dasharray="40 30"
              />
            {/each}
          {/if}

          {#each result.placements.slice(0, 700) as piece (piece.id)}
            <rect
              x={piece.xMm}
              y={piece.yMm}
              width={piece.lengthMm}
              height={piece.widthMm}
              stroke-width={Math.max(4, result.runLengthMm * 0.002)}
              class={piece.cut
                ? "fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"
                : "fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"}
            >
              <title>
                Row {piece.row}: {formatMm(piece.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} (from Board #{piece.sourceBoard})
              </title>
            </rect>
          {/each}
        </svg>

        <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1">
              <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)]"></span>
              Full board
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)]"></span>
              Cut board
            </span>
            {#if showJoistsOverlay}
              <span class="inline-flex items-center gap-1">
                <span class="inline-block h-0.5 w-3 bg-[#dc2626]"></span>
                Joists ({result.joistCount})
              </span>
            {/if}
          </div>
          <span class="font-mono-num">
            Total offcuts: {formatLinear(result.offcutLinearM, unitSystem)}
          </span>
        </div>
      </div>
    {:else}
      <div class="max-h-72 space-y-2 overflow-y-auto pr-1">
        {#each result.stock as board (board.index)}
          <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
            <div class="mb-1 flex justify-between text-xs font-mono-num">
              <strong class="text-[var(--text-primary)]">Board #{board.index}</strong>
              <span class="text-[var(--text-secondary)]">
                Offcut: {formatMm(board.offcutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
              </span>
            </div>
            <svg viewBox="0 0 1000 32" class="h-8 w-full">
              <rect x="0" y="2" width="1000" height="28" rx="3" class="fill-[#fee2e2]/60 stroke-[#b91c1c]" stroke-width="1" />
              {#each board.pieces as p, idx (p.pieceId + idx)}
                {@const xPct = (p.xMm / input.boardLengthMm) * 1000}
                {@const wPct = Math.max(4, (p.lengthMm / input.boardLengthMm) * 1000)}
                <rect
                  x={xPct}
                  y="3"
                  width={wPct}
                  height="26"
                  rx="2"
                  class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
                  stroke-width="1.2"
                />
              {/each}
            </svg>
          </div>
        {/each}
      </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Deck builder inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Deck Footprint &amp; Framing</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Reuses cut offcuts automatically across rows and calculates joists, hangers, and fasteners.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Quick Deck Sizes</span>
      <div class="flex flex-wrap gap-1.5">
        {#each starters as s (s.id)}
          <button
            type="button"
            onclick={() => applyStarter(s.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {s.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Deck Length"
        bind:valueMm={input.deckLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={500}
        maxMm={30000}
      />
      <SmartDimensionInput
        label="Deck Width"
        bind:valueMm={input.deckWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={500}
        maxMm={30000}
      />
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
        Decking Material
        <select
          value={input.boardPresetId}
          onchange={(e) => selectBoardPreset((e.currentTarget as HTMLSelectElement).value)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          {#each std.boards as b (b.id)}
            <option value={b.id}>{b.label}</option>
          {/each}
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Stock Board Length
        <select bind:value={input.boardLengthMm} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          {#each activeBoardPreset.lengthOptionsMm as lenMm (lenMm)}
            <option value={lenMm}>{formatMm(lenMm, unitSystem, { metricUnit: "m" })}</option>
          {/each}
        </select>
      </label>

      <SmartDimensionInput
        label="Board Gap"
        bind:valueMm={input.gapMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={0}
        maxMm={25}
      />

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Board Direction
        <select bind:value={input.orientation} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value="along-length">Along Deck Length</option>
          <option value="along-width">Along Deck Width</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Butt Joint Stagger
        <select bind:value={input.stagger} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value="half">Half-Board Stagger</option>
          <option value="aligned">Aligned Seams</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Joist Spacing
        <select bind:value={input.joistSpacingMm} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          {#each std.joistSpacings as sp (sp.valueMm)}
            <option value={sp.valueMm}>{sp.label}</option>
          {/each}
        </select>
      </label>

      <SmartDimensionInput
        label="Deck Height (Above Grade)"
        valueMm={input.deckElevationMm ?? 600}
        onchange={(v) => (input.deckElevationMm = v)}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={200}
        maxMm={3600}
      />

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
        Structural Attachment
        <select
          value={input.attachedToHouse === false ? "freestanding" : "attached"}
          onchange={(e) => (input.attachedToHouse = (e.currentTarget as HTMLSelectElement).value === "attached")}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="attached">Attached to House (Ledger + Z-Flashing)</option>
          <option value="freestanding">Freestanding (Extra Beam &amp; Piers)</option>
        </select>
      </label>
    </div>

    <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Substructure, Protection &amp; Guardrail</span>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-medium text-[var(--text-primary)]">
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeFraming} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Joists, Beams, Posts &amp; Piers
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeFasteners} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          {activeBoardPreset.materialKind === "composite" ? "Hidden Composite Clips" : "Exterior Deck Screws"}
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeJoistTape} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Butyl Joist Flashing Tape
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeFascia} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Perimeter Rim Fascia
        </label>
        <label class="inline-flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" bind:checked={input.includeRailing} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Guardrail Package (Posts, Rails &amp; Balusters)
        </label>
      </div>

      {#if input.includeRailing}
        <label class="mt-2 flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Railed Perimeter Sides
          <select
            value={input.railingSides ?? 3}
            onchange={(e) => (input.railingSides = Number((e.currentTarget as HTMLSelectElement).value) as 1 | 2 | 3 | 4)}
            class="field-input px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <option value={1}>1 Side (Front Edge Only)</option>
            <option value={2}>2 Sides (Front + 1 Side)</option>
            <option value={3}>3 Sides (Attached Standard)</option>
            <option value={4}>4 Sides (Full Freestanding Perimeter)</option>
          </select>
        </label>
      {/if}
    </div>
    {#if market === "us" && !embed}
      <StairComparison bind:input={stairs} {unitSystem} fromDeck />
    {/if}
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Deck layout results">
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
            Decking Boards ({result.activeScenario.label})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.activeScenario.purchaseBoards} boards
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            {formatArea(result.deckAreaM2, unitSystem)} · {result.rows} rows · {result.wastePercent}% cut waste · {pricing.label}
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

      <div class="studio-options" role="group" aria-label="Deck waste scenario">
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
              {sData.purchaseBoards} boards
            </div>
          </button>
        {/each}
      </div>
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">{ui.materialsTitle}</h3>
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
    headline={`${result.activeScenario.purchaseBoards} ${result.activeScenario.purchaseBoards === 1 ? "board" : "boards"}`}
    sublabel={`${pricing.label} · ${formatArea(result.deckAreaM2, unitSystem)}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/deck-calculator"
  title="Deck Board & Framing Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
