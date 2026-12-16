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
    computeLighting,
    createDefaultLightingInput,
    decodeShareState,
    encodeShareState,
    formatMm,
    ROOM_LUX_TARGETS,
    type LightingCalculatorInput,
    type LightingPattern,
    type LightingRoomType,
    type MarketStandard,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadLightingPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import LightingRoom3D from "./LightingRoom3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<LightingCalculatorInput>(createDefaultLightingInput("us"));
  let diagramTab = $state<"2d-rcp" | "3d-cones">("2d-rcp");
  let customPrices = $state<Record<string, number>>({});
  let showBeamCones = $state(true);
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<LightingCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeLighting(effectiveInput));

  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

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
    await downloadLightingPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "lighting",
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
      const decoded = decodeShareState<{ v: 1; input: LightingCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultLightingInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultLightingInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Reflected Ceiling Plan SVG or 3D Light Cones -->
  <div id="plan" class="studio-canvas space-y-2.5 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <h3 class="text-sm font-semibold text-[var(--text-primary)]">
        {diagramTab === "3d-cones" ? "3D Recessed Downlights & Beam Overlap" : "2D Reflected Ceiling Plan (RCP)"}
      </h3>
      <div class="flex flex-wrap items-center gap-2.5">
        <label class="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
          <input type="checkbox" bind:checked={showBeamCones} class="h-3.5 w-3.5 accent-[var(--accent-blueprint)]" />
          Light Cones
        </label>
        <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 font-medium">
          <button
            type="button"
            onclick={() => (diagramTab = "2d-rcp")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-rcp'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            2D Ceiling Grid
          </button>
          <button
            type="button"
            onclick={() => (diagramTab = "3d-cones")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '3d-cones'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            3D Light Cones
          </button>
        </div>
      </div>
    </div>

    {#if diagramTab === "3d-cones"}
      <LightingRoom3D
        roomLengthMm={result.input.roomLengthMm}
        roomWidthMm={result.input.roomWidthMm}
        ceilingHeightMm={result.input.ceilingHeightMm}
        beamAngleDeg={result.input.beamAngleDeg}
        points={result.points}
        {showBeamCones}
      />
    {:else}
      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-4">
      <svg viewBox={`0 0 ${result.input.roomLengthMm} ${result.input.roomWidthMm}`} class="max-h-72 w-full rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)]" role="img" aria-label="Ceiling downlight coordinates">
        {#each result.points as pt (pt.id)}
          {#if showBeamCones}
            <circle
              cx={pt.xMm}
              cy={pt.yMm}
              r={result.beamConeDiameterMm / 2}
              fill="var(--accent-brass)"
              fill-opacity="0.18"
              stroke="var(--accent-brass)"
              stroke-opacity="0.35"
              stroke-width="10"
            />
          {/if}
          <circle cx={pt.xMm} cy={pt.yMm} r={Math.max(45, Math.min(result.input.roomLengthMm, result.input.roomWidthMm) * 0.022)} class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-blueprint)]" stroke-width="18">
            <title>
              #{pt.row}-{pt.column}: X={formatMm(pt.xMm, unitSystem)} from left, Y={formatMm(pt.yMm, unitSystem)} from top
            </title>
          </circle>
        {/each}
      </svg>

      <div class="mt-3 max-h-36 overflow-y-auto border-t border-[var(--border-structural)] pt-2">
        <div class="font-mono-num grid grid-cols-2 gap-1.5 text-[11px] text-[var(--text-secondary)] sm:grid-cols-3">
          {#each result.points as pt, i (pt.id)}
            <div class="rounded bg-[var(--bg-subtle)] px-2 py-1">
              <strong class="text-[var(--text-primary)]">L{i + 1}:</strong>
              {formatMm(pt.xMm, unitSystem)} , {formatMm(pt.yMm, unitSystem)}
            </div>
          {/each}
        </div>
      </div>
      </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Lighting layout inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Room &amp; Fixture Specs</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Auto-sizes fixture grid by target lux/foot-candles and maps exact ceiling cutout coordinates.
      </p>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
        Room Function (Target Illuminance)
        <select bind:value={input.roomType} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          {#each Object.entries(ROOM_LUX_TARGETS) as [id, meta] (id)}
            <option value={id as LightingRoomType}>{meta.label}</option>
          {/each}
        </select>
      </label>

      <SmartDimensionInput label="Room Length" bind:valueMm={input.roomLengthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1200} maxMm={25000} />
      <SmartDimensionInput label="Room Width" bind:valueMm={input.roomWidthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1200} maxMm={25000} />
      <SmartDimensionInput label="Ceiling Height" bind:valueMm={input.ceilingHeightMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={2000} maxMm={6000} />

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Lumens per Downlight
        <select bind:value={input.fixtureLumens} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value={650}>650 lm (4" Wafer / Warm)</option>
          <option value={800}>800 lm (Standard 6" LED)</option>
          <option value={1000}>1,000 lm (High Output)</option>
          <option value={1200}>1,200 lm (High Ceiling)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Beam Spread Angle
        <select bind:value={input.beamAngleDeg} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value={60}>60° Focused</option>
          <option value={90}>90° Narrow Flood</option>
          <option value={100}>100° Standard Flood</option>
          <option value={110}>110° Wide Wafer</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Pattern
        <select bind:value={input.pattern} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value="grid">Symmetric Grid</option>
          <option value="staggered">Staggered Rows</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Columns (Auto: {result.columns})
        <input
          type="number"
          min={1}
          max={16}
          value={input.columnsOverride ?? result.columns}
          oninput={(e) => {
            const v = Number((e.currentTarget as HTMLInputElement).value);
            input.columnsOverride = Number.isFinite(v) && v >= 1 ? v : null;
          }}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>

      <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)] sm:col-span-2">
        <input
          type="checkbox"
          checked={input.includeWiringRomex ?? true}
          onchange={(e) => (input.includeWiringRomex = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Include 14/2 Romex / 1.5 mm² Cable Coil
      </label>
      <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)] sm:col-span-2">
        <input
          type="checkbox"
          checked={input.includeDimmerSwitch ?? true}
          onchange={(e) => (input.includeDimmerSwitch = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Include LED Wall Dimmer Switch
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Rows (Auto: {result.rows})
        <input
          type="number"
          min={1}
          max={16}
          value={input.rowsOverride ?? result.rows}
          oninput={(e) => {
            const v = Number((e.currentTarget as HTMLInputElement).value);
            input.rowsOverride = Number.isFinite(v) && v >= 1 ? v : null;
          }}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    {#if input.columnsOverride !== null || input.rowsOverride !== null}
      <button
        type="button"
        onclick={() => {
          input.columnsOverride = null;
          input.rowsOverride = null;
        }}
        class="text-xs font-semibold text-[var(--accent-blueprint)] hover:underline"
      >
        Reset to Auto Photometric Grid
      </button>
    {/if}
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Reflected ceiling lighting plan">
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
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Recommended Layout ({result.columns} × {result.rows} Grid)
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.actualCount} fixtures · {result.achievedLux} lx ({result.achievedFootCandles} fc)
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Wall offset: {formatMm(result.wallOffsetXmm, unitSystem)} × {formatMm(result.wallOffsetYmm, unitSystem)} ·
            Spacing: {formatMm(result.spacingXmm, unitSystem)} × {formatMm(result.spacingYmm, unitSystem)}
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
          <button type="button" onclick={handleExportPdf} class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]">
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
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Fixtures, Wire &amp; Dimmer List</h3>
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
    headline={`${result.actualCount} fixtures`}
    sublabel={`${result.achievedLux} lx · Est. ${currencySymbol}${estimatedTotalCost.toFixed(0)}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/lighting-layout-calculator"
  title="Recessed Lighting Layout Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
