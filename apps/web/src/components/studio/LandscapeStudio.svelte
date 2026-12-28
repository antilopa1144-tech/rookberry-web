<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice, validPrices } from "../../lib/pricing";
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
    Plus,
    Share2,
    Trash2,
  } from "@lucide/svelte";
  import {
    computeLandscape,
    createDefaultLandscapeInput,
    decodeShareState,
    formatArea,
    formatMm,
    formatWeight, formatVolume, MM_PER_INCH, MM_PER_FOOT, CUBIC_FT_PER_M3,
    LANDSCAPE_MATERIALS,
    LANDSCAPE_PRESETS,
    SCENARIO_LIST,
    type LandscapeCalculatorInput,
    type LandscapeMaterialId,
    type LandscapeSupplyMode,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadLandscapePdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import LandscapeCutaway3D from "./LandscapeCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<LandscapeCalculatorInput>(createDefaultLandscapeInput("us"));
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
  const presets = $derived(LANDSCAPE_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<LandscapeCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeLandscape(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  function loadLayer(area: number, materialId: "mulch" | "gravel") {
    input = { ...input, materialId, supplyMode: "bags", compactionPercent: materialId === "mulch" ? 10 : 15,
      beds: [{ id: "area", label: materialId === "mulch" ? "Mulch bed" : "Gravel pad", shape: "rectangle",
        lengthMm: (area / 10) * MM_PER_FOOT, widthMm: 10 * MM_PER_FOOT, diameterMm: MM_PER_FOOT, depthMm: 3 * MM_PER_INCH }] };
  }
  const depthOptions = $derived(input.beds.length === 1 ?
    (unitSystem === "metric" ? [50,75,100] : [2,3,4].map(v => v * MM_PER_INCH)).map(depthMm => ({
      depthMm, bags: computeLandscape({ ...effectiveInput, beds: [{ ...input.beds[0]!, depthMm }] }).activeScenario.bagsCount,
    })) : []);

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      materialId: p.materialId,
      supplyMode: p.supplyMode,
      beds: p.beds.map((b) => ({ ...b })),
    };
  }

  function addBed(shape: "rectangle" | "circle") {
    const n = input.beds.length + 1;
    input = {
      ...input,
      beds: [
        ...input.beds,
        {
          id: `bed-${Date.now()}-${n}`,
          label: shape === "circle" ? `Tree Ring ${n}` : `Zone ${n}`,
          shape,
          lengthMm: unitSystem === "metric" ? 4000 : 3657.6,
          widthMm: unitSystem === "metric" ? 1200 : 1219.2,
          diameterMm: unitSystem === "metric" ? 1500 : 1524,
          depthMm: unitSystem === "metric" ? 75 : 76.2,
        },
      ],
    };
  }

  function removeBed(id: string) {
    if (input.beds.length <= 1) return;
    input = { ...input, beds: input.beds.filter((b) => b.id !== id) };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadLandscapePdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "landscape",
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
      const decoded = decodeShareState<{ v: 1; input: LandscapeCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultLandscapeInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultLandscapeInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
  const avgDepthMm = $derived(
    input.beds.length > 0
      ? input.beds.reduce((sum, b) => sum + b.depthMm, 0) / input.beds.length
      : 75,
  );
  const densityLbPerYd3 = $derived(Math.round(result.materialSpec.densityKgPerM3 * 1.68555));
  const layerH = $derived(Math.max(22, Math.min(72, Math.round((avgDepthMm / 150) * 60))));
  const layerY = $derived(114 - layerH);
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Cross-Section Depth & Density Blueprint or 3D Cutaway -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Landscape bag comparison">
      <h3 class="font-semibold">Bags by area and depth</h3>
      {#if market === "us"}
        <p class="text-xs">Replace the bed list with one 3″ layer.</p>
        <div class="flex flex-wrap gap-2">
          {#each [100,200,500] as area}
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadLayer(area, "mulch")}>Mulch · {area} sq ft</button>
          {/each}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadLayer(100, "gravel")}>Gravel · 10×10 ft</button>
        </div>
      {/if}
      <p class="text-xs">{formatArea(result.totalAreaM2, unitSystem)} · {market === "us" ? result.materialSpec.usBagLabel : result.materialSpec.euBagLabel}</p>
      <p class="text-xs">Layer only · {unitSystem === "metric" ? formatVolume(result.layerVolumeM3, unitSystem) : (result.layerVolumeM3 * CUBIC_FT_PER_M3).toFixed(2) + " cu ft"} · {result.layerBags} bags</p>
      <strong class="block" aria-live="polite">With {result.input.compactionPercent}% settling and {result.activeScenario.wastePercent}% waste · {result.activeScenario.bagsCount} bags or {formatVolume(result.activeScenario.volumeM3, unitSystem)}</strong>
      {#if depthOptions.length}
        <div class="flex flex-wrap gap-2">
          {#each depthOptions as opt}
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={Math.abs(input.beds[0]!.depthMm - opt.depthMm) < 0.001}
              onclick={() => input.beds[0]!.depthMm = opt.depthMm}>
              {formatMm(opt.depthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · {opt.bags} bags
            </button>
          {/each}
        </div>
      {/if}
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cutaway" ? "3D Garden Bed & Weed Barrier Cutaway" : "Layer Cross-Section & Density Profile"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          {result.materialSpec.label} · Assumed density:
          {unitSystem === "metric"
            ? `${result.materialSpec.densityKgPerM3} kg/m³`
            : `${densityLbPerYd3.toLocaleString("en-US")} lb/yd³ (${result.materialSpec.densityKgPerM3} kg/m³)`}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--field)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-brass)]">
          {formatWeight(result.activeScenario.weightKg, market)} total
        </span>
        <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
          <button
            type="button"
            onclick={() => (diagramTab = "2d-section")}
            class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-section'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            2D Section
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
      <LandscapeCutaway3D
        materialId={result.input.materialId}
        {avgDepthMm}
        includeFabric={result.input.includeFabric}
        includeEdging={result.input.includeEdging ?? false}
      />
    {:else}
      <svg
        viewBox="0 0 560 185"
        class="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/85"
        role="img"
        aria-label="Cross section of material spread depth over compacted soil base"
      >
      <!-- Subgrade / native soil -->
      <rect x="24" y="114" width="410" height="44" rx="3" class="fill-[var(--control)] stroke-[var(--border-strong)]" stroke-width="1" />
      <text x="229" y="140" text-anchor="middle" class="fill-[var(--text-secondary)] text-[11px] font-medium">
        Compacted Subgrade / Landscape Fabric Base
      </text>

      <!-- Material fill layer scaled visually by average depth -->
      <rect
        x="24"
        y={layerY}
        width="410"
        height={layerH}
        rx="3"
        class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"
        stroke-width="1.8"
      />
      <text x="229" y={layerY + layerH / 2 + 4} text-anchor="middle" class="fill-[var(--text-primary)] font-mono-num text-[12px] font-semibold">
        {result.materialSpec.label} — {formatArea(result.totalAreaM2, unitSystem)} ({input.beds.length} {input.beds.length === 1 ? "zone" : "zones"})
      </text>

      <!-- Depth dimension callout -->
      <line x1="454" y1={layerY} x2="454" y2="114" stroke="var(--accent-brass)" stroke-width="1.6" />
      <line x1="448" y1={layerY} x2="460" y2={layerY} stroke="var(--accent-brass)" stroke-width="1.6" />
      <line x1="448" y1="114" x2="460" y2="114" stroke="var(--accent-brass)" stroke-width="1.6" />
      <text x="466" y={layerY + layerH / 2 + 4} class="fill-[var(--accent-brass)] font-mono-num text-[12px] font-bold">
        {formatMm(avgDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
      </text>
      <text x="466" y={layerY + layerH / 2 + 18} class="fill-[var(--text-secondary)] text-[10px]">
        Avg depth
      </text>

      <text x="24" y="174" class="fill-[var(--text-secondary)] text-[10px]">
        Weight varies with moisture content &amp; aggregate gradation. Verify truck payload before bulk pickup.
      </text>
    </svg>
    {/if}
  </div>
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Landscape inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Material &amp; Garden Zones</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Combine multiple rectangular beds and circular tree rings into one cubic yard/m³ or bag order.
      </p>
    </div>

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
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Bulk Material
        <select bind:value={input.materialId} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          {#each Object.values(LANDSCAPE_MATERIALS) as mat (mat.id)}
            <option value={mat.id as LandscapeMaterialId}>{mat.label}</option>
          {/each}
        </select>
      </label>

      <div class="flex flex-col gap-1">
        <span class="text-xs font-medium text-[var(--text-secondary)]">Order Mode</span>
        <div class="grid grid-cols-2 gap-1.5">
          {#each [
            { id: "bags", label: "Bags" },
            { id: "bulk", label: market === "us" ? "Bulk (yd³)" : "Bulk (m³)" },
          ] as opt (opt.id)}
            <button
              type="button"
              onclick={() => (input.supplyMode = opt.id as LandscapeSupplyMode)}
              class="rounded-lg border px-2 py-2 text-xs font-medium {input.supplyMode === opt.id
                ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
                : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'}"
            >
              {opt.label}
            </button>
          {/each}
        </div>
      </div>
    </div>

    <!-- Multi-Zone Beds -->
    <div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-medium text-[var(--text-secondary)]">
          Areas / Beds ({input.beds.length})
        </span>
        <div class="flex gap-1.5">
          <button
            type="button"
            onclick={() => addBed("rectangle")}
            class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)]"
          >
            <Plus class="h-3 w-3" /> Rect Bed
          </button>
          <button
            type="button"
            onclick={() => addBed("circle")}
            class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)]"
          >
            <Plus class="h-3 w-3" /> Tree Ring
          </button>
        </div>
      </div>

      {#each input.beds as bed (bed.id)}
        <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3">
          <div class="flex items-center justify-between gap-2">
            <input
              type="text"
              bind:value={bed.label}
              aria-label="Zone name"
              class="field-input flex-1 px-2.5 py-1 text-xs font-semibold"
            />
            <button
              type="button"
              onclick={() => removeBed(bed.id)}
              disabled={input.beds.length <= 1}
              aria-label="Delete zone"
              class="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--status-waste)] disabled:opacity-30"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {#if bed.shape === "rectangle"}
              <SmartDimensionInput
                label="Length"
                bind:valueMm={bed.lengthMm}
                {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
                minMm={200}
                maxMm={100000}
              />
              <SmartDimensionInput
                label="Width"
                bind:valueMm={bed.widthMm}
                {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
                minMm={200}
                maxMm={100000}
              />
            {:else}
              <div class="col-span-2">
                <SmartDimensionInput
                  label="Circle Diameter"
                  bind:valueMm={bed.diameterMm}
                  {unitSystem}
                  defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
                  minMm={200}
                  maxMm={30000}
                />
              </div>
            {/if}
            <SmartDimensionInput
              label="Depth"
              bind:valueMm={bed.depthMm}
              {unitSystem}
              defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
              style="inches-only"
              metricUnit="mm"
              minMm={10}
              maxMm={1000}
            />
          </div>
        </div>
      {/each}
    </div>

    <div class="space-y-3 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Settling &amp; Compaction Allowance ({input.compactionPercent ?? 10}%)
        <select
          value={input.compactionPercent ?? 10}
          onchange={(e) => (input.compactionPercent = Number((e.currentTarget as HTMLSelectElement).value))}
          class="field-input font-mono-num px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
        >
          <option value={0}>0% (Loose Exact Volume)</option>
          <option value={10}>10% (Mulch Settling)</option>
          <option value={15}>15% (Gravel / Topsoil Compaction)</option>
          <option value={20}>20% (Heavy Plate Compaction)</option>
        </select>
      </label>

      <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
        <input type="checkbox" bind:checked={input.includeFabric} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Include Landscape Weed Fabric Rolls
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={input.includeEdging ?? false}
          onchange={(e) => (input.includeEdging = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Include Perimeter Landscape Edging Kit
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Landscape takeoff results">
    {#if result.warnings.length > 0}
      <div class="flex items-start gap-2 rounded-xl border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] p-3 text-xs text-[var(--text-primary)]">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brass)]" />
        <div>
          {#each result.warnings as w}
            <p>{w}</p>
          {/each}
        </div>
      </div>
    {/if}

    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="studio-modes" role="group" aria-label="Estimate options">
        {#each SCENARIO_LIST as sc (sc.id)}
          {@const sData = result.scenarios[sc.id]}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg border p-2.5 text-left {input.scenario === sc.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/50'}"
          >
            <div class="text-[11px] font-medium text-[var(--text-secondary)]">{sc.shortLabel}</div>
            <div class="font-mono-num mt-0.5 text-base font-bold text-[var(--text-primary)]">
              {sData.orderDisplay}
            </div>
          </button>
        {/each}
      </div>

      <div class="studio-total">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            {result.materialSpec.label} ({result.activeScenario.label})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.activeScenario.orderDisplay}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Area: {formatArea(result.totalAreaM2, unitSystem)} · Weight: {formatWeight(result.activeScenario.weightKg, market)} · {pricing.label}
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
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            PDF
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
    </div>

    <!-- Zone Visual Overview -->
    <div class="surface-card blueprint-grid space-y-2.5 p-4 sm:p-5">
      <h3 class="text-sm font-semibold text-[var(--text-primary)]">Zone Breakdown Map</h3>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {#each result.input.beds as bed (bed.id)}
          {@const areaM2 = bed.shape === "circle" ? (Math.PI * (bed.diameterMm / 2) ** 2) / 1e6 : (bed.lengthMm * bed.widthMm) / 1e6}
          <div class="flex items-center gap-3 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3">
            <svg viewBox="0 0 60 60" class="h-12 w-12 shrink-0">
              {#if bed.shape === "circle"}
                <circle cx="30" cy="30" r="24" class="fill-[#dcfce7] stroke-[#166534] dark:fill-[#163b28] dark:stroke-[#4ade80]" stroke-width="2" />
              {:else}
            <rect x="6" y="12" width="48" height="36" rx="3" class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="2" />
              {/if}
            </svg>
            <div class="min-w-0 text-xs">
              <div class="truncate font-semibold text-[var(--text-primary)]">{bed.label}</div>
              <div class="font-mono-num text-[var(--text-secondary)]">
                {formatArea(areaM2, unitSystem)} · Depth {formatMm(bed.depthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
              </div>
            </div>
          </div>
        {/each}
      </div>
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Order &amp; Supply List</h3>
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
    headline={result.activeScenario.orderDisplay}
    sublabel={`${formatWeight(result.activeScenario.weightKg, market)} · ${pricing.label}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/mulch-gravel-calculator"
  title="Mulch, Gravel & Soil Calculator"
  marketStandard={market}
  theme={regionStore.theme}
/>
