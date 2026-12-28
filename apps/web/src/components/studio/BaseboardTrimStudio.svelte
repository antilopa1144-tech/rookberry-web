<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { editPrice, priceSummary, validPrices } from "../../lib/pricing";
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    Check,
    ChevronDown,
    Code2,
    ExternalLink,
    FileDown,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    BASEBOARD_PRESETS,
    BASEBOARD_STOCK_LENGTHS,
    computeBaseboardTrim,
    createDefaultBaseboardTrimInput,
    decodeShareState,
    formatLinear,
    formatMm, MM_PER_INCH, MM_PER_FOOT,
    SCENARIO_LIST,
    type BaseboardTrimInput,
    type MarketStandard,
    type ScenarioId,
    type TrimProfileType,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadBaseboardTrimPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import TrimCutaway3D from "./TrimCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<BaseboardTrimInput>(createDefaultBaseboardTrimInput("us"));
  let diagramTab = $state<"2d-plan" | "3d-corner">("2d-plan");
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(BASEBOARD_PRESETS[market]);
  const stockChoices = $derived(BASEBOARD_STOCK_LENGTHS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<BaseboardTrimInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeBaseboardTrim(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  const stockPlans = $derived(stockChoices.map(({lengthMm}) => {
    const plan = computeBaseboardTrim({ ...effectiveInput, stockLengthMm: lengthMm });
    return { lengthMm, buy: plan.trimSticks, cut: plan.cutList.stockCount };
  }));

  function loadBaseboard() {
    input = { ...input, profileType: "baseboard", roomShape: "rect", roomLengthMm: 12 * MM_PER_FOOT,
      roomWidthMm: 10 * MM_PER_FOOT, doorCount: 1, doorWidthMm: 36 * MM_PER_INCH, extraOutsideCorners: 0 };
  }

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      profileType: p.profileType,
      roomShape: p.roomShape,
      roomLengthMm: p.roomLengthMm,
      roomWidthMm: p.roomWidthMm,
      cutoutLengthMm: p.cutoutLengthMm,
      cutoutWidthMm: p.cutoutWidthMm,
      doorCount: p.doorCount,
      doorWidthMm: p.doorWidthMm,
      doorHeightMm: p.doorHeightMm,
      includeDoorCasing: p.includeDoorCasing,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadBaseboardTrimPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "baseboard-trim",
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
      const decoded = decodeShareState<{ v: 1; input: BaseboardTrimInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultBaseboardTrimInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultBaseboardTrimInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- 2D Perimeter + 1D Cut Strips or 3D Corner Molding -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Trim length comparison">
      <h3 class="font-semibold">Linear feet &amp; stock lengths</h3>
      {#if market === "us"}
        <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={loadBaseboard}>Load 10×12 ft baseboard · one 36″ door</button>
      {/if}
      <p class="text-xs" aria-live="polite">{formatLinear(result.grossPerimeterM, unitSystem)} perimeter − {formatLinear(result.doorDeductionM, unitSystem)} openings = <strong>{formatLinear(result.netLinearM, unitSystem)} net</strong></p>
      <p class="text-xs">Compare cut lists and orders with reserve. Full lengths assume usable factory ends.</p>
      <div class="flex flex-wrap gap-2">
        {#each stockPlans as plan}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={Math.abs(plan.lengthMm - input.stockLengthMm) < 0.01}
            onclick={() => input.stockLengthMm = plan.lengthMm}>
            {formatMm(plan.lengthMm, unitSystem, { metricUnit: "m" })}
            <strong class="block">{plan.cut} needed · Buy {plan.buy}</strong>
          </button>
        {/each}
      </div>
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-corner" ? "3D Room Corner, Baseboard & Crown Profile" : "Room Miter Plan & Optimized Cut Sticks"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Net Run: {formatLinear(result.netLinearM, unitSystem)} · {result.insideCorners} inside / {result.outsideCorners} outside corners
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-blueprint)]">
          {result.cutList.stockCount} Exact Sticks ({result.cutList.wastePercent}% waste)
        </span>
        <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
          <button
            type="button"
            onclick={() => (diagramTab = "2d-plan")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-plan'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            2D Cut Map
          </button>
          <button
            type="button"
            onclick={() => (diagramTab = "3d-corner")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '3d-corner'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            3D Corner
          </button>
        </div>
      </div>
    </div>

    {#if diagramTab === "3d-corner"}
      <TrimCutaway3D
        profileType={result.input.profileType}
        includeDoorCasing={result.input.includeDoorCasing}
        includeShoeMolding={result.input.includeShoeMolding ?? false}
      />
    {:else}
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <!-- SVG Room Perimeter -->
      <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3">
        <svg
          viewBox={`-250 -250 ${result.input.roomLengthMm + 500} ${result.input.roomWidthMm + 500}`}
          class="h-44 w-full"
          role="img"
          aria-label="Room perimeter trim diagram"
        >
          {#if result.input.roomShape === "l-shape"}
            {@const L = result.input.roomLengthMm}
            {@const W = result.input.roomWidthMm}
            {@const cL = result.input.cutoutLengthMm}
            {@const cW = result.input.cutoutWidthMm}
            <polygon
              points={`0,0 ${L},0 ${L},${W - cW} ${L - cL},${W - cW} ${L - cL},${W} 0,${W}`}
              stroke-width={Math.max(45, L * 0.018)}
              class="fill-[var(--bg-subtle)] stroke-[var(--accent-blueprint)]"
            />
          {:else}
            <rect
              x="0"
              y="0"
              width={result.input.roomLengthMm}
              height={result.input.roomWidthMm}
              stroke-width={Math.max(45, result.input.roomLengthMm * 0.018)}
              class="fill-[var(--bg-subtle)] stroke-[var(--accent-blueprint)]"
            />
          {/if}
          <text
            x={result.input.roomLengthMm / 2}
            y={-75}
            text-anchor="middle"
            font-size={Math.max(150, result.input.roomLengthMm * 0.055)}
            class="fill-[var(--text-secondary)] font-mono-num"
          >
            {formatMm(result.input.roomLengthMm, unitSystem)}
          </text>
        </svg>
      </div>

      <!-- Compact 1D Cut Sticks -->
      <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3">
        <div class="text-xs font-semibold text-[var(--text-primary)]">
          Shop Cut List ({formatMm(result.input.stockLengthMm, unitSystem, { metricUnit: "m" })} sticks)
        </div>
        <div class="max-h-36 space-y-1.5 overflow-y-auto pr-1">
          {#each result.cutList.stock as stick (stick.index)}
            <div class="text-[11px]">
              <div class="font-mono-num flex justify-between text-[var(--text-secondary)]">
                <span>Stick #{stick.index}</span>
                <span>Drop: {formatMm(stick.offcutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}</span>
              </div>
              <div class="mt-0.5 flex h-5 w-full gap-0.5 rounded bg-[var(--bg-subtle)] p-0.5">
                {#each stick.placements as p (p.id)}
                  <div
                    class="font-mono-num flex items-center justify-center overflow-hidden rounded-xs border border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] px-1 text-[9px] font-semibold text-[var(--text-primary)]"
                    style={`width:${(p.lengthMm / result.input.stockLengthMm) * 100}%`}
                    title={`${p.label}: ${formatMm(p.lengthMm, unitSystem)}`}
                  >
                    {p.label.slice(0, 6)}
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      </div>
      </div>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Baseboard & crown inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Room Perimeter &amp; Trim Profile</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Supports rectangular or L-shaped rooms, miter counts, doorway deductions, casing, and 1D cut lists.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Room Starters</span>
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

    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Trim Profile
        <select
          value={input.profileType}
          onchange={(e) => (input.profileType = (e.currentTarget as HTMLSelectElement).value as TrimProfileType)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="baseboard">Baseboard / Skirting</option>
          <option value="crown">Crown Molding / Coving</option>
          <option value="quarter-round">Quarter-Round / Shoe</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Stock Length
        <select
          value={String(input.stockLengthMm)}
          onchange={(e) => (input.stockLengthMm = Number((e.currentTarget as HTMLSelectElement).value))}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          {#each stockChoices as s (s.id)}
            <option value={String(s.lengthMm)}>{s.label}</option>
          {/each}
        </select>
      </label>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <button
        type="button"
        onclick={() => (input.roomShape = "rect")}
        class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.roomShape === 'rect'
          ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}"
      >
        Rectangle Room
      </button>
      <button
        type="button"
        onclick={() => {
          input.roomShape = "l-shape";
          if (!input.cutoutLengthMm) input.cutoutLengthMm = Math.round(input.roomLengthMm * 0.35);
          if (!input.cutoutWidthMm) input.cutoutWidthMm = Math.round(input.roomWidthMm * 0.35);
        }}
        class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.roomShape === 'l-shape'
          ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}"
      >
        L-Shaped Room
      </button>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <SmartDimensionInput
        label="Room Length"
        bind:valueMm={input.roomLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={25000}
      />
      <SmartDimensionInput
        label="Room Width"
        bind:valueMm={input.roomWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={25000}
      />
    </div>

    {#if input.roomShape === "l-shape"}
      <div class="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
        <SmartDimensionInput
          label="Notch Cutout Length"
          bind:valueMm={input.cutoutLengthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={300}
          maxMm={Math.max(400, input.roomLengthMm - 400)}
        />
        <SmartDimensionInput
          label="Notch Cutout Width"
          bind:valueMm={input.cutoutWidthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={300}
          maxMm={Math.max(400, input.roomWidthMm - 400)}
        />
      </div>
    {/if}

    <div class="grid grid-cols-3 gap-2.5">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Doors
        <input type="number" min={0} max={20} bind:value={input.doorCount} class="field-input font-mono-num px-2.5 py-1.5 text-sm" />
      </label>
      <SmartDimensionInput
        label="Door Width"
        bind:valueMm={input.doorWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={500}
        maxMm={3500}
      />
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Extra Out Corners
        <input type="number" min={0} max={20} bind:value={input.extraOutsideCorners} class="field-input font-mono-num px-2.5 py-1.5 text-sm" />
      </label>
    </div>

    <div class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3 text-xs">
      {#if input.profileType !== "crown"}
        <label class="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includeDoorCasing} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Include door casing / architrave trim sets
        </label>
      {/if}
      {#if input.profileType === "baseboard"}
        <label class="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={input.includeShoeMolding ?? false}
            onchange={(e) => (input.includeShoeMolding = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 accent-[var(--accent-blueprint)]"
          />
          Add matching Quarter-Round / Shoe Molding
        </label>
      {/if}
      <label class="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeAdhesive ?? true}
          onchange={(e) => (input.includeAdhesive = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Include Construction Trim Adhesive Tubes
      </label>
      <label class="flex cursor-pointer items-center gap-2 font-medium text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeCaulkAndFiller ?? true}
          onchange={(e) => (input.includeCaulkAndFiller = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Include Acrylic Caulk &amp; Wood Nail Filler
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Trim perimeter and cut list">

    <!-- Scenarios & Shopping List -->
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Estimate options">
        {#each SCENARIO_LIST as sc (sc.id)}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg border p-2 text-left text-xs {input.scenario === sc.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 text-[var(--text-secondary)]'}"
          >
            {sc.shortLabel}
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">Trim Sticks to Buy</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--accent-brass)]">
            {result.materials[0]?.purchaseCount} {result.materials[0]?.purchaseUnitLabel}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Net {formatLinear(result.netLinearM, unitSystem)} · {pricing.label}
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
              Add to Project BOM
            {/if}
          </button>
          <button
            type="button"
            onclick={handleExportPdf}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            PDF ({regionStore.config.paperFormat === "letter" ? "Letter" : "A4"})
          </button>
          <button
            type="button"
            onclick={copyShareUrl}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Share
            {/if}
          </button>
          {#if !embed}
            <button
              type="button"
              onclick={() => (embedModalOpen = true)}
              class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              Embed
            </button>
          {/if}
        </div>
      </div>

      <div class="divide-y divide-[var(--border-structural)] rounded-lg border border-[var(--border-structural)]">
        {#each result.materials as item (item.id)}
          {@const unitPrice = customPrices[item.id]}
          <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
            <div class="min-w-0 flex-1">
              <div class="font-semibold text-[var(--text-primary)]">{item.name}</div>
              <div class="text-[var(--text-secondary)]">
                {item.subtitle} · Exact: <span class="font-mono-num">{item.exactQtyLabel}</span>
              </div>
              <div class="mt-1 flex flex-wrap gap-1.5">
                {#each getRetailerLinks(market, item.affiliateQuery) as shop}
                  <a
                    href={shop.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--accent-blueprint)] hover:underline"
                  >
                    {shop.name} <ExternalLink class="h-2.5 w-2.5" />
                  </a>
                {/each}
              </div>
            </div>
            <div class="flex items-center gap-3">
              <span class="font-mono-num font-bold text-[var(--text-primary)]">
                {item.purchaseCount} {item.purchaseUnitLabel}
              </span>
              <label class="flex items-center gap-1 text-[var(--text-secondary)]">
                <span>{currencySymbol}</span>
                <input type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Price"
                  aria-label={`Unit price for ${item.name}`} value={unitPrice ?? ""}
                  oninput={(e) => customPrices = editPrice(customPrices, item.id, e.currentTarget)}
                  class="field-input font-mono-num w-20 px-1.5 py-1 text-right text-xs"
                />
              </label>
            </div>
          </div>
        {/each}
      </div>

      <div>
        <button
          type="button"
          onclick={() => (showMathProof = !showMathProof)}
          class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-blueprint)]"
        >
          <ChevronDown class="h-3.5 w-3.5 transition-transform {showMathProof ? 'rotate-180' : ''}" />
          {showMathProof ? "Hide math proof" : "Show step-by-step math proof"}
        </button>
        {#if showMathProof}
          <div class="mt-2 space-y-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3 text-xs">
            {#each result.mathProof as step}
              <div class="flex flex-wrap justify-between gap-2">
                <span class="font-medium text-[var(--text-primary)]">{step.step}</span>
                <span class="font-mono-num text-[var(--text-secondary)]">{step.formula} = <strong>{step.result}</strong></span>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </section>
  <StickyEstimateBar
    headline={`${result.materials[0]?.purchaseCount ?? 0} ${result.materials[0]?.purchaseUnitLabel ?? "sticks"}`}
    sublabel={`${pricing.label} · ${result.insideCorners} in / ${result.outsideCorners} out`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/baseboard-trim-calculator"
  title="Baseboard, Crown & Trim Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
