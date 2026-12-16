<script lang="ts">
  import { onMount } from "svelte";
  import {
    BrickWall,
    Check,
    ChevronDown,
    Code2,
    ExternalLink,
    FileDown,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    computeMasonry,
    createDefaultMasonryInput,
    decodeShareState,
    encodeShareState,
    formatArea,
    formatMm,
    formatVolume,
    MASONRY_UNIT_PRESETS,
    SCENARIO_LIST,
    type MarketStandard,
    type MasonryBondPattern,
    type MasonryInput,
    type MasonryUnitId,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadMasonryPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import MasonryCutaway3D from "./MasonryCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<MasonryInput>(createDefaultMasonryInput("us"));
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
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<MasonryInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeMasonry(effectiveInput));

  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  // Scaled 2D elevation brick/block pattern metrics
  const elevationCourses = $derived.by(() => {
    const count = Math.min(12, Math.max(4, result.courses));
    return Array.from({ length: count }, (_, i) => i);
  });

  async function copyShareUrl() {
    const token = encodeShareState({
      v: 1,
      input: effectiveInput,
      customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined,
    });
    const url = new URL(window.location.href);
    url.searchParams.set("s", token);
    await navigator.clipboard.writeText(url.toString());
    window.history.replaceState({}, "", url.toString());
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadMasonryPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "masonry",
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
      const decoded = decodeShareState<{ v: 1; input: MasonryInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultMasonryInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultMasonryInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway" ? "3D Brick & CMU Wall Cutaway" : "Masonry Wall Elevation & Bond"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          {result.courses} courses · {result.wythes} wythe ({result.input.bondPattern} bond) · Net {formatArea(result.netAreaM2, unitSystem)}
        </p>
      </div>

      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          aria-pressed={diagramTab === "2d-elevation"}
          onclick={() => (diagramTab = "2d-elevation")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-elevation'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Elevation
        </button>
        <button
          type="button"
          aria-pressed={diagramTab === "3d-cutaway"}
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
      <MasonryCutaway3D
        unitId={result.input.unitId}
        bondPattern={result.input.bondPattern}
        doubleWythe={result.wythes === 2}
        openingCount={result.input.openingCount}
        includeFooting={result.input.includeFooting}
        includeWallTies={result.input.includeWallTies}
      />
    {:else}
      <div class="blueprint-grid rounded-xl border border-[var(--border-structural)] p-3 sm:p-4">
        <svg viewBox="0 0 640 190" class="w-full" role="img" aria-label="2D masonry wall elevation showing courses, lintel, and strip footing">
          <!-- Courses -->
          {#each elevationCourses as row (row)}
            {@const yPos = 132 - row * 10}
            {@const offset = input.bondPattern === "running" && row % 2 === 1 ? 18 : input.bondPattern === "flemish" ? (row % 2 === 1 ? 14 : 4) : 0}
            {#each [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as col (col)}
              {@const wUnit = input.bondPattern === "flemish" && (col + row) % 2 === 1 ? 20 : 38}
              {@const xPos = 42 + col * 40 + (offset % 18)}
              {#if xPos + wUnit <= 596}
                <rect
                  x={xPos}
                  y={yPos}
                  width={wUnit}
                  height="8"
                  rx="1"
                  fill={result.unit.isBlock ? "#94A3B8" : "#B4533F"}
                  stroke="#F1ECE1"
                  stroke-width="1"
                />
              {/if}
            {/each}
          {/each}

          <!-- Window cutout + steel lintel when openings > 0 -->
          {#if input.openingCount > 0}
            <rect x="246" y="54" width="136" height="8" fill="#334155" />
            <rect x="260" y="62" width="108" height="62" fill="#E2E8F0" stroke="var(--accent-blueprint)" stroke-width="1.5" />
            <text x="314" y="96" text-anchor="middle" fill="#0F172A" font-size="10" font-weight="600" class="font-mono-num">
              Opening ({input.openingCount}×)
            </text>
          {/if}

          <!-- Footing -->
          {#if input.includeFooting}
            <rect x="28" y="142" width="584" height="22" rx="2" fill="#CBD5E1" stroke="#475569" stroke-width="1.2" />
            <text x="320" y="157" text-anchor="middle" fill="#0F172A" font-size="10" font-weight="700" class="font-mono-num">
              Concrete Frost Footing · {result.footingConcreteBags} premix bags
            </text>
          {/if}

          <text x="320" y="180" text-anchor="middle" fill="var(--text-secondary)" font-size="10" class="font-mono-num">
            {formatMm(result.input.wallLengthMm, unitSystem)} L × {formatMm(result.input.wallHeightMm, unitSystem)} H · {result.unitsPurchase.toLocaleString("en-US")} {result.unit.isBlock ? "blocks" : "bricks"} · {result.mortarBags} mortar bags
          </text>
        </svg>
      </div>
    {/if}
  </div>

  <section id="dimensions" class="studio-controls space-y-5" aria-label="Masonry wall parameters">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Masonry Wall &amp; Mortar Setup</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Modular brick &amp; CMU block courses with bond allowance, steel lintels, wall ties, and concrete strip footing.
      </p>
    </div>

    <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
      Masonry Unit Standard
      <select
        bind:value={input.unitId}
        onchange={(e) => (input.unitId = (e.currentTarget as HTMLSelectElement).value as MasonryUnitId)}
        class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
      >
        {#each MASONRY_UNIT_PRESETS as u (u.id)}
          <option value={u.id}>{u.label}</option>
        {/each}
      </select>
    </label>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Wall Length"
        bind:valueMm={input.wallLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={600}
        maxMm={60000}
      />
      <SmartDimensionInput
        label="Wall Height"
        bind:valueMm={input.wallHeightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={400}
        maxMm={12000}
      />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Bond Pattern
        <select
          bind:value={input.bondPattern}
          onchange={(e) => (input.bondPattern = (e.currentTarget as HTMLSelectElement).value as MasonryBondPattern)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="running">Running Bond</option>
          <option value="flemish">Flemish Bond (+5%)</option>
          <option value="english">English Bond (+8%)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Openings (Doors / Windows)
        <input
          type="number"
          min={0}
          max={20}
          bind:value={input.openingCount}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>

      {#if input.openingCount > 0}
        <SmartDimensionInput
          label="Avg. Opening Width"
          bind:valueMm={input.openingWidthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          minMm={300}
          maxMm={5000}
        />
        <SmartDimensionInput
          label="Avg. Opening Height"
          bind:valueMm={input.openingHeightMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          minMm={300}
          maxMm={4000}
        />
      {/if}
    </div>

    <div class="grid grid-cols-1 gap-2 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.doubleWythe} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Double-Wythe Structural Wall (2× brick/block thickness)
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeFooting} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Include Concrete Strip Footing ({market === "us" ? "80 lb bags" : "25 kg bags"})
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeWallTies} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Galvanized Wall Ties / Joint Reinforcement
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Masonry estimate">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Estimate safety buffer">
        {#each SCENARIO_LIST as sc (sc.id)}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg border p-2 text-left text-xs {input.scenario === sc.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 text-[var(--text-secondary)]'}"
          >
            {sc.label} (+{sc.wastePercent}%)
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <BrickWall class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Masonry Units To Order ({result.unit.isBlock ? "CMU / Block" : "Brick"})
          </div>
          <div class="font-mono-num mt-0.5 flex flex-wrap items-baseline gap-x-2 text-3xl font-bold text-[var(--accent-brass)]">
            <span>{result.unitsPurchase.toLocaleString("en-US")}</span>
            <span class="text-base font-semibold text-[var(--text-primary)]">
              {result.unit.isBlock ? "blocks" : "bricks"} · {result.mortarBags} mortar bags
            </span>
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Net Wall: {formatArea(result.netAreaM2, unitSystem)} · Courses: {result.courses} · Sand ref: {formatVolume(result.sandVolumeM3, unitSystem)}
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
          <button type="button" onclick={handleExportPdf} class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            PDF
          </button>
          <button type="button" onclick={copyShareUrl} class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Share
            {/if}
          </button>
          {#if !embed}
            <button type="button" onclick={() => (embedModalOpen = true)} class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Embed
            </button>
          {/if}
        </div>
      </div>
    </div>

    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Masonry Takeoff &amp; Premix Materials</h3>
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
                  step="0.1"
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
    headline={`${result.unitsPurchase.toLocaleString("en-US")} ${result.unit.isBlock ? "blocks" : "bricks"}`}
    sublabel={`Est. ${currencySymbol}${estimatedTotalCost.toFixed(0)}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/brick-block-calculator"
  title="Brick & CMU Block Masonry Pro"
  marketStandard={market}
  theme={regionStore.theme}
/>
