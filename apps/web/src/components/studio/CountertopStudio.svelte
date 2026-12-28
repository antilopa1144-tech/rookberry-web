<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice } from "../../lib/pricing";
  import { onMount } from "svelte";
  import {
    Check,
    FileDown,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    computeCountertop,
    createDefaultCountertopInput,
    decodeShareState,
    formatArea,
    formatLinear,
    formatMm, MM_PER_INCH, MM_PER_FOOT, SQFT_PER_M2,
    getCountertopPresetsForMarket,
    type CountertopEdgeProfile,
    type CountertopInput,
    type CountertopLayout,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadCountertopPdf } from "../../lib/pdf-export";
  import { trackFunnelEvent } from "../../lib/analytics";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import CountertopCutaway3D from "./CountertopCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<CountertopInput>(createDefaultCountertopInput("us", "imperial_frac"));
  let diagramTab = $state<"2d-plan" | "3d-cutaway">("2d-plan");
  let roomLabel = $state("Kitchen");
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let addedMessage = $state<string | null>(null);
  let shareCopied = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);
  const presets = $derived(getCountertopPresetsForMarket(market));

  const effectiveInput = $derived<CountertopInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeCountertop(effectiveInput));

  // Scaled 2D Countertop & Island Plan SVG
  const planSvg = $derived.by(() => {
    const main = Math.max(900, result.input.mainRunMm);
    const depth = Math.max(400, result.input.depthMm);
    const leftW = result.input.layout !== "straight" ? Math.max(depth + 300, result.input.leftWingMm) : depth;
    const rightW = result.input.layout === "u_shape" ? Math.max(depth + 300, result.input.rightWingMm) : depth;
    const islandL = result.input.includeIsland ? result.input.islandLengthMm : 0;
    const islandW = result.input.includeIsland ? result.input.islandWidthMm : 0;

    const maxWing = Math.max(leftW, rightW);
    const totalH = result.input.includeIsland
      ? Math.max(maxWing, depth + 950 + islandW)
      : maxWing;
    const totalW = Math.max(main, islandL + depth * 1.2);
    const scale = Math.min(430 / totalW, 170 / totalH);

    const drawMain = main * scale;
    const drawDepth = depth * scale;
    const drawLeft = leftW * scale;
    const drawRight = rightW * scale;
    const ox = (540 - drawMain) / 2;
    const oy = 24;

    const drawIslandL = islandL * scale;
    const drawIslandW = islandW * scale;
    const islandX =
      result.input.layout === "l_shape"
        ? ox + drawDepth + Math.max(24, (drawMain - drawDepth - drawIslandL) / 2)
        : ox + (drawMain - drawIslandL) / 2;
    const islandY = oy + drawDepth + Math.max(28, 700 * scale);

    // Sink centered on main run
    const sinkW = Math.min(drawMain * 0.28, 760 * scale);
    const sinkH = Math.min(drawDepth * 0.65, 450 * scale);
    const sinkX = ox + drawMain * 0.5 - sinkW / 2;
    const sinkY = oy + (drawDepth - sinkH) / 2;

    return {
      ox,
      oy,
      drawMain,
      drawDepth,
      drawLeft,
      drawRight,
      drawIslandL,
      drawIslandW,
      islandX,
      islandY,
      sinkX,
      sinkY,
      sinkW,
      sinkH,
    };
  });

  function loadKitchen(corner: boolean) {
    input = { ...input, layout: corner ? "l_shape" : "straight", mainRunMm: 10 * MM_PER_FOOT,
      leftWingMm: 8 * MM_PER_FOOT, depthMm: 24 * MM_PER_INCH, includeIsland: false,
      includeBacksplash: true, backsplashHeightMm: 18 * MM_PER_INCH, backsplashBoxCoverageM2: 10 / SQFT_PER_M2 };
  }

  function selectPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = { ...input, presetId: p.id };
  }

  async function handleAddToBom() {
    const cleanRoom = roomLabel.trim() || "Kitchen";
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "countertop",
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
      trackFunnelEvent("bom_added", { tool: "countertop", market });
    } else {
      addedMessage = "Storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2600);
  }

  async function handleExportPdf() {
    await downloadCountertopPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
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
      const decoded = decodeShareState<{ v?: number; input?: Partial<CountertopInput>; roomLabel?: string }>(token);
      if (decoded?.input) {
        input = { ...createDefaultCountertopInput(regionStore.marketStandard, regionStore.unitSystem), ...decoded.input };
        if (decoded.roomLabel) roomLabel = decoded.roomLabel;
        lastMarketSynced = regionStore.marketStandard;
        return;
      }
    }
    lastMarketSynced = regionStore.marketStandard;
    input = createDefaultCountertopInput(regionStore.marketStandard, regionStore.unitSystem);
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultCountertopInput(currentMarket, regionStore.unitSystem);
    }
  });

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
  {#if !embed}
    <StudioLinks plan />
  {/if}

  <!-- Top Stage: 2D Countertop Plan or 3D Kitchen Cutaway -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    {#if market === "us"}
      <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Kitchen area comparison">
        <h3 class="font-semibold">Countertop &amp; subway tile</h3>
        <p class="text-xs">Try a 24″ deep counter with an 18″ backsplash and no island.</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadKitchen(false)}>Straight · 10 ft</button>
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadKitchen(true)}>L shape · 10 + 8 ft</button>
        </div>
        <p aria-live="polite"><strong>{formatArea(result.countertopAreaM2, unitSystem)} countertop</strong> excluding island. Inside corners count once.</p>
        {#if result.input.includeBacksplash}
          <p class="text-xs">{formatLinear(result.backsplashWallRunM, unitSystem)} of wall · {formatArea(result.backsplashAreaM2, unitSystem)} backsplash</p>
          <p aria-live="polite"><strong>3×6″ tile · {result.subwayTiles.net} before cuts · {result.subwayTiles.order} with 12% extra</strong></p>
          <p class="text-xs">Nominal coverage is 8 tiles per sq ft without added grout. Check the box label.</p>
          <div class="flex flex-wrap gap-2">
            {#each [5,10,12] as area}
              <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={Math.abs(input.backsplashBoxCoverageM2 * SQFT_PER_M2 - area) < 0.001}
                onclick={() => input.backsplashBoxCoverageM2 = area / SQFT_PER_M2}>{area} sq ft/box</button>
            {/each}
          </div>
          <strong class="block">Buy {result.backsplashBoxes} {result.backsplashBoxes === 1 ? "box" : "boxes"}</strong>
        {/if}
      </section>
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-brass)]">
          {diagramTab === "3d-cutaway" ? "3D Kitchen Slab, Substrate & Tile Cutaway" : "2D Countertop & Backsplash Plan"}
        </div>
        <div class="text-sm font-semibold text-[var(--text-primary)]">
          {formatArea(result.totalSurfaceAreaM2, unitSystem)} surface · {formatLinear(result.polishedEdgeM, unitSystem)} polished edge
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono-num text-xs text-[var(--text-secondary)]">
          {result.slabsToOrder} {result.activeScenario.unitLabel}
          {#if result.input.includeBacksplash}
            · {result.backsplashBoxes} tile boxes
          {/if}
        </span>
        <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
          <button
            type="button"
            onclick={() => (diagramTab = "2d-plan")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-plan'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            2D Plan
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
      <CountertopCutaway3D
        layout={result.input.layout}
        material={result.preset.material}
        mainRunMm={result.input.mainRunMm}
        leftWingMm={result.input.leftWingMm}
        rightWingMm={result.input.rightWingMm}
        depthMm={result.input.depthMm}
        includeIsland={result.input.includeIsland}
        islandLengthMm={result.input.islandLengthMm}
        islandWidthMm={result.input.islandWidthMm}
        sinkCutouts={result.input.sinkCutouts}
        cooktopCutouts={result.input.cooktopCutouts}
        includeBacksplash={result.input.includeBacksplash}
        backsplashHeightMm={result.input.backsplashHeightMm}
        edgeProfile={result.input.edgeProfile ?? "eased"}
        includeSubstrate={result.input.includeSubstrate ?? false}
      />
    {:else}
      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-4">
        <svg
          viewBox="0 0 540 220"
          class="h-auto w-full"
          role="img"
          aria-label="Kitchen countertop and island plan preview"
        >
          <!-- Main Run -->
          <rect
            x={planSvg.ox}
            y={planSvg.oy}
            width={planSvg.drawMain}
            height={planSvg.drawDepth}
            fill="var(--bg-surface)"
            stroke="var(--text-primary)"
            stroke-width="1.8"
          />
          <!-- Backsplash highlight along top wall -->
          {#if result.input.includeBacksplash}
            <line
              x1={planSvg.ox}
              y1={planSvg.oy}
              x2={planSvg.ox + planSvg.drawMain}
              y2={planSvg.oy}
              stroke="var(--accent-brass)"
              stroke-width="3.5"
            />
          {/if}

          <!-- Left Wing (L or U) -->
          {#if result.input.layout === "l_shape" || result.input.layout === "u_shape"}
            <rect
              x={planSvg.ox}
              y={planSvg.oy + planSvg.drawDepth}
              width={planSvg.drawDepth}
              height={Math.max(4, planSvg.drawLeft - planSvg.drawDepth)}
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              stroke-width="1.8"
            />
            {#if result.input.includeBacksplash}
              <line
                x1={planSvg.ox}
                y1={planSvg.oy}
                x2={planSvg.ox}
                y2={planSvg.oy + planSvg.drawLeft}
                stroke="var(--accent-brass)"
                stroke-width="3.5"
              />
            {/if}
          {/if}

          <!-- Right Wing (U) -->
          {#if result.input.layout === "u_shape"}
            <rect
              x={planSvg.ox + planSvg.drawMain - planSvg.drawDepth}
              y={planSvg.oy + planSvg.drawDepth}
              width={planSvg.drawDepth}
              height={Math.max(4, planSvg.drawRight - planSvg.drawDepth)}
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              stroke-width="1.8"
            />
            {#if result.input.includeBacksplash}
              <line
                x1={planSvg.ox + planSvg.drawMain}
                y1={planSvg.oy}
                x2={planSvg.ox + planSvg.drawMain}
                y2={planSvg.oy + planSvg.drawRight}
                stroke="var(--accent-brass)"
                stroke-width="3.5"
              />
            {/if}
          {/if}

          <!-- Sink Cutout Preview -->
          {#if result.input.sinkCutouts > 0}
            <rect
              x={planSvg.sinkX}
              y={planSvg.sinkY}
              width={planSvg.sinkW}
              height={planSvg.sinkH}
              rx="3"
              fill="var(--bg-subtle)"
              stroke="var(--accent-brass)"
              stroke-dasharray="3 2"
              stroke-width="1.2"
            />
            <text
              x={planSvg.sinkX + planSvg.sinkW / 2}
              y={planSvg.sinkY + planSvg.sinkH / 2 + 3}
              text-anchor="middle"
              class="fill-[var(--text-secondary)] font-mono-num text-[8px]"
            >
              SINK
            </text>
          {/if}

          <!-- Island -->
          {#if result.input.includeIsland}
            <rect
              x={planSvg.islandX}
              y={planSvg.islandY}
              width={planSvg.drawIslandL}
              height={planSvg.drawIslandW}
              fill="var(--accent-brass)"
              fill-opacity="0.1"
              stroke="var(--text-primary)"
              stroke-width="1.8"
            />
            <text
              x={planSvg.islandX + planSvg.drawIslandL / 2}
              y={planSvg.islandY + planSvg.drawIslandW / 2 + 3}
              text-anchor="middle"
              class="fill-[var(--text-primary)] font-mono-num text-[9px] font-semibold"
            >
              ISLAND ({formatMm(result.input.islandLengthMm, unitSystem)} × {formatMm(result.input.islandWidthMm, unitSystem)})
            </text>
          {/if}

          <!-- Main Dimension Label -->
          <text
            x={planSvg.ox + planSvg.drawMain / 2}
            y={planSvg.oy - 8}
            text-anchor="middle"
            class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
          >
            Main Run: {formatMm(result.input.mainRunMm, unitSystem)} (Depth {formatMm(result.input.depthMm, unitSystem)})
          </text>
          {#if result.input.includeBacksplash}
            <text
              x={270}
              y={212}
              text-anchor="middle"
              class="fill-[var(--accent-brass)] font-mono-num text-[9.5px]"
            >
              Highlighted walls = {formatLinear(result.backsplashWallRunM, unitSystem)} backsplash run × {formatMm(result.input.backsplashHeightMm, unitSystem)} high
            </text>
          {/if}
        </svg>
      </div>
    {/if}
  </div>

  <!-- Left Bottom Column: Scenarios & Material Schedule -->
  <section id="estimate" class="studio-output space-y-5">
    {#if !result.slabsToOrder}
      <p role="alert">The main run must be wider than the combined wing depths. Adjust the layout before ordering.</p>
    {:else if result.input.depthMm > result.preset.slabWidthMm || (result.input.includeIsland && result.input.islandWidthMm > result.preset.slabWidthMm)}
      <p>Width exceeds stock. The estimate assumes joined strips. Confirm the seams and cut plan with your fabricator.</p>
    {/if}

      <!-- 3-Scenario Cards -->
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
              {sc.slabsNeeded} <span class="text-xs font-normal text-[var(--text-secondary)]">{sc.unitLabel}</span>
            </div>
            <p class="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">{sc.assumption}</p>
          </button>
        {/each}
      </div>

      <!-- Material Order Schedule & Math Proof -->
      <div class="surface-card space-y-4 p-5">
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
            Math Proof &amp; Fabrication Audit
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
      <div class="border-b border-[var(--border-structural)] pb-4">
        <div class="font-mono-num text-xs uppercase tracking-wider text-[var(--text-secondary)]">
          Countertop Material ({result.activeScenario.label})
        </div>
        <div class="font-mono-num text-3xl font-bold text-[var(--text-primary)]">
          {result.slabsToOrder} {result.activeScenario.unitLabel}
        </div>
        <div class="font-mono-num text-xs text-[var(--text-secondary)]">
          {formatArea(result.totalSurfaceAreaM2, unitSystem)} · {formatLinear(result.polishedEdgeM, unitSystem)} edge · {pricing.label}
        </div>
      </div>

      <div>
        <label for="ct-room-label" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
          Room / Zone Name (for Multi-Room BOM)
        </label>
        <input
          id="ct-room-label"
          type="text"
          bind:value={roomLabel}
          placeholder="e.g. Kitchen, Butler Pantry, Master Vanity"
          class="field-input w-full px-3 py-2 text-sm"
        />
      </div>

      <!-- Material / Slab Preset -->
      <div>
        <label for="ct-preset" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
          Slab / Worktop Format ({market.toUpperCase()})
        </label>
        <select
          id="ct-preset"
          value={input.presetId}
          onchange={(e) => selectPreset((e.currentTarget as HTMLSelectElement).value)}
          class="field-input w-full px-3 py-2 text-sm"
        >
          {#each presets as p (p.id)}
            <option value={p.id}>{p.label}</option>
          {/each}
        </select>
      </div>

      <!-- Layout Selector -->
      <div class="flex flex-wrap gap-1.5">
        {#each ([
          ["straight", "Straight"],
          ["l_shape", "L-Shape"],
          ["u_shape", "U-Shape"],
        ] as Array<[CountertopLayout, string]>) as [lay, label]}
          <button
            type="button"
            onclick={() => (input.layout = lay)}
            class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.layout === lay
              ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
              : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
          >
            {label}
          </button>
        {/each}
      </div>

      <!-- Countertop Dimensions -->
      <div class="grid grid-cols-2 gap-3">
        <SmartDimensionInput
          label="Main Wall Run"
          bind:valueMm={input.mainRunMm}
          {unitSystem}
        />
        <SmartDimensionInput
          label="Counter Depth"
          bind:valueMm={input.depthMm}
          {unitSystem}
        />
        {#if input.layout === "l_shape" || input.layout === "u_shape"}
          <SmartDimensionInput
            label="Left Wing (Outer)"
            bind:valueMm={input.leftWingMm}
            {unitSystem}
          />
        {/if}
        {#if input.layout === "u_shape"}
          <SmartDimensionInput
            label="Right Wing (Outer)"
            bind:valueMm={input.rightWingMm}
            {unitSystem}
          />
        {/if}
      </div>

      <!-- Island Toggle & Dimensions -->
      <div class="space-y-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3">
        <label class="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeIsland} class="h-4 w-4 rounded" />
          <span>Include Kitchen Island</span>
        </label>
        {#if input.includeIsland}
          <div class="grid grid-cols-2 gap-3 pt-1">
            <SmartDimensionInput
              label="Island Length"
              bind:valueMm={input.islandLengthMm}
              {unitSystem}
            />
            <SmartDimensionInput
              label="Island Width"
              bind:valueMm={input.islandWidthMm}
              {unitSystem}
            />
          </div>
        {/if}
      </div>

      <!-- Backsplash Toggle & Height -->
      <div class="space-y-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3">
        <label class="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeBacksplash} class="h-4 w-4 rounded" />
          <span>Include Backsplash Tile Takeoff</span>
        </label>
        {#if input.includeBacksplash}
          <div class="grid grid-cols-2 gap-3 pt-1">
            <SmartDimensionInput
              label="Backsplash Height"
              bind:valueMm={input.backsplashHeightMm}
              {unitSystem}
            />
            <div>
              <label for="ct-sinks" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                Sink Cutouts
              </label>
              <input
                id="ct-sinks"
                type="number"
                min="0"
                max="3"
                bind:value={input.sinkCutouts}
                class="field-input font-mono-num w-full px-3 py-2 text-sm"
              />
            </div>
          </div>
        {/if}
      </div>

      <!-- Fabrication, Edge Profile & Substrate -->
      <div class="space-y-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Edge Profile &amp; Installation Supplies
        </div>
        <div class="flex flex-wrap gap-1.5">
          {#each ([
            ["eased", "Eased / Flat"],
            ["bullnose", "Bullnose"],
            ["mitered_waterfall", "Mitered Waterfall"],
          ] as Array<[CountertopEdgeProfile, string]>) as [prof, label]}
            <button
              type="button"
              onclick={() => (input.edgeProfile = prof)}
              class="rounded-lg border px-2.5 py-1 text-xs font-medium {(input.edgeProfile ?? 'eased') === prof
                ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
            >
              {label}
            </button>
          {/each}
        </div>
        <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={input.includeFabricationFees ?? !result.preset.isLinearWorktop}
            onchange={(e) => (input.includeFabricationFees = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 accent-[var(--accent-blueprint)]"
          />
          Include CNC Edge Polish &amp; Cutout Fabrication
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={input.includeSubstrate ?? false}
            onchange={(e) => (input.includeSubstrate = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 accent-[var(--accent-blueprint)]"
          />
          Include 3/4" (18 mm) Plywood Sub-Top
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={input.includeSealer ?? (result.preset.material === "granite" || result.preset.material === "butcher_block")}
            onchange={(e) => (input.includeSealer = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 accent-[var(--accent-blueprint)]"
          />
          Include Penetrating Stone Sealer / Oil
        </label>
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
          onclick={handleExportPdf}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
        >
          <FileDown class="h-3.5 w-3.5" />
          PDF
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
    headline={`${result.slabsToOrder} ${result.activeScenario.unitLabel}`}
    sublabel={`${formatArea(result.totalSurfaceAreaM2, unitSystem)} · ${pricing.label}`}
    onAdd={handleAddToBom}
    {addedMessage}
    {embed}
  />
</div>
