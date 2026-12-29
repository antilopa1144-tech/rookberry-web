<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice, validPrices } from "../../lib/pricing";
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    AlertTriangle,
    Check,
    CheckCircle2,
    ChevronDown,
    Code2,
    ExternalLink,
    FileDown,
    FolderPlus,
    Share2,
    XCircle,
  } from "@lucide/svelte";
  import {
    computeStairs,
    createDefaultStairInput,
    decodeShareState,
    formatMm,
    SCENARIO_LIST,
    STAIR_PRESETS,
    STAIR_STANDARDS,
    type MarketStandard,
    type ScenarioId,
    type StairCalculatorInput,
    type StairMountType,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadStairsPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import StairComparison from "./StairComparison.svelte";
  import StairStringer3D from "./StairStringer3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<StairCalculatorInput>(createDefaultStairInput("us"));
  let diagramTab = $state<"2d-stringer" | "3d-staircase">("2d-stringer");
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const std = $derived(STAIR_STANDARDS[market]);
  const presets = $derived(STAIR_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<StairCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeStairs(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      totalRiseMm: p.totalRiseMm,
      stairWidthMm: p.stairWidthMm,
      treadRunMm: p.treadRunMm,
      mountType: p.mountType,
      stepCountOverride: null,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadStairsPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "stairs",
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
      regionStore.initFromEnvironment(regionParam);
    }
    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<{ v: 1; input: StairCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultStairInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultStairInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });

  // Build SVG notched stringer polygon
  const stringerSvg = $derived.by(() => {
    const totalW = Math.max(400, result.totalRunMm);
    const totalH = Math.max(300, result.input.totalRiseMm);
    const r = result.actualRiserMm;
    const t = result.input.treadRunMm;
    const pts: string[] = [];

    // Start at bottom-left floor toe (0, totalH)
    pts.push(`0,${totalH}`);
    for (let i = 0; i < result.treadCount; i += 1) {
      const x = i * t;
      const yBottom = totalH - i * r;
      const yTop = totalH - (i + 1) * r;
      pts.push(`${x},${yBottom}`);
      pts.push(`${x},${yTop}`);
      pts.push(`${x + t},${yTop}`);
    }
    // Upper ledger plumb cut & bottom diagonal edge
    const topY = totalH - result.treadCount * r;
    const backDrop = Math.min(totalH - topY, result.input.stringerStockWidthMm * 1.15);
    pts.push(`${totalW},${topY + backDrop}`);
    const toeRun = Math.min(totalW, result.input.stringerStockWidthMm * 1.1);
    pts.push(`${toeRun},${totalH}`);

    return { totalW, totalH, poly: pts.join(" ") };
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Canvas-First 2D Notched Stringer or 3D Interactive Staircase -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-staircase" ? "3D Notched Stringer & Stair Assembly" : "2D Notched Stringer Layout"}
        </h3>
        <span class="font-mono-num text-[var(--text-secondary)]">
          {#if result.stringerLengthMm > result.recommendedStockLengthMm}Stringer exceeds available stock{:else}Min Stringer Stock: {formatMm(result.recommendedStockLengthMm, unitSystem, { metricUnit: "m" })}{/if} · {result.riserCount} risers / {result.treadCount} treads
        </span>
      </div>

      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          onclick={() => (diagramTab = "2d-stringer")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-stringer'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Stringer
        </button>
        <button
          type="button"
          onclick={() => (diagramTab = "3d-staircase")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '3d-staircase'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          3D Staircase
        </button>
      </div>
    </div>

    {#if diagramTab === "3d-staircase"}
      <StairStringer3D
        totalRiseMm={result.input.totalRiseMm}
        totalRunMm={result.totalRunMm}
        stairWidthMm={result.input.stairWidthMm}
        riserCount={result.riserCount}
        treadCount={result.treadCount}
        actualRiserMm={result.actualRiserMm}
        treadRunMm={result.input.treadRunMm}
        treadThicknessMm={result.input.treadThicknessMm}
        stringerStockWidthMm={result.input.stringerStockWidthMm}
        stringerCount={result.stringerCount}
        mountType={result.input.mountType}
        closedRisers={result.input.closedRisers}
        includeHandrail={result.input.includeHandrail ?? true}
        handrailSides={result.input.handrailSides ?? 2}
        includeLandingPad={result.input.includeLandingPad ?? true}
      />
    {:else}
    <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-4">
      <svg
        viewBox={`-120 -90 ${stringerSvg.totalW + 260} ${stringerSvg.totalH + 220}`}
        class="max-h-72 w-full"
        role="img"
        aria-label="Notched stair stringer blueprint with rise, run, and upper landing callouts"
      >
        <!-- Upper Landing / Deck Ledger Block -->
        <rect
          x={stringerSvg.totalW}
          y={input.mountType === "flush" ? 0 : result.actualRiserMm}
          width={Math.max(120, stringerSvg.totalW * 0.1)}
          height={Math.max(90, result.actualRiserMm * 0.9)}
          class="fill-[var(--control)] stroke-[var(--border-strong)]"
          stroke-width={Math.max(4, stringerSvg.totalW * 0.003)}
        />
        <text
          x={stringerSvg.totalW + Math.max(60, stringerSvg.totalW * 0.05)}
          y={(input.mountType === "flush" ? 0 : result.actualRiserMm) - Math.max(24, stringerSvg.totalH * 0.03)}
          text-anchor="middle"
          font-size={Math.max(46, stringerSvg.totalW * 0.032)}
          class="fill-[var(--text-secondary)] font-semibold"
        >
          {input.mountType === "flush" ? "Top Landing (Flush)" : "Top Landing (-1 Step)"}
        </text>

        <polygon
          points={stringerSvg.poly}
          stroke-width={Math.max(6, stringerSvg.totalW * 0.005)}
          class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"
        />

        <!-- Total Run dimension baseline -->
        <line
          x1={0}
          y1={stringerSvg.totalH + Math.max(45, stringerSvg.totalH * 0.05)}
          x2={stringerSvg.totalW}
          y2={stringerSvg.totalH + Math.max(45, stringerSvg.totalH * 0.05)}
          stroke="var(--accent-blueprint)"
          stroke-width={Math.max(4, stringerSvg.totalW * 0.003)}
        />
        <text
          x={stringerSvg.totalW / 2}
          y={stringerSvg.totalH + Math.max(100, stringerSvg.totalH * 0.11)}
          text-anchor="middle"
          font-size={Math.max(54, stringerSvg.totalW * 0.036)}
          class="fill-[var(--text-primary)] font-mono-num font-bold"
        >
          Total Run: {formatMm(result.totalRunMm, unitSystem)} ({result.treadCount} treads)
        </text>

        <!-- Total Rise vertical callout -->
        <line
          x1={stringerSvg.totalW + Math.max(50, stringerSvg.totalW * 0.04)}
          y1={0}
          x2={stringerSvg.totalW + Math.max(50, stringerSvg.totalW * 0.04)}
          y2={stringerSvg.totalH}
          stroke="var(--accent-brass)"
          stroke-dasharray="18 12"
          stroke-width={Math.max(4, stringerSvg.totalW * 0.003)}
        />
        <text
          x={stringerSvg.totalW + Math.max(65, stringerSvg.totalW * 0.05)}
          y={stringerSvg.totalH / 2}
          font-size={Math.max(50, stringerSvg.totalW * 0.034)}
          class="fill-[var(--accent-brass)] font-mono-num font-bold"
        >
          Rise {formatMm(input.totalRiseMm, unitSystem)}
        </text>
      </svg>
      <p class="mt-2 text-xs text-[var(--text-secondary)]">
        Framing square settings:
        <strong class="font-mono-num text-[var(--text-primary)]">
          {formatMm(result.actualRiserMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
        </strong>
        riser (tongue) ×
        <strong class="font-mono-num text-[var(--text-primary)]">
          {formatMm(input.treadRunMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
        </strong>
        tread (blade). Trim bottom riser by tread thickness ({formatMm(input.treadThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}).
      </p>
      <p class="mt-1 text-[11px] text-[var(--text-secondary)]">
        Geometry &amp; {result.codeName} rise/run layout only — verify stringer lumber span, throat depth, and load rating with local building codes.
      </p>
    </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Stair stringer inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Stair Geometry &amp; Framing</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Checks {result.codeName} rise/run geometry reference limits, bottom-riser tread deduction, and stringer throat depth.
      </p>
    </div>

    {#if market === "us"}
      <StairComparison bind:input {unitSystem} />
    {/if}

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Quick Presets</span>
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
        label="Total Rise (Floor to Deck)"
        bind:valueMm={input.totalRiseMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={300}
        maxMm={6000}
      />
      <SmartDimensionInput
        label="Stringer spacing limit"
        bind:valueMm={input.stringerSpacingMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={150}
        maxMm={650}
      />
      <SmartDimensionInput
        label="Stair Width"
        bind:valueMm={input.stairWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={450}
        maxMm={4000}
      />
      <SmartDimensionInput
        label="Tread Run (Depth)"
        bind:valueMm={input.treadRunMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={180}
        maxMm={450}
      />
      <SmartDimensionInput
        label="Tread Thickness"
        bind:valueMm={input.treadThicknessMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={15}
        maxMm={75}
      />
      <SmartDimensionInput
        label="Stringer Board Width (2×12)"
        bind:valueMm={input.stringerStockWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={180}
        maxMm={360}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Risers Count (Auto: {result.riserCount})
        <div class="flex items-center gap-1.5">
          <input
            type="number"
            min={2}
            max={30}
            value={input.stepCountOverride ?? result.riserCount}
            oninput={(e) => {
              const v = Number((e.currentTarget as HTMLInputElement).value);
              input.stepCountOverride = Number.isFinite(v) && v >= 2 ? v : null;
            }}
            class="field-input font-mono-num w-full px-2.5 py-2 text-sm text-[var(--text-primary)]"
          />
          {#if input.stepCountOverride !== null}
            <button
              type="button"
              onclick={() => (input.stepCountOverride = null)}
              class="rounded border border-[var(--border-structural)] px-2 py-2 text-xs text-[var(--text-secondary)]"
            >
              Auto
            </button>
          {/if}
        </div>
      </label>
    </div>

    <div class="grid grid-cols-2 gap-2">
      {#each [
        { id: "flush", label: "Flush Deck Mount (N-1 Treads)" },
        { id: "dropped", label: "Dropped Top Step (N Treads)" },
      ] as opt (opt.id)}
        <button
          type="button"
          onclick={() => (input.mountType = opt.id as StairMountType)}
          class="rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors {input.mountType === opt.id
            ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)] font-semibold'
            : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'}"
        >
          {opt.label}
        </button>
      {/each}
    </div>

    <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Trim, Safety Railings &amp; Footing</span>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-medium text-[var(--text-primary)]">
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.closedRisers} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Closed Riser Trim Boards
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeLandingPad} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Concrete Footing Landing Pad
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeHandrail} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Sloped Handrail &amp; Balusters
        </label>
        {#if input.includeHandrail}
          <select
            value={input.handrailSides ?? 2}
            onchange={(e) => (input.handrailSides = Number((e.currentTarget as HTMLSelectElement).value) as 1 | 2)}
            aria-label="Handrail sides"
            class="field-input !min-h-[34px] px-2 py-1 text-xs text-[var(--text-primary)]"
          >
            <option value={2}>2 Sides (Both Open Edges)</option>
            <option value={1}>1 Side (Wall/Deck Return)</option>
          </select>
        {/if}
      </div>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Stair stringer blueprint">
    {#if result.warnings.length > 0}
      <div class="flex items-start gap-2 rounded-xl border border-[var(--status-waste)] bg-[var(--status-waste-soft)] p-3 text-xs text-[var(--status-waste)]">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
        <div class="space-y-0.5">
          {#each result.warnings as w}
            <p>{w}</p>
          {/each}
        </div>
      </div>
    {/if}


    <!-- Reference Geometry Check & Hero Summary -->
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {result.codeName} Geometry Reference Check
        </h3>
        <span class="font-mono-num rounded-full px-2.5 py-0.5 text-xs font-semibold {result.allCodesPassed
          ? 'bg-[var(--status-reusable-soft)] text-[var(--status-reusable)]'
          : 'bg-[var(--status-waste-soft)] text-[var(--status-waste)]'}">
          {result.allCodesPassed ? "Within Reference Limits" : "Review Warnings"}
        </span>
      </div>

      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {#each result.codeChecks as chk (chk.id)}
          <div class="rounded-lg border p-2.5 {chk.passed
            ? 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/50'
            : 'border-[var(--status-waste)] bg-[var(--status-waste-soft)]/50'}">
            <div class="flex items-center justify-between gap-1 text-[11px] text-[var(--text-secondary)]">
              <span>{chk.label}</span>
              {#if chk.passed}
                <CheckCircle2 class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              {:else}
                <XCircle class="h-3.5 w-3.5 text-[var(--status-waste)]" />
              {/if}
            </div>
            <div class="font-mono-num mt-0.5 text-sm font-bold text-[var(--text-primary)]">
              {chk.actualLabel}
            </div>
            <div class="font-mono-num text-[10px] text-[var(--text-secondary)]">Rule: {chk.ruleLabel}</div>
          </div>
        {/each}
      </div>

      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-structural)] pt-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            {result.stringerCount} Stringers · {result.riserCount} Risers · {result.treadCount} Treads
          </div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--accent-brass)]">
            {formatMm(result.actualRiserMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} rise / {formatMm(input.treadRunMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} run
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Total Run: {formatMm(result.totalRunMm, unitSystem)} · Slope: {result.slopeAngleDeg}° · Bottom Riser Cut: {formatMm(result.bottomRiserCutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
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
              Add All to Project
            {/if}
          </button>
          <button
            type="button"
            onclick={handleExportPdf}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            PDF
          </button>
          <button
            type="button"
            onclick={copyShareUrl}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              Share
            {/if}
          </button>
          {#if !embed}
            <button
              type="button"
              onclick={() => (embedModalOpen = true)}
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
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
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Stair Framing &amp; Hardware List</h3>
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
    headline={`${result.riserCount} risers · ${result.stringerCount} stringers`}
    sublabel={`Rise ${formatMm(result.actualRiserMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · ${pricing.label}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/stair-stringer-calculator"
  title="Stair Stringer Blueprint Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
