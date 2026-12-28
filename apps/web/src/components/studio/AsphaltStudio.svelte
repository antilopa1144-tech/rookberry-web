<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice, validPrices } from "../../lib/pricing";
  import { onMount } from "svelte";
  import {
    Check,
    ChevronDown,
    Code2,
    ExternalLink,
    FileDown,
    FolderPlus,
    Layers,
    Share2,
  } from "@lucide/svelte";
  import {
    computeAsphalt,
    createDefaultAsphaltInput,
    decodeShareState,
    formatArea,
    formatMm, MM_PER_FOOT, MM_PER_INCH, SQFT_PER_M2,
    formatVolume,
    SCENARIO_LIST,
    type AsphaltDutyClass,
    type AsphaltInput,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadAsphaltPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import AsphaltCutaway3D from "./AsphaltCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<AsphaltInput>(createDefaultAsphaltInput("us"));
  let diagramTab = $state<"2d-section" | "3d-cutaway">("2d-section");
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

  const effectiveInput = $derived<AsphaltInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeAsphalt(effectiveInput));
  const thicknesses = $derived([2, 2.5, 3].map(inches => {
    const plan = computeAsphalt({ ...effectiveInput, wearingThicknessMm: inches * MM_PER_INCH });
    return { inches, tons: plan.purchaseShortTonsUs };
  }));
  function loadDriveway() {
    input = { ...input, dutyClass: "residential_driveway", lengthMm: 50 * MM_PER_FOOT, widthMm: 20 * MM_PER_FOOT,
      wearingThicknessMm: 2 * MM_PER_INCH, binderThicknessMm: 0 };
  }

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  async function copyShareUrl() {
    await copyShareStateUrl({
      v: 1,
      input: effectiveInput,
      customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined,
    });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadAsphaltPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "asphalt",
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
      const decoded = decodeShareState<{ v: 1; input: AsphaltInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultAsphaltInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultAsphaltInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    {#if market === "us"}
      <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Asphalt coverage">
        <h3 class="font-semibold">Asphalt square feet to tons</h3>
        <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={loadDriveway}>Load 1,000 sq ft · 20×50 ft</button>
        <p class="text-xs">Compare compacted surface depths. Binder stays at {formatMm(result.input.binderThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}. Gravel is separate.</p>
        <div class="flex flex-wrap gap-2">
          {#each thicknesses as opt}
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={Math.abs(input.wearingThicknessMm - opt.inches * MM_PER_INCH) < 0.001}
              onclick={() => input.wearingThicknessMm = opt.inches * MM_PER_INCH}>
              {opt.inches}″<strong class="block">{opt.tons} tons</strong>
            </button>
          {/each}
        </div>
        <p aria-live="polite">{formatArea(result.areaM2, unitSystem)} · {result.exactShortTonsUs.toFixed(2)} US tons before waste · <strong>Order {result.purchaseShortTonsUs} tons</strong></p>
        <p class="text-xs">One US short ton covers about {(result.areaPerShortTonM2 * SQFT_PER_M2).toFixed(1)} sq ft before waste at this combined depth. Assumes 2,350 kg/m³ and half-ton ordering.</p>
      </section>
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway" ? "3D Pavement & Base Cutaway" : "Asphalt & Aggregate Base Section"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Surface {formatMm(input.wearingThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · Binder {formatMm(input.binderThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · Base {formatMm(input.gravelBaseThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
        </p>
      </div>

      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          aria-pressed={diagramTab === "2d-section"}
          onclick={() => (diagramTab = "2d-section")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-section'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Section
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
      <AsphaltCutaway3D
        wearingThicknessMm={result.input.wearingThicknessMm}
        binderThicknessMm={result.input.binderThicknessMm}
        gravelBaseThicknessMm={result.input.gravelBaseThicknessMm}
        includeGeotextile={result.input.includeGeotextile}
      />
    {:else}
      <div class="blueprint-grid rounded-xl border border-[var(--border-structural)] p-3 sm:p-4">
        <svg viewBox="0 0 640 165" class="w-full" role="img" aria-label="Asphalt driveway cross-section showing wearing lift, binder lift, crushed base, and geotextile">
          <rect x="40" y="18" width="560" height="28" rx="2" fill="#1F2228" stroke="#475569" stroke-width="1" />
          <text x="320" y="36" text-anchor="middle" fill="#F8FAFC" font-size="11" font-weight="700" class="font-mono-num">
            Wearing Course: {Math.round(result.input.wearingThicknessMm)} mm Compacted HMA
          </text>

          {#if result.input.binderThicknessMm > 0}
            <rect x="40" y="48" width="560" height="22" fill="#4B5563" stroke="#64748B" stroke-width="1" />
            <text x="320" y="63" text-anchor="middle" fill="#F8FAFC" font-size="10" font-weight="600" class="font-mono-num">
              Binder Course: {Math.round(result.input.binderThicknessMm)} mm Base Lift
            </text>
          {/if}

          <rect
            x="40"
            y={result.input.binderThicknessMm > 0 ? 72 : 48}
            width="560"
            height={result.input.gravelBaseThicknessMm > 0 ? 44 : 18}
            fill="#94A3B8"
            stroke="#475569"
            stroke-width="1"
          />
          <text
            x="320"
            y={result.input.binderThicknessMm > 0 ? 98 : 74}
            text-anchor="middle"
            fill="#0F172A"
            font-size="11"
            font-weight="700"
            class="font-mono-num"
          >
            {result.input.gravelBaseThicknessMm > 0
              ? `Compacted Crushed Stone Base: ${Math.round(result.input.gravelBaseThicknessMm)} mm (${formatVolume(result.gravelBaseVolumeM3, unitSystem)})`
              : "Existing Compacted Base (Overlay Only)"}
          </text>

          {#if result.input.includeGeotextile}
            <line
              x1="40"
              y1={result.input.binderThicknessMm > 0 ? 120 : 96}
              x2="600"
              y2={result.input.binderThicknessMm > 0 ? 120 : 96}
              stroke="var(--accent-blueprint)"
              stroke-width="3"
              stroke-dasharray="8 4"
            />
          {/if}
          <text x="320" y="148" text-anchor="middle" fill="var(--text-secondary)" font-size="10" class="font-mono-num">
            Subgrade Soil · {formatArea(result.areaM2, unitSystem)} paved · ~{result.truckLoads} tri-axle load{result.truckLoads > 1 ? "s" : ""}
          </text>
        </svg>
      </div>
    {/if}
  </div>

  <section id="dimensions" class="studio-controls space-y-5" aria-label="Asphalt paving inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Driveway Dimensions &amp; Lifts</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Hot-mix asphalt tonnage (~2,350 kg/m³ compacted), crushed stone sub-base, tack coat, geotextile, and sealer.
      </p>
    </div>

    <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
      Duty Class Preset
      <select
        value={input.dutyClass}
        onchange={(e) => {
          const dc = (e.currentTarget as HTMLSelectElement).value as AsphaltDutyClass;
          input.dutyClass = dc;
          if (dc === "heavy_commercial") {
            input.wearingThicknessMm = 50;
            input.binderThicknessMm = 65;
            input.gravelBaseThicknessMm = 200;
          } else {
            input.wearingThicknessMm = market === "us" ? 64 : 50;
            input.binderThicknessMm = 0;
            input.gravelBaseThicknessMm = 150;
          }
        }}
        class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
      >
        <option value="residential_driveway">Residential Driveway (Single 50–75 mm Lift)</option>
        <option value="heavy_commercial">Heavy Duty / Commercial (Wearing + Binder + 200 mm Base)</option>
      </select>
    </label>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Driveway Length"
        bind:valueMm={input.lengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={150000}
      />
      <SmartDimensionInput
        label="Driveway Width"
        bind:valueMm={input.widthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={30000}
      />
      <SmartDimensionInput
        label="Wearing Course Depth"
        bind:valueMm={input.wearingThicknessMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={25}
        maxMm={150}
      />
      <SmartDimensionInput
        label="Binder Lift Depth (0 = none)"
        bind:valueMm={input.binderThicknessMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={0}
        maxMm={150}
      />
      <div class="sm:col-span-2">
        <SmartDimensionInput
          label="Crushed Stone Sub-Base Depth"
          bind:valueMm={input.gravelBaseThicknessMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={0}
          maxMm={400}
        />
      </div>
    </div>

    <div class="grid grid-cols-1 gap-2 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeGeotextile} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Roadway Separation Geotextile Membrane
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeTackCoat} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Bitumen Emulsion Tack Coat (SS-1H)
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeSealer} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Top Coat Driveway Sealer
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Asphalt tonnage estimate">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Compaction allowance">
        {#each SCENARIO_LIST as sc (sc.id)}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg border p-2 text-left text-xs {input.scenario === sc.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 text-[var(--text-secondary)]'}"
          >
            {sc.label}
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Layers class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Hot-Mix Asphalt Tonnage
          </div>
          <div class="font-mono-num mt-0.5 flex flex-wrap items-baseline gap-x-2 text-3xl font-bold text-[var(--accent-brass)]">
            <span>{market === "us" ? result.purchaseShortTonsUs : result.purchaseTonnesMetric}</span>
            <span class="text-base font-semibold tracking-normal text-[var(--text-primary)]">
              {market === "us" ? "US short tons" : "metric tonnes"} · {result.truckLoads} load{result.truckLoads > 1 ? "s" : ""}
            </span>
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Area: {formatArea(result.areaM2, unitSystem)} · Compacted HMA: {formatVolume(result.asphaltVolumeM3, unitSystem)} · {market === "us" ? `${result.purchaseTonnesMetric} t` : `${result.purchaseShortTonsUs} US tons`}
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
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Paving &amp; Sub-Base Material Order</h3>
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
    headline={`${market === "us" ? result.purchaseShortTonsUs : result.purchaseTonnesMetric} ${market === "us" ? "tons" : "t"} HMA`}
    sublabel={pricing.label}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/asphalt-calculator"
  title="Asphalt & Driveway Paving Pro"
  marketStandard={market}
  theme={regionStore.theme}
/>
