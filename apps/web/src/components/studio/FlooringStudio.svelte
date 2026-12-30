<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice } from "../../lib/pricing";
  import { onMount } from "svelte";
  import {
    AlertTriangle,
    Check,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    computeFlooring,
    createDefaultFlooringInput,
    decodeShareState,
    FLOORING_PATTERN_WASTE,
    US_FLOOR_ROOMS,
    SQFT_PER_M2,
    formatArea,
    formatMm,
    getFlooringPresetsForMarket,
    type FlooringDirection,
    type FlooringInput,
    type FlooringPattern,
    type FlooringRoomShape,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { trackFunnelEvent } from "../../lib/analytics";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import SurfacePlan from "./SurfacePlan.svelte";
  import FloorCutaway3D from "./FloorCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<FlooringInput>(createDefaultFlooringInput("us", "imperial_frac"));
  let roomLabel = $state("Living Room");
  let viewMode = $state<"2d" | "3d">("3d");
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let addedMessage = $state<string | null>(null);
  let shareCopied = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);
  const presets = $derived(getFlooringPresetsForMarket(market));

  const effectiveInput = $derived<FlooringInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeFlooring(effectiveInput));

  const angled = $derived(input.pattern === "diagonal" || input.pattern === "herringbone");

  function selectPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      presetId: p.id,
      plankWidthMm: p.plankWidthMm,
      plankLengthMm: p.plankLengthMm,
      boxCoverageM2: p.boxCoverageM2,
      includeUnderlayment: p.defaultUnderlaymentIncluded,
    };
  }

  async function handleAddToBom() {
    const cleanRoom = roomLabel.trim() || "Flooring";
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "flooring",
      result.materials.map((m) => ({
        room: cleanRoom,
        name: m.name,
        category: m.category,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        exactLabel: m.exactQtyLabel,
        unitPrice: customPrices[m.id] ?? 0,
        priceEntered: customPrices[m.id] != null,
      })),
    );
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = `Added ${result.materials.length} items (${cleanRoom})`;
      trackFunnelEvent("bom_added", { tool: "flooring", market });
    } else {
      addedMessage = "Storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2600);
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, roomLabel });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }
    const token = params.get("s");
    if (token) {
      const decoded = decodeShareState<{ v?: number; input?: Partial<FlooringInput>; roomLabel?: string }>(token);
      if (decoded?.input) {
        input = { ...createDefaultFlooringInput(regionStore.marketStandard, regionStore.unitSystem), ...decoded.input };
        if (decoded.roomLabel) roomLabel = decoded.roomLabel;
        lastMarketSynced = regionStore.marketStandard;
        return;
      }
    }
    lastMarketSynced = regionStore.marketStandard;
    input = createDefaultFlooringInput(regionStore.marketStandard, regionStore.unitSystem);
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultFlooringInput(currentMarket, regionStore.unitSystem);
    }
  });

  const PATTERN_OPTIONS: FlooringPattern[] = ["random", "third", "half", "diagonal", "herringbone"];
  const WASTE_OPTIONS: ScenarioId[] = ["tight", "recommended", "safe"];
  let customPrices = $state<Record<string, number>>({});
  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));
  let priceMarket = $state("");
  $effect(() => {
    if (priceMarket !== market) {
      priceMarket = market;
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  {#if !embed}<StudioLinks plan />{/if}
  <section id="plan" class="studio-canvas">
      <div class="surface-card overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] px-4 py-3">
          <div>
            <div class="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-brass)]">
              {viewMode === "3d" ? "3D Floor Layout" : "2D Plank Layout Preview"}
            </div>
            <div class="text-sm font-semibold text-[var(--text-primary)]">
              {formatMm(result.input.plankLengthMm, unitSystem)} × {formatMm(result.input.plankWidthMm, unitSystem)} · {FLOORING_PATTERN_WASTE[result.input.pattern].label}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono-num text-xs text-[var(--text-secondary)]">
              {formatArea(result.netAreaM2, unitSystem)} · {result.previewTruncated ? "Preview: " : ""}{result.wholePiecesCount} full / {result.cutPiecesCount} cut
            </span>
            <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onclick={() => (viewMode = "2d")}
                style="min-height:28px"
                class="rounded-full px-3 py-1 transition-colors {viewMode === '2d'
                  ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
              >
                2D Plan
              </button>
              <button
                type="button"
                onclick={() => (viewMode = "3d")}
                style="min-height:28px"
                class="rounded-full px-3 py-1 transition-colors {viewMode === '3d'
                  ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
              >
                3D Room
              </button>
            </div>
          </div>
        </div>

      <!-- Stagger Pattern & Direction -->
      <div class="space-y-2 px-4 pt-3 {viewMode === '3d' ? 'hidden sm:block' : ''}">
        <div>
          <label for="floor-pattern" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
            Stagger / Lay Pattern
          </label>
          <select
            id="floor-pattern"
            bind:value={input.pattern}
            class="field-input w-full px-3 py-2 text-sm"
          >
            {#each PATTERN_OPTIONS as pat}
              <option value={pat}>
                {FLOORING_PATTERN_WASTE[pat].label} (+{FLOORING_PATTERN_WASTE[pat].recommended}%)
              </option>
            {/each}
          </select>
        </div>

        {#if !angled}
        <div class="flex flex-wrap gap-1.5">
          {#each ([["lengthwise", "Run Lengthwise"], ["widthwise", "Run Widthwise"]] as Array<[FlooringDirection, string]>) as [dir, label]}
            <button
              type="button"
              aria-pressed={input.layDirection === dir} onclick={() => (input.layDirection = dir)}
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.layDirection === dir
                ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
            >
              {label}
            </button>
          {/each}
        </div>
        {/if}
      </div>
        {#if viewMode === "3d"}
          <div class="p-3">
            <FloorCutaway3D
              surfaceMode="wood"
              roomLengthMm={result.input.roomLengthMm}
              roomWidthMm={result.input.roomWidthMm}
              roomShape={result.input.roomShape}
              cutoutLengthMm={result.input.cutoutLengthMm}
              cutoutWidthMm={result.input.cutoutWidthMm}
              pieces={result.pieces}
              jointGapMm={1.8} perimeterGapMm={result.input.expansionGapMm}
              finishThicknessMm={result.preset.material === "lvp"
                ? 7.5
                : result.preset.material === "hardwood"
                  ? 19
                  : 12}
              includeUnderlayment={result.input.includeUnderlayment}
              truncated={result.previewTruncated} fallback={()=>viewMode="2d"}>
              {#snippet editor()}
              <select aria-label="3D plank material" value={input.presetId} onchange={e=>selectPreset(e.currentTarget.value)}>
                {#each presets as p}<option value={p.id}>{p.shortLabel}</option>{/each}
              </select>
              <select aria-label="3D plank layout" bind:value={input.pattern}>
                {#each PATTERN_OPTIONS as pat}<option value={pat}>{FLOORING_PATTERN_WASTE[pat].label}</option>{/each}
              </select>
              {#if !angled}<select aria-label="3D direction" bind:value={input.layDirection}><option value="lengthwise">Lengthwise</option><option value="widthwise">Widthwise</option></select>{/if}
              {/snippet}
            </FloorCutaway3D>
          </div>
        {:else}
          <div class="p-4">
            <SurfacePlan wood pieces={result.pieces} length={result.input.roomLengthMm} width={result.input.roomWidthMm}
              units={unitSystem} vertical={result.input.layDirection === "widthwise"} {angled} gap={result.input.expansionGapMm}
              notchLength={result.input.cutoutLengthMm} notchWidth={result.input.cutoutWidthMm} truncated={result.previewTruncated} />
          </div>
        {/if}
        {#if !angled}
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-structural)] px-4 py-2 text-xs">
            Last row {formatMm(result.lastRowWidthMm, unitSystem)} · Gap {formatMm(result.input.expansionGapMm, unitSystem)}
            <button type="button" class="rounded-lg border px-3 py-2 font-semibold" aria-pressed={!!input.balanceEdges}
              onclick={() => input.balanceEdges = !input.balanceEdges}>
              {input.balanceEdges ? "Start with full width" : "Balance edges"}
            </button>
          </div>
        {/if}
        {#if result.narrowRipWarning}
          <div class="flex items-start gap-2 border-t border-[var(--border-structural)] bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Final row width is narrow ({formatMm(result.lastRowWidthMm, unitSystem)}). Check the minimum strip width for your flooring.
            </span>
          </div>
        {/if}
      </div>

  </section>
  <section id="estimate" class="studio-output space-y-5">
      <!-- 3-Scenario Comparison -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {#each WASTE_OPTIONS as mode}
          {@const sc = result.scenarios[mode]}
          {@const active = result.input.wasteMode === mode}
          <button
            type="button"
            onclick={() => (input.wasteMode = mode)}
            class="surface-card p-3.5 text-left transition-colors {active
              ? 'border-[var(--accent-brass)] ring-1 ring-[var(--accent-brass)]'
              : 'hover:border-[var(--border-strong)]'}"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-[var(--text-primary)]">{sc.label}</span>
              <span class="font-mono-num text-[11px] text-[var(--accent-brass)]">+{sc.wastePercent}%</span>
            </div>
            <div class="font-mono-num mt-1 text-xl font-bold text-[var(--text-primary)]">
              {sc.purchaseQuantity} <span class="text-xs font-normal text-[var(--text-secondary)]">{sc.unitLabel}</span>
            </div>
            <p class="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">{sc.assumption}</p>
          </button>
        {/each}
      </div>

      <!-- Material Schedule & Math Proof -->
      <div class="surface-card p-5 space-y-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-base font-bold text-[var(--text-primary)]">Material Order Schedule</h2>
          <span class="font-mono-num text-sm font-bold text-[var(--accent-brass)]">
            {pricing.label}
          </span>
        </div>

        <div class="divide-y divide-[var(--border-structural)] text-sm">
          {#each result.materials as item (item.id)}
            <div class="flex items-center justify-between gap-3 py-2.5">
              <div class="min-w-0">
                <div class="font-medium text-[var(--text-primary)]">{item.name}</div>
                <div class="font-mono-num text-xs text-[var(--text-secondary)]">
                  {item.exactQtyLabel} · {item.packSizeLabel}
                </div>
              </div>
              <div class="shrink-0 text-right">
                <div class="font-mono-num font-bold text-[var(--text-primary)]">
                  {item.purchaseCount} {item.purchaseUnitLabel}
                </div>
                <div class="font-mono-num text-xs text-[var(--text-secondary)]">
                  <input type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Price"
                  aria-label={`Unit price for ${item.name}`} value={customPrices[item.id] ?? ""}
                  oninput={(e) => customPrices = editPrice(customPrices, item.id, e.currentTarget)}
                  class="field-input font-mono-num w-20 rounded-md px-2 py-1 text-right text-xs" />
                {lineAmount(currencySymbol, item.purchaseCount, customPrices[item.id])}
                </div>
              </div>
            </div>
          {/each}
        </div>

        <details class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3 text-xs">
          <summary class="cursor-pointer font-semibold text-[var(--text-primary)]">
            Math Proof &amp; Coverage Audit
          </summary>
          <ol class="mt-2.5 list-decimal space-y-1.5 pl-4 font-mono-num text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {#each result.proofSteps as step}
              <li>{step}</li>
            {/each}
          </ol>
        </details>
      </div>
  </section>

  <!-- Right Column: Controls -->
  <aside id="controls" class="studio-controls space-y-5">
      <div class="flex items-baseline justify-between gap-2 border-b border-[var(--border-structural)] pb-4">
        <div>
          <div class="font-mono-num text-xs uppercase tracking-wider text-[var(--text-secondary)]">
            Order Quantity ({result.activeScenario.label})
          </div>
          <div class="font-mono-num text-3xl font-bold text-[var(--text-primary)]">
            {result.boxesToOrder} {result.activeScenario.unitLabel}
          </div>
          <div class="font-mono-num text-xs text-[var(--text-secondary)]">
            Covers {formatArea(result.totalCoverageM2, unitSystem)} · {pricing.label}
          </div>
        </div>
      </div>

      {#if market === "us"}
        <section aria-label="Flooring by room size" class="space-y-2 text-xs">
          <h3 class="text-sm font-bold">Flooring by room size</h3>
          <p>Choose a rectangle to replace the current room and remove any cutout.</p>
          <div class="flex flex-wrap gap-2">
            {#each US_FLOOR_ROOMS as room}
              <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 font-semibold hover:border-[var(--accent-blueprint)] aria-pressed:bg-[var(--accent-blueprint)] aria-pressed:text-[var(--accent-blueprint-fg)]"
                aria-pressed={input.roomShape === "rect" && input.roomLengthMm === room.roomLengthMm && input.roomWidthMm === room.roomWidthMm}
                onclick={() => input = { ...input, roomShape: "rect", roomWidthMm: room.roomWidthMm, roomLengthMm: room.roomLengthMm }}>
                {room.label}
              </button>
            {/each}
          </div>
          <div class="flex flex-wrap gap-2">
            {#each presets.filter(p => p.material === "laminate" || p.material === "lvp") as product}
              <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 font-semibold hover:border-[var(--accent-blueprint)] aria-pressed:bg-[var(--accent-blueprint)] aria-pressed:text-[var(--accent-blueprint-fg)]"
                aria-pressed={input.presetId === product.id} onclick={() => selectPreset(product.id)}>{product.shortLabel}</button>
            {/each}
          </div>
          <div aria-live="polite" class="space-y-1">
            <p>{formatArea(result.netAreaM2, unitSystem)} + {result.activeScenario.wastePercent}% waste = {formatArea(result.activeScenario.exactQuantity, unitSystem)}</p>
            <strong>Buy {result.boxesToOrder} boxes at {formatArea(result.input.boxCoverageM2, unitSystem)} per box</strong>
          </div>
        </section>
      {/if}

      <!-- Room Label for Multi-Room Project Grouping -->
      <div>
        <label for="floor-room-label" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
          Room / Zone Name (for Multi-Room BOM)
        </label>
        <input
          id="floor-room-label"
          type="text"
          bind:value={roomLabel}
          placeholder="e.g. Living Room, Master Bedroom"
          class="field-input w-full px-3 py-2 text-sm"
        />
      </div>

      <!-- Flooring Product Preset -->
      <div>
        <label for="floor-preset" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
          Flooring Type &amp; Carton Size ({market.toUpperCase()})
        </label>
        <select
          id="floor-preset"
          value={input.presetId}
          onchange={(e) => selectPreset((e.currentTarget as HTMLSelectElement).value)}
          class="field-input w-full px-3 py-2 text-sm"
        >
          {#each presets as p (p.id)}
            <option value={p.id}>{p.label}</option>
          {/each}
        </select>
      </div>

      <!-- Room Shape & Dimensions -->
      <div class="space-y-3">
        <div class="flex flex-wrap gap-1.5">
          {#each ([["rect", "Rectangle"], ["l_shape", "L-Shape Room"]] as Array<[FlooringRoomShape, string]>) as [shape, label]}
            <button
              type="button"
              onclick={() => (input.roomShape = shape)}
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.roomShape === shape
                ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
            >
              {label}
            </button>
          {/each}
        </div>

        <div class="grid grid-cols-2 gap-3">
          <SmartDimensionInput
            label="Room Length"
            bind:valueMm={input.roomLengthMm}
            {unitSystem}
          />
          <SmartDimensionInput
            label="Room Width"
            bind:valueMm={input.roomWidthMm}
            {unitSystem}
          />
        </div>

        {#if input.roomShape === "l_shape"}
          <div class="grid grid-cols-2 gap-3">
            <SmartDimensionInput
              label="Cutout Length"
              bind:valueMm={input.cutoutLengthMm}
              {unitSystem}
            />
            <SmartDimensionInput
              label="Cutout Width"
              bind:valueMm={input.cutoutWidthMm}
              {unitSystem}
            />
          </div>
        {/if}
      </div>

      <div class="grid grid-cols-2 gap-3">
        <SmartDimensionInput label="Plank length" bind:valueMm={input.plankLengthMm} {unitSystem}
          style="inches-only" metricUnit="mm" defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} minMm={300} maxMm={3000} />
        <SmartDimensionInput label="Plank width" bind:valueMm={input.plankWidthMm} {unitSystem}
          style="inches-only" metricUnit="mm" defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} minMm={50} maxMm={400} />
      </div>
      <SmartDimensionInput label="Perimeter gap" bind:valueMm={input.expansionGapMm} {unitSystem}
        style="inches-only" metricUnit="mm" defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} minMm={0} maxMm={20} />
      <p class="text-xs text-[var(--text-secondary)]">If you change plank sizes, check the coverage printed on your carton.</p>

      <!-- Carton Coverage & Accessories -->
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="floor-box-cov" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
            Box Coverage ({unitSystem === "metric" ? "m²" : "sq ft"})
          </label>
          <input
            id="floor-box-cov"
            type="number"
            min={unitSystem === "metric" ? 0.5 : 0.5 * SQFT_PER_M2}
            max={unitSystem === "metric" ? 10 : 10 * SQFT_PER_M2}
            step="any"
            value={unitSystem === "metric"
              ? Number(input.boxCoverageM2.toFixed(2))
              : Number((input.boxCoverageM2 * SQFT_PER_M2).toFixed(1))}
            onchange={(e) => {
              const rawVal = Number((e.currentTarget as HTMLInputElement).value);
              if (e.currentTarget.value && e.currentTarget.validity.valid) {
                input.boxCoverageM2 = unitSystem === "metric" ? rawVal : rawVal / SQFT_PER_M2;
              } else {
                e.currentTarget.value = String(Number((input.boxCoverageM2 * (unitSystem === "metric" ? 1 : SQFT_PER_M2)).toFixed(3)));
              }
            }}
            class="field-input font-mono-num w-full px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label for="floor-doorways" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
            Doorway Transitions
          </label>
          <input
            id="floor-doorways"
            type="number"
            min="0"
            max="12"
            bind:value={input.doorwayCount}
            class="field-input font-mono-num w-full px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div class="space-y-2 text-xs">
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeUnderlayment} class="h-4 w-4 rounded" />
          <span>Include separate underlayment rolls (skip if LVP has attached pad)</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeQuarterRound} class="h-4 w-4 rounded" />
          <span>Include perimeter quarter-round / scotia beading trim</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeVaporBarrier} class="h-4 w-4 rounded" />
          <span>Include 6-mil poly vapor barrier (required over concrete slabs)</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeSelfLeveler} class="h-4 w-4 rounded" />
          <span>Include self-leveling floor compound + primer (~6 mm fill)</span>
        </label>
        <div class="flex items-center justify-between gap-2 pt-1">
          <label for="floor-nosings" class="font-medium text-[var(--text-secondary)]">
            Flush Stair Nosings (Steps)
          </label>
          <input
            id="floor-nosings"
            type="number"
            min="0"
            max="40"
            value={input.stairNosingCount ?? 0}
            oninput={(e) => {
              if (e.currentTarget.value !== "") {
                input.stairNosingCount = Math.max(0, Math.min(40, Math.round(e.currentTarget.valueAsNumber || 0)));
              }
            }}
            class="field-input font-mono-num !min-h-[34px] w-20 px-2 py-1 text-center text-xs"
          />
        </div>
      </div>

      <!-- Primary Actions -->
      <div class="flex flex-wrap gap-2 pt-2">
        <button
          type="button"
          onclick={handleAddToBom}
          class="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent-blueprint)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-blueprint-fg)] shadow-sm transition hover:bg-[var(--accent-blueprint-hover)]"
        >
          {#if addedMessage}
            <Check class="h-4 w-4" />
            {addedMessage}
          {:else}
            <FolderPlus class="h-4 w-4" />
            Add to Project BOM
          {/if}
        </button>

        <button
          type="button"
          onclick={copyShareUrl}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
        >
          {#if shareCopied}
            <Check class="h-3.5 w-3.5 text-emerald-600" />
            Copied
          {:else}
            <Share2 class="h-3.5 w-3.5" />
            Share
          {/if}
        </button>
      </div>
  </aside>

  <StickyEstimateBar
    headline={`${result.boxesToOrder} ${result.activeScenario.unitLabel}`}
    sublabel={`${formatArea(result.netAreaM2, unitSystem)} · ${pricing.label}`}
    onAdd={handleAddToBom}
    {addedMessage}
    {embed}
  />
</div>
