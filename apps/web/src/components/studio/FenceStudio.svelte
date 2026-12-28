<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice, validPrices } from "../../lib/pricing";
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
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
    computeFence,
    createDefaultFenceInput,
    decodeShareState,
    FENCE_PRESETS,
    formatLinear, formatMm, MM_PER_FOOT, MM_PER_INCH,
    SCENARIO_LIST,
    type FenceCalculatorInput,
    type FenceStyle,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadFencePdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import FenceCutaway3D from "./FenceCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<FenceCalculatorInput>(createDefaultFenceInput("us"));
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
  const presets = $derived(FENCE_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<FenceCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeFence(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  function picketExample(feet: number) {
    input = { ...input, style: "privacy", gateCount: 0, picketGapMm: MM_PER_INCH / 8,
      picketWidthMm: 5.5 * MM_PER_INCH, fenceHeightMm: 6 * MM_PER_FOOT, postSpacingMm: 8 * MM_PER_FOOT,
      runs: [{ id: "picket-run", label: "Straight fence", lengthMm: feet * MM_PER_FOOT }] };
  }
  const short = (mm: number) => formatMm(mm, unitSystem, { style: "inches-only", metricUnit: "mm" });

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      style: p.style,
      picketGapMm: p.style === "spaced" ? 25 : (input.marketStandard === "us" ? 3.175 : 5),
      runs: p.runs.map((r) => ({ ...r })),
      fenceHeightMm: p.fenceHeightMm,
      gateCount: p.gateCount,
    };
  }

  function addRun() {
    const n = input.runs.length + 1;
    input = {
      ...input,
      runs: [
        ...input.runs,
        { id: `run-${Date.now()}`, label: `Side ${n}`, lengthMm: unitSystem === "metric" ? 10000 : 9144 },
      ],
    };
  }

  function removeRun(id: string) {
    if (input.runs.length <= 1) return;
    input = { ...input, runs: input.runs.filter((r) => r.id !== id) };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadFencePdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "fence",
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
      const decoded = decodeShareState<{ v: 1; input: FenceCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultFenceInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultFenceInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- 2D Fence Bay Elevation Preview or 3D Footing & Rail Cutaway -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    {#if market === "us" || result.picketSpans.length}
      <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Picket spacing">
        <h3 class="font-semibold">Fence picket spacing calculator</h3>
        {#if market === "us"}
          <p class="text-xs">Try a straight 6 ft fence, no gates, 5½″ boards and ⅛″ gaps.</p>
          <div class="flex flex-wrap gap-2">
            {#each [8, 100] as feet}
              <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)]" onclick={() => picketExample(feet)}>Load {feet} ft fence</button>
            {/each}
          </div>
        {/if}
        {#if result.picketSpans.length}
          <strong class="block" aria-live="polite">{result.basePickets} pickets + {result.picketCount - result.basePickets} spare · Buy {result.picketCount}</strong>
          {#each result.picketSpans as span}
            <p class="text-xs">{formatMm(span.lengthMm, unitSystem)} · {span.count} boards at {short(result.input.picketGapMm)} gap.
              {#if span.endWidthMm > 0 && span.endWidthMm < result.input.picketWidthMm - 0.001 && span.count > 1}
                Trim both ends to {short(span.endWidthMm)} each.
              {:else if span.endWidthMm <= 0}
                Reduce the gap or use fewer boards.
              {/if}
              {#if span.fullCount > 1 && span.fullCount < span.count}
                Without ripping, {span.fullCount} full boards need about {unitSystem === "metric" ? span.equalGapMm.toFixed(2) + " mm" : (span.equalGapMm / MM_PER_INCH).toFixed(4) + "″"} between boards.
              {/if}
            </p>
          {/each}
          <p class="text-xs text-[var(--text-secondary)]">Assumes continuous face mounting and no end gaps. For boards between posts, enter the clear opening.</p>
        {/if}
      </section>
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-sm font-semibold text-[var(--text-primary)]">
        {diagramTab === "3d-cutaway" ? "3D Footing, Rail & Picket Cutaway" : "2D Typical Bay Elevation (Post + Footing + Rails)"}
      </h3>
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
      <FenceCutaway3D
        style={result.input.style}
        fenceHeightMm={result.input.fenceHeightMm}
        postSpacingMm={result.input.postSpacingMm}
        picketWidthMm={result.input.picketWidthMm}
        picketGapMm={result.input.picketGapMm}
        railsPerBay={result.input.railsPerBay}
        gateCount={result.input.gateCount}
        gateWidthMm={result.input.gateWidthMm}
        includeGravelBase={result.input.includeGravelBase ?? true}
        includePostCaps={result.input.includePostCaps ?? true}
        includeKickboard={result.input.includeKickboard ?? false}
      />
    {:else}
      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-4">
        <svg viewBox="0 0 600 185" class="h-40 w-full" role="img" aria-label="2D fence bay elevation">
          <!-- Ground line -->
          <line x1="20" y1="128" x2="580" y2="128" stroke="#166534" stroke-width="2" stroke-dasharray="6 4" />
          <!-- Concrete post footings -->
          <rect x="65" y="128" width="40" height="46" rx="4" class="fill-[var(--bg-subtle)] stroke-[var(--border-strong)]" stroke-width="1.5" />
          <rect x="495" y="128" width="40" height="46" rx="4" class="fill-[var(--bg-subtle)] stroke-[var(--border-strong)]" stroke-width="1.5" />
          <!-- Pickets -->
          {#if input.style !== "post-and-rail"}
            {#each Array.from({ length: input.style === "spaced" ? 13 : 20 }) as _, idx}
              {@const px = 98 + idx * (input.style === "spaced" ? 31 : 20)}
              <rect
                x={px}
                y="26"
                width={input.style === "spaced" ? 20 : 19}
                height="98"
                class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"
                stroke-width="1"
              />
            {/each}
          {/if}
          <!-- Horizontal rails -->
          <rect x="88" y="38" width="424" height="8" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="1" />
          {#if input.railsPerBay === 3}
            <rect x="88" y="74" width="424" height="8" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="1" />
          {/if}
          <rect x="88" y="110" width="424" height="8" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="1" />
          <!-- Posts -->
          <rect x="76" y="20" width="18" height="145" class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="1.5" />
          <rect x="506" y="20" width="18" height="145" class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="1.5" />
        </svg>
      </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Fence builder inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Fence Runs &amp; Style</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Calculate 4×4 posts, concrete footing bags, rails, pickets, and gate hardware across multiple sides.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Presets</span>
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

    <div class="grid grid-cols-2 gap-1.5">
      {#each [
        { id: "privacy", label: "Solid Privacy" },
        { id: "spaced", label: "Spaced Picket" },
        { id: "shadowbox", label: "Shadowbox (2-Sided)" },
        { id: "post-and-rail", label: "Post & Rail" },
      ] as opt (opt.id)}
        <button
          type="button"
          onclick={() => {
            if (input.style !== opt.id) {
              if (opt.id === "spaced") input.picketGapMm = Math.max(25, input.picketGapMm);
              if (opt.id === "privacy") input.picketGapMm = input.marketStandard === "us" ? 3.175 : 5;
              input.style = opt.id as FenceStyle;
            }
          }}
          class="rounded-lg border px-2 py-2 text-xs font-medium {input.style === opt.id
            ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
            : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'}"
        >
          {opt.label}
        </button>
      {/each}
    </div>

    <!-- Fence Runs -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-medium text-[var(--text-secondary)]">Fence Runs ({input.runs.length})</span>
        <button type="button" onclick={addRun} class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)]">
          <Plus class="h-3 w-3" /> Add Side
        </button>
      </div>
      {#each input.runs as run (run.id)}
        <div class="grid grid-cols-12 items-center gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-2">
          <input type="text" bind:value={run.label} aria-label="Run label" class="field-input col-span-5 px-2 py-1 text-xs" />
          <div class="col-span-6">
            <SmartDimensionInput bind:valueMm={run.lengthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1000} maxMm={200000} compact />
          </div>
          <button type="button" onclick={() => removeRun(run.id)} disabled={input.runs.length <= 1} aria-label="Delete run" class="col-span-1 flex justify-center text-[var(--text-secondary)] hover:text-[var(--status-waste)] disabled:opacity-30">
            <Trash2 class="h-3.5 w-3.5" />
          </button>
        </div>
      {/each}
    </div>

    <div class="grid grid-cols-2 gap-3">
      <SmartDimensionInput label="Fence Height" bind:valueMm={input.fenceHeightMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={600} maxMm={3000} />
      <SmartDimensionInput label="Post Spacing" bind:valueMm={input.postSpacingMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1000} maxMm={3600} />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Gate count
        <input type="number" min={0} max={6} bind:value={input.gateCount} class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Concrete bags per post (allowance)
        <select bind:value={input.bagsPerPost} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value={2}>2 bags per post</option>
          <option value={3}>3 bags per post</option>
        </select>
      </label>
      {#if input.gateCount > 0}
        <SmartDimensionInput label="Gate width" bind:valueMm={input.gateWidthMm} {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={600} maxMm={4000} />
      {/if}
      {#if input.style !== "post-and-rail"}
        <SmartDimensionInput label="Picket width" bind:valueMm={input.picketWidthMm} {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} metricUnit="mm" style="inches-only" minMm={50} maxMm={300} />
        {#if input.style !== "shadowbox"}
          <SmartDimensionInput label="Picket gap" bind:valueMm={input.picketGapMm} {unitSystem}
            defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} metricUnit="mm" style="inches-only" minMm={0} maxMm={150} />
        {/if}
      {/if}
      <p class="col-span-2 text-xs text-[var(--text-secondary)]">Post lengths include a 600 mm burial allowance. Check hole dimensions, frost depth and bag yield locally.</p>
    </div>

    <div class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3">
      <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        Footing Protection &amp; Finish Extras
      </div>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeGravelBase ?? true}
          onchange={(e) => (input.includeGravelBase = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Crushed Gravel Post Drainage Base (~4" / 100 mm)
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includePostCaps ?? true}
          onchange={(e) => (input.includePostCaps = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Pyramid / Flat Weather Post Caps
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeKickboard ?? false}
          onchange={(e) => (input.includeKickboard = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Bottom Pressure-Treated Kickboard (Rot Board)
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeStain ?? false}
          onchange={(e) => (input.includeStain = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Exterior Wood Stain / Sealer (Both Faces)
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Fence estimate">
    {#if !result.gatesFit}
      <p role="alert">A gate must fit entirely within one run. Check gate width, count and run lengths.</p>
    {:else if result.input.gateCount}
      <p>Assumes connected runs with shared corners. Each gate goes at the end of the longest remaining run. Gate leaves are separate from pickets and rails.</p>
    {/if}
    {#if effectiveInput.postSpacingMm > result.input.postSpacingMm}
      <p>Bay spacing is limited to the available rail length.</p>
    {/if}

    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-structural)] pb-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            {formatLinear(result.totalRunMm / 1000, unitSystem)} Fence · {result.bayCount} Bays
          </div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--accent-brass)]">
            {result.postCount} posts · {result.picketCount > 0 ? `${result.picketCount} pickets` : `${result.railCount} rails`}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Concrete: {result.concreteBags} bags · {pricing.label}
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
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Fence Lumber &amp; Concrete List</h3>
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
    headline={`${result.postCount} posts · ${result.picketCount > 0 ? `${result.picketCount} pickets` : `${result.railCount} rails`}`}
    sublabel={pricing.label}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/fence-calculator"
  title="Fence Post, Picket & Concrete Calculator"
  marketStandard={market}
  theme={regionStore.theme}
/>
