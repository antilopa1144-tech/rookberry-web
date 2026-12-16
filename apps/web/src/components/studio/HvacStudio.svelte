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
    Thermometer,
  } from "@lucide/svelte";
  import {
    computeHvac,
    createDefaultHvacInput,
    decodeShareState,
    encodeShareState,
    formatArea,
    HVAC_ROOM_PRESETS,
    type ClimateZone,
    type HvacCalculatorInput,
    type HvacSystemType,
    type InsulationQuality,
    type MarketStandard,
    type ScenarioId,
    type SunExposure,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadHvacPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<HvacCalculatorInput>(createDefaultHvacInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(HVAC_ROOM_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<HvacCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeHvac(effectiveInput));

  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  const SEGMENT_COLORS = ["#164E9B", "#B8730B", "#0EA5E9", "#15803D"];

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      roomLengthMm: p.roomLengthMm,
      roomWidthMm: p.roomWidthMm,
      ceilingHeightMm: p.ceilingHeightMm,
      climateZone: p.climateZone,
      windowCount: p.windowCount,
      isKitchen: p.isKitchen,
    };
  }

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
    if (result.materials.length === 0 || result.exceedsTable) return;
    await downloadHvacPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    if (result.materials.length === 0 || result.exceedsTable) return;
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "hvac",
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
      const decoded = decodeShareState<{ v: 1; input: HvacCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultHvacInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultHvacInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-5" aria-label="HVAC load inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Space, Climate &amp; Heat Gains</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Calculates cooling load in BTU/h, US Tons, and metric kW with breaker and line-set kit sizing.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Space Presets</span>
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

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <SmartDimensionInput label="Length" bind:valueMm={input.roomLengthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1500} maxMm={40000} />
      <SmartDimensionInput label="Width" bind:valueMm={input.roomWidthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1500} maxMm={40000} />
      <SmartDimensionInput label="Ceiling" bind:valueMm={input.ceilingHeightMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={2000} maxMm={6000} />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        System Type
        <select
          bind:value={input.systemType}
          onchange={(e) => (input.systemType = (e.currentTarget as HTMLSelectElement).value as HvacSystemType)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="mini_split">Ductless Mini-Split</option>
          <option value="heat_pump">Inverter Heat Pump</option>
          <option value="central_ac">Central Split AC</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Climate Zone
        <select
          bind:value={input.climateZone}
          onchange={(e) => (input.climateZone = (e.currentTarget as HTMLSelectElement).value as ClimateZone)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="cool">Cool / Northern (-15%)</option>
          <option value="moderate">Moderate / Temperate</option>
          <option value="warm">Warm Summer (+15%)</option>
          <option value="hot_humid">Hot &amp; Humid (+28%)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Building Insulation
        <select
          bind:value={input.insulation}
          onchange={(e) => (input.insulation = (e.currentTarget as HTMLSelectElement).value as InsulationQuality)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="modern_tight">Modern Tight Envelope (-15%)</option>
          <option value="average">Average Residential</option>
          <option value="poor">Old / Uninsulated (+22%)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Sun Exposure
        <select
          bind:value={input.sunExposure}
          onchange={(e) => (input.sunExposure = (e.currentTarget as HTMLSelectElement).value as SunExposure)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="shaded">Heavily Shaded (-10%)</option>
          <option value="normal">Normal / Mixed</option>
          <option value="heavy_west_south">Direct West / Attic Sun (+15%)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Windows
        <input type="number" min={0} max={20} bind:value={input.windowCount} class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]" />
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Regular Occupants
        <input type="number" min={1} max={20} bind:value={input.occupants} class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]" />
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        System SEER2 Rating
        <select
          value={input.seerRating ?? 18}
          onchange={(e) => (input.seerRating = Number((e.currentTarget as HTMLSelectElement).value))}
          class="field-input font-mono-num px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value={14}>14 SEER2 (Baseline)</option>
          <option value={16}>16 SEER2 (Standard)</option>
          <option value={18}>18 SEER2 (Inverter)</option>
          <option value={22}>22 SEER2 (High Efficiency)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Electricity Rate ({currencySymbol}/kWh)
        <input
          type="number"
          min={0.05}
          max={1.5}
          step="0.01"
          value={input.electricityRatePerKwh ?? (market === "us" ? 0.16 : 0.28)}
          oninput={(e) => {
            const v = Number((e.currentTarget as HTMLInputElement).value);
            if (Number.isFinite(v)) input.electricityRatePerKwh = v;
          }}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <div class="flex flex-wrap gap-4 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.isKitchen} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Kitchen / Cooking Heat (+4,000 BTU)
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeInstallKit} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Include Lineset &amp; Bracket Kit
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="HVAC sizing result">
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Estimate options">
        {#each result.scenarios as sc (sc.id)}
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
            <Thermometer class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Recommended Unit Capacity
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.activeScenario.equipmentLabel}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Peak Load: {result.adjustedBtuPerHr.toLocaleString("en-US")} BTU/h ({result.adjustedKw} kW · {result.adjustedTons} Tons){result.exceedsTable ? " · Out of single-unit range" : ` · Est. ${result.recommendedBreakerAmps}A Breaker`}
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            onclick={handleAddToProject}
            disabled={result.materials.length === 0 || result.exceedsTable}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)] disabled:cursor-not-allowed disabled:opacity-45"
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
            disabled={result.materials.length === 0 || result.exceedsTable}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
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

      <!-- Load Breakdown Chart -->
      <div class="blueprint-grid rounded-xl border border-[var(--border-structural)] p-3 sm:p-4">
        <div class="mb-2 flex items-center justify-between text-xs">
          <span class="font-semibold text-[var(--text-primary)]">Heat Gain Breakdown ({formatArea(result.areaM2, unitSystem)})</span>
          <span class="font-mono-num text-[var(--text-secondary)]">
            Equipment / Peak ratio: {result.oversizingRatio}×
          </span>
        </div>

        <div class="flex h-5 w-full overflow-hidden rounded-full border border-[var(--border-structural)]">
          {#each result.loadBreakdown as part, idx (part.id)}
            <div
              style="width:{part.sharePercent}%; background-color:{SEGMENT_COLORS[idx % SEGMENT_COLORS.length]}"
              title={`${part.label}: ${part.sharePercent}%`}
            ></div>
          {/each}
        </div>

        <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {#each result.loadBreakdown as part, idx (part.id)}
            <div class="flex items-center justify-between rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs">
              <span class="flex items-center gap-2 text-[var(--text-primary)]">
                <span class="inline-block h-2.5 w-2.5 rounded-full" style="background-color:{SEGMENT_COLORS[idx % SEGMENT_COLORS.length]}"></span>
                {part.label}
              </span>
              <span class="font-mono-num text-[var(--text-secondary)]">
                {part.btuPerHr.toLocaleString("en-US")} BTU ({part.sharePercent}%)
              </span>
            </div>
          {/each}
        </div>

        <div class="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--border-structural)] pt-3 text-xs sm:grid-cols-3">
          <div class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <span class="text-[var(--text-secondary)]">Annual Energy:</span>
            <strong class="font-mono-num ml-1 text-[var(--text-primary)]">{result.estimatedAnnualKwh.toLocaleString("en-US")} kWh</strong>
          </div>
          <div class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <span class="text-[var(--text-secondary)]">Est. Operating Cost:</span>
            <strong class="font-mono-num ml-1 text-[var(--text-primary)]">{currencySymbol}{result.estimatedAnnualCost}/yr</strong>
          </div>
          <div class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <span class="text-[var(--text-secondary)]">Savings vs 14 SEER:</span>
            <strong class="font-mono-num ml-1 text-[var(--status-reusable)]">+{currencySymbol}{result.annualSavingsVs14Seer}/yr</strong>
          </div>
        </div>
      </div>

      {#if result.warnings.length > 0}
        <div class="space-y-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          {#each result.warnings as warning (warning)}
            <div class="flex items-start gap-2">
              <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-brass)]" />
              <span>{warning}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Equipment & Install List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Equipment &amp; Line-Set Checklist</h3>
        <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
          Est. {currencySymbol}{estimatedTotalCost.toFixed(0)}
        </span>
      </div>

      <div class="divide-y divide-[var(--border-structural)]">
        {#if result.materials.length === 0}
          <div class="flex items-start gap-2 py-3 text-xs text-[var(--status-waste)]">
            <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>Load exceeds standard single-unit table. Split into multiple zones or run an engineered commercial load calculation; no fictitious hardware added.</span>
          </div>
        {/if}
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
                {item.subtitle} · Target: <span class="font-mono-num">{item.exactQtyLabel}</span>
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
                  step="5"
                  aria-label={`Unit price for ${item.name}`}
                  value={unitPrice}
                  oninput={(e) => {
                    const val = Number((e.currentTarget as HTMLInputElement).value);
                    customPrices = { ...customPrices, [item.id]: Number.isFinite(val) ? val : 0 };
                  }}
                  class="field-input font-mono-num w-20 px-2 py-1 text-right text-xs"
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
    headline={result.exceedsTable ? "Custom Manual J needed" : result.activeScenario.equipmentLabel}
    sublabel={result.exceedsTable ? "Exceeds residential table" : `Est. ${currencySymbol}${estimatedTotalCost.toFixed(0)}`}
    onAdd={result.exceedsTable ? undefined : handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/hvac-btu-calculator"
  title="HVAC BTU & Mini-Split Sizing"
  marketStandard={market}
  theme={regionStore.theme}
/>
