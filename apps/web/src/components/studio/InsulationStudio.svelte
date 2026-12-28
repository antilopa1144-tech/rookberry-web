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
    Layers,
    Share2,
  } from "@lucide/svelte";
  import {
    computeInsulation,
    createDefaultInsulationInput,
    decodeShareState,
    formatArea,
    formatMm, MM_PER_FOOT, SQFT_PER_M2,
    INSULATION_ROOM_PRESETS,
    INSULATION_SPECS,
    SCENARIO_LIST,
    type InsulationApplication,
    type InsulationCalculatorInput,
    type InsulationMethod,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadInsulationPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import InsulationCutaway3D from "./InsulationCutaway3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<InsulationCalculatorInput>(createDefaultInsulationInput("us"));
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
  const specs = $derived(INSULATION_SPECS[market]);
  const presets = $derived(INSULATION_ROOM_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<InsulationCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeInsulation(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  const fillPalette = $derived.by(() => {
    if (result.spec.method === "blown_cellulose") return { fill: "#94A3B8", stroke: "#475569", label: "Blown Cellulose" };
    if (result.spec.method === "blown_fiberglass") return { fill: "#FBCFE8", stroke: "#BE185D", label: "Blown Fiberglass" };
    if (result.spec.method === "rigid_foam") return { fill: "#BAE6FD", stroke: "#0369A1", label: "Rigid Foam Board" };
    return { fill: "#FDE2E8", stroke: "#C2410C", label: market === "us" ? "Fiberglass Batts" : "Mineral Wool Batts" };
  });

  function loadArea(garage: boolean) {
    input = { ...input, application: "attic_floor", method: "batts", specId: "us-batt-r30",
      areaLengthMm: (garage ? 24 : 40) * MM_PER_FOOT, areaWidthMm: (garage ? 24 : 25) * MM_PER_FOOT,
      cavityDepthMm: 241, openingsAreaM2: 0, packageOverride: undefined, includeVaporBarrier: false,
      includeBaffles: true, includeWireSupports: false };
  }

  function applyRoomPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      application: p.application,
      areaLengthMm: p.areaLengthMm,
      areaWidthMm: p.areaWidthMm,
      openingsAreaM2: p.openingsAreaM2,
      cavitySpacingMm: p.cavitySpacingMm,
      cavityDepthMm: p.cavityDepthMm,
      includeVaporBarrier: p.application === "wall" || p.application === "cathedral_ceiling",
    };
  }

  function handleMethodChange(nextMethod: InsulationMethod) {
    const matching = specs.find((s) => s.method === nextMethod);
    input = {
      ...input,
      method: nextMethod,
      specId: matching?.id ?? input.specId, packageOverride: undefined,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadInsulationPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount } = await addItemsToActiveProject(
      market,
      "insulation",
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
      const decoded = decodeShareState<{ v: 1; input: InsulationCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultInsulationInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultInsulationInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Insulation inputs">
    {#if market === "us"}
      <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Insulation package comparison">
        <h3 class="font-semibold">Insulation bags &amp; rolls</h3>
        <p class="text-xs">Load a horizontal area with no openings using the R-30 batt example.</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadArea(false)}>1,000 sq ft attic</button>
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadArea(true)}>24×24 ft garage attic</button>
        </div>
        {#if result.spec.method === "batts"}
          <p class="text-xs">Compare example coverage per package. Match the area and R-value on your product label.</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={!input.packageOverride} onclick={() => input.packageOverride = undefined}>Preset bag</button>
            {#each [40,50,100] as area}
              <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={input.packageOverride?.coverageM2 === area / SQFT_PER_M2}
                onclick={() => input.packageOverride = { specId: result.spec.id, coverageM2: area / SQFT_PER_M2, unit: "roll" }}>{area} sq ft roll</button>
            {/each}
          </div>
        {/if}
        <p class="text-xs">{formatArea(result.effectiveAreaM2, unitSystem)} to cover + {result.activeScenario.wastePercent}% waste · {result.spec.packSizeLabel}</p>
        <strong class="block" aria-live="polite">Buy {result.activeScenario.purchasePacks} {result.spec.packUnitLabel}{result.activeScenario.purchasePacks === 1 ? "" : "s"}</strong>
      </section>
    {/if}
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Assembly, R-Value &amp; Cavity</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Converts seamlessly between US R-Value and UK/EU RSI + U-Value (W/m²·K).
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Assembly Presets</span>
      <div class="flex flex-wrap gap-1.5">
        {#each presets as p (p.id)}
          <button
            type="button"
            onclick={() => applyRoomPreset(p.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {p.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Application
        <select
          bind:value={input.application}
          onchange={(e) => (input.application = (e.currentTarget as HTMLSelectElement).value as InsulationApplication)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="wall">Framed Wall Cavities</option>
          <option value="attic_floor">Open Attic / Loft Floor</option>
          <option value="cathedral_ceiling">Rafter / Cathedral Ceiling</option>
          <option value="crawlspace">Subfloor / Crawlspace Joists</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Material Type
        <select
          value={result.spec.method}
          onchange={(e) => handleMethodChange((e.currentTarget as HTMLSelectElement).value as InsulationMethod)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="batts">Batts / Mineral Wool Rolls</option>
          <option value="blown_cellulose">Blown-In Cellulose</option>
          <option value="blown_fiberglass">Loose-Fill Fiberglass</option>
          <option value="rigid_foam">Rigid Foam Board (XPS / PIR)</option>
        </select>
      </label>
    </div>

    <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
      Thermal Spec &amp; Pack Size
      <select
        bind:value={input.specId}
        onchange={(e) => {
          const nextId = (e.currentTarget as HTMLSelectElement).value;
          const found = specs.find((s) => s.id === nextId);
          if (found) input = { ...input, specId: found.id, method: found.method, packageOverride: undefined };
        }}
        class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
      >
        {#each specs as s (s.id)}
          <option value={s.id}>{s.label}</option>
        {/each}
      </select>
    </label>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="Surface Length"
        bind:valueMm={input.areaLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={600}
        maxMm={60000}
      />
      <SmartDimensionInput
        label={input.application === "wall" ? "Wall Height" : "Surface Width"}
        bind:valueMm={input.areaWidthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={600}
        maxMm={60000}
      />
      <SmartDimensionInput
        label="Stud / Joist Spacing"
        bind:valueMm={input.cavitySpacingMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={300}
        maxMm={1200}
      />
      <SmartDimensionInput
        label="Cavity Depth"
        bind:valueMm={input.cavityDepthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={45}
        maxMm={450}
      />
    </div>

    {#if input.application === "wall"}
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Window &amp; Door Openings Area (m²)
        <input
          type="number"
          min={0}
          max={7200}
          step="0.5"
          bind:value={input.openingsAreaM2}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    {/if}

    <div class="flex flex-wrap gap-4 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeVaporBarrier} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Add Vapor Retarder / Membrane
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeSupplies} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Tape &amp; Staples
      </label>
      <label class="inline-flex items-center gap-2">
        <input
          type="checkbox"
          checked={input.includeAirSealing ?? true}
          onchange={(e) => (input.includeAirSealing = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Expanding Foam &amp; Air Sealing
      </label>
      {#if input.application === "attic_floor" || input.application === "cathedral_ceiling"}
        <label class="inline-flex items-center gap-2">
          <input
            type="checkbox"
            checked={input.includeBaffles ?? true}
            onchange={(e) => (input.includeBaffles = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 accent-[var(--accent-blueprint)]"
          />
          Rafter Vent Eave Baffles
        </label>
      {/if}
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Insulation estimate">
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
          <div class="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Layers class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Required Packs ({result.spec.shortLabel})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.activeScenario.purchasePacks}
            <span class="text-base font-semibold text-[var(--text-primary)]">
              {result.activeScenario.purchasePacks === 1 ? result.spec.packUnitLabel : `${result.spec.packUnitLabel}s`}
            </span>
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            R-{result.rValueUs} (US) · RSI {result.rValueSi} · U={result.uValueWm2K} W/m²·K · Fill: {formatArea(result.effectiveAreaM2, unitSystem)}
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

      <!-- 2D Cross-Section Thermal Blueprint SVG or 3D Thermal Assembly -->
      <div class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-semibold text-[var(--text-primary)]">
            {diagramTab === "3d-cutaway" ? "3D Thermal Envelope Cutaway" : "2D Cavity Cross-Section"}
          </span>
          <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
            <button
              type="button"
              onclick={() => (diagramTab = "2d-section")}
              class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-section'
                ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
            >
              2D Thermal Section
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
          <InsulationCutaway3D
            application={result.input.application}
            method={result.spec.method}
            areaLengthMm={result.input.areaLengthMm}
            areaWidthMm={result.input.areaWidthMm}
            cavitySpacingMm={result.input.cavitySpacingMm}
            cavityDepthMm={result.input.cavityDepthMm}
            thicknessMm={result.spec.thicknessMm}
            includeVaporBarrier={result.input.includeVaporBarrier}
            includeBaffles={result.input.includeBaffles ?? (result.input.application === "attic_floor" || result.input.application === "cathedral_ceiling")}
          />
        {:else}
          <div class="blueprint-grid rounded-xl border border-[var(--border-structural)] p-3 sm:p-4">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-semibold text-[var(--text-primary)]">2D Cavity Cross-Section</span>
              <span class="font-mono-num text-[var(--text-secondary)]">
                {result.cavityBayCount} bays @ {formatMm(input.cavitySpacingMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · Thick: {formatMm(result.spec.thicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
              </span>
            </div>

            <svg viewBox="0 0 640 130" class="w-full" role="img" aria-label="Cross-section of insulated stud or joist bays">
              <!-- Back sheathing -->
              <rect x="30" y="18" width="580" height="8" fill="#D9C3A5" stroke="#8C6D46" stroke-width="1" />

              <!-- 3 Representative Cavity Bays + Studs -->
              {#each [0, 1, 2] as bayIdx (bayIdx)}
                {@const bx = 52 + bayIdx * 184}
                <!-- Insulation Fill -->
                <rect x={bx} y="26" width="166" height="62" fill={fillPalette.fill} stroke={fillPalette.stroke} stroke-width="1" />
                <path d={`M ${bx + 12} 42 Q ${bx + 48} 32 ${bx + 83} 42 T ${bx + 154} 42`} fill="none" stroke={fillPalette.stroke} stroke-opacity="0.45" stroke-width="1.5" />
                <path d={`M ${bx + 12} 62 Q ${bx + 48} 52 ${bx + 83} 62 T ${bx + 154} 62`} fill="none" stroke={fillPalette.stroke} stroke-opacity="0.45" stroke-width="1.5" />
                <text x={bx + 83} y="78" text-anchor="middle" fill="#0F172A" font-size="10" font-weight="600" class="font-mono-num">
                  {fillPalette.label}
                </text>
              {/each}

              <!-- Framing Studs / Joists -->
              {#each [0, 1, 2, 3] as studIdx (studIdx)}
                {@const sx = 30 + studIdx * 184}
                <rect x={sx} y="26" width="22" height="62" fill="#E6B87D" stroke="#855824" stroke-width="1.2" />
                <line x1={sx} y1="26" x2={sx + 22} y2="88" stroke="#855824" stroke-opacity="0.45" stroke-width="1" />
                <line x1={sx + 22} y1="26" x2={sx} y2="88" stroke="#855824" stroke-opacity="0.45" stroke-width="1" />
              {/each}

              <!-- Optional Vapor Barrier -->
              {#if input.includeVaporBarrier}
                <line x1="30" y1="91" x2="610" y2="91" stroke="#164E9B" stroke-width="3" />
                <text x="320" y="110" text-anchor="middle" fill="var(--accent-blueprint)" font-size="10" font-weight="600" class="font-mono-num">
                  Continuous Vapor Retarder / Smart Membrane
                </text>
              {:else}
                <text x="320" y="110" text-anchor="middle" fill="var(--text-secondary)" font-size="10" class="font-mono-num">
                  Cavity Depth: {formatMm(input.cavityDepthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · Framing deduction: {Math.round(result.framingFactorUsed * 100)}%
                </text>
              {/if}
            </svg>
          </div>
        {/if}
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

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Insulation Packs &amp; Vapor Accessories</h3>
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
    headline={`${result.activeScenario.purchasePacks} ${result.activeScenario.purchasePacks === 1 ? result.spec.packUnitLabel : `${result.spec.packUnitLabel}s`}`}
    sublabel={`${pricing.label} · ${result.spec.shortLabel}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/insulation-calculator"
  title="Insulation R-Value & Batts"
  marketStandard={market}
  theme={regionStore.theme}
/>
