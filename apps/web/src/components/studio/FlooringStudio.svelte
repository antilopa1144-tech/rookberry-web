<script lang="ts">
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
    encodeShareState,
    FLOORING_PATTERN_WASTE,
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
  import FloorCutaway3D from "./FloorCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<FlooringInput>(createDefaultFlooringInput("us", "imperial_frac"));
  let roomLabel = $state("Living Room");
  let viewMode = $state<"2d" | "3d">("2d");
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

  // Scaled 2D plank floor plan SVG geometry
  const floorSvg = $derived.by(() => {
    const L = Math.max(1200, result.input.roomLengthMm);
    const W = Math.max(1200, result.input.roomWidthMm);
    const scale = Math.min(420 / L, 165 / W);
    const drawW = L * scale;
    const drawH = W * scale;
    const ox = (540 - drawW) / 2;
    const oy = (210 - drawH) / 2;

    const isL =
      result.input.roomShape === "l_shape" &&
      result.input.cutoutLengthMm > 0 &&
      result.input.cutoutWidthMm > 0;
    const cW = isL ? result.input.cutoutLengthMm * scale : 0;
    const cH = isL ? result.input.cutoutWidthMm * scale : 0;

    const clipPoints = isL
      ? `${ox},${oy} ${ox + drawW},${oy} ${ox + drawW},${oy + drawH - cH} ${ox + drawW - cW},${oy + drawH - cH} ${ox + drawW - cW},${oy + drawH} ${ox},${oy + drawH}`
      : `${ox},${oy} ${ox + drawW},${oy} ${ox + drawW},${oy + drawH} ${ox},${oy + drawH}`;

    // Build stylized plank joints inside room bounding box
    const pw = Math.max(6, result.input.plankWidthMm * scale);
    const pl = Math.max(26, result.input.plankLengthMm * scale);
    const lengthwise = result.input.layDirection === "lengthwise";
    const rowLines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const jointLines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    if (result.input.pattern === "diagonal" || result.input.pattern === "herringbone") {
      const step = Math.max(12, pw * 1.4);
      for (let d = -drawH; d <= drawW + drawH; d += step) {
        rowLines.push({ x1: ox + d, y1: oy, x2: ox + d - drawH, y2: oy + drawH });
        if (result.input.pattern === "herringbone") {
          jointLines.push({ x1: ox + d, y1: oy, x2: ox + d + drawH, y2: oy + drawH });
        }
      }
    } else if (lengthwise) {
      let rowIndex = 0;
      for (let y = oy + pw; y < oy + drawH; y += pw) {
        rowLines.push({ x1: ox, y1: y, x2: ox + drawW, y2: y });
        const stagger =
          result.input.pattern === "half"
            ? (rowIndex % 2) * (pl * 0.5)
            : result.input.pattern === "third"
              ? (rowIndex % 3) * (pl / 3)
              : ((rowIndex * 37) % 100) / 100 * pl;
        for (let x = ox + stagger; x < ox + drawW; x += pl) {
          if (x > ox + 2) {
            jointLines.push({ x1: x, y1: y - pw, x2: x, y2: y });
          }
        }
        rowIndex += 1;
      }
    } else {
      let colIndex = 0;
      for (let x = ox + pw; x < ox + drawW; x += pw) {
        rowLines.push({ x1: x, y1: oy, x2: x, y2: oy + drawH });
        const stagger =
          result.input.pattern === "half"
            ? (colIndex % 2) * (pl * 0.5)
            : result.input.pattern === "third"
              ? (colIndex % 3) * (pl / 3)
              : ((colIndex * 37) % 100) / 100 * pl;
        for (let y = oy + stagger; y < oy + drawH; y += pl) {
          if (y > oy + 2) {
            jointLines.push({ x1: x - pw, y1: y, x2: x, y2: y });
          }
        }
        colIndex += 1;
      }
    }

    return { ox, oy, drawW, drawH, isL, cW, cH, clipPoints, rowLines, jointLines };
  });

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
    const token = encodeShareState({ v: 1, input: effectiveInput, roomLabel });
    const url = new URL(window.location.href);
    url.searchParams.set("s", token);
    await navigator.clipboard.writeText(url.toString());
    window.history.replaceState({}, "", url.toString());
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

<div class="studio-workbench">
  {#if !embed}
    <StudioLinks />
  {/if}

  <!-- Left Column: Live Floor Plank Diagram & Scenarios -->
  <section id="estimate" class="studio-output space-y-5">
      <div class="studio-canvas surface-card overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] px-4 py-3">
          <div>
            <div class="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-brass)]">
              {viewMode === "3d" ? "3D Architectural Floor Cutaway" : "2D Plank Layout Preview"}
            </div>
            <div class="text-sm font-semibold text-[var(--text-primary)]">
              {result.preset.shortLabel} · {FLOORING_PATTERN_WASTE[result.input.pattern].label}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono-num text-xs text-[var(--text-secondary)]">
              {formatArea(result.netAreaM2, unitSystem)} · {result.wholePiecesCount} full / {result.cutPiecesCount} cut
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
                3D Cutaway
              </button>
            </div>
          </div>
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
              jointGapMm={1.8}
              finishThicknessMm={result.preset.material === "lvp"
                ? 7.5
                : result.preset.material === "hardwood"
                  ? 19
                  : 12}
              includeUnderlayment={result.input.includeUnderlayment}
            />
          </div>
        {:else}
          <div class="bg-[var(--bg-subtle)]/40 p-4">
          <svg
            viewBox="0 0 540 220"
            class="h-auto w-full"
            role="img"
            aria-label="Flooring plank layout preview"
          >
            <defs>
              <clipPath id="flooring-room-clip">
                <polygon points={floorSvg.clipPoints} />
              </clipPath>
            </defs>

            <!-- Room Fill -->
            <polygon
              points={floorSvg.clipPoints}
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              stroke-width="2"
            />

            <!-- Plank courses & staggered end joints -->
            <g clip-path="url(#flooring-room-clip)">
              {#each floorSvg.rowLines as line}
                <line
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke="var(--accent-brass)"
                  stroke-opacity="0.38"
                  stroke-width="0.9"
                />
              {/each}
              {#each floorSvg.jointLines as j}
                <line
                  x1={j.x1}
                  y1={j.y1}
                  x2={j.x2}
                  y2={j.y2}
                  stroke="var(--accent-brass)"
                  stroke-opacity="0.55"
                  stroke-width="1"
                />
              {/each}
            </g>

            <!-- Dimension callouts -->
            <text
              x={floorSvg.ox + floorSvg.drawW / 2}
              y={floorSvg.oy - 8}
              text-anchor="middle"
              class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
            >
              {formatMm(result.input.roomLengthMm, unitSystem)}
            </text>
            <text
              x={floorSvg.ox - 10}
              y={floorSvg.oy + floorSvg.drawH / 2}
              text-anchor="end"
              dominant-baseline="middle"
              class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
            >
              {formatMm(result.input.roomWidthMm, unitSystem)}
            </text>

            <!-- Lay direction indicator -->
            <text
              x={floorSvg.ox + floorSvg.drawW / 2}
              y={floorSvg.oy + floorSvg.drawH + 16}
              text-anchor="middle"
              class="fill-[var(--text-secondary)] font-mono-num text-[10px]"
            >
              {result.input.layDirection === "lengthwise" ? "← Planks run lengthwise →" : "↑ Planks run widthwise ↓"} · {result.input.expansionGapMm} mm perimeter gap
            </text>
          </svg>
        </div>
        {/if}

        {#if result.narrowRipWarning}
          <div class="flex items-start gap-2 border-t border-[var(--border-structural)] bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Final row width is narrow ({formatMm(result.lastRowWidthMm, unitSystem)}). Rip the first starter row down so both opposite walls stay wider than 2" (50 mm).
            </span>
          </div>
        {/if}
      </div>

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

      <!-- Stagger Pattern & Direction -->
      <div class="space-y-3">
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

        <div class="flex flex-wrap gap-1.5">
          {#each ([["lengthwise", "Run Lengthwise"], ["widthwise", "Run Widthwise"]] as Array<[FlooringDirection, string]>) as [dir, label]}
            <button
              type="button"
              onclick={() => (input.layDirection = dir)}
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.layDirection === dir
                ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
            >
              {label}
            </button>
          {/each}
        </div>
      </div>

      <!-- Carton Coverage & Accessories -->
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="floor-box-cov" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
            Box Coverage ({unitSystem === "metric" ? "m²" : "sq ft"})
          </label>
          <input
            id="floor-box-cov"
            type="number"
            min="0.5"
            step="0.1"
            value={unitSystem === "metric"
              ? Number(input.boxCoverageM2.toFixed(2))
              : Number((input.boxCoverageM2 * 10.7639).toFixed(1))}
            onchange={(e) => {
              const rawVal = Number((e.currentTarget as HTMLInputElement).value);
              if (Number.isFinite(rawVal) && rawVal > 0) {
                input.boxCoverageM2 = unitSystem === "metric" ? rawVal : rawVal / 10.7639;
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
