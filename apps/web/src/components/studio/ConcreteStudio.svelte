<script lang="ts">
  import StudioLinks from "./StudioLinks.svelte";
  import { Box, Cuboid, Cylinder, Layers, Pencil, RotateCcw, SlidersHorizontal } from "@lucide/svelte";
  import ConcreteView from "./ConcreteView.svelte";
  import ConcreteCutaway3D from "./ConcreteCutaway3D.svelte";
  import { SvelteSet } from "svelte/reactivity";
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
    computeConcrete,
    CONCRETE_MIX_RATIOS,
    CONCRETE_PRESETS,
    CONCRETE_STANDARDS,
    createDefaultConcreteInput,
    decodeShareState,
    encodeShareState,
    formatArea,
    formatMm,
    formatVolume,
    formatWeight,
    getUiStrings,
    SCENARIO_LIST,
    type ConcreteCalculatorInput,
    type ConcreteMixRatio,
    type ConcreteShape,
    type ConcreteSupplyMode,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadConcretePdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";

  let { embed = false, initialMarket = undefined }: { embed?: boolean; initialMarket?: MarketStandard } = $props();
  const ui = $derived(getUiStrings(regionStore.uiLang));

  function defaults(market: MarketStandard, units = regionStore.unitSystem) {
    return createDefaultConcreteInput(market, units);
  }
  let input = $state<ConcreteCalculatorInput>(defaults("us", "imperial_frac"));
  let stageView = $state<"sketch" | "cutaway3d" | "section">("sketch");
  let active = $state("Thickness");
  let viewKey = $state(0);
  let editingRate = $state(false);
  let saving = $state(false);
  let previousRate = 0;
  const shapes = [
    { id: "slab", label: "Slab", icon: Cuboid },
    { id: "footing", label: "Footing", icon: Layers },
    { id: "column", label: "Column", icon: Cylinder },
    { id: "steps", label: "Steps", icon: Box },
  ] as const;
  let sizes: Partial<Record<ConcreteShape, Pick<ConcreteCalculatorInput, "widthMm" | "thicknessMm" | "lengthMm" | "quantity">>> = {};
  function reset() {
    sizes = {};
    input = defaults(market, unitSystem);
    customPrices = {};
    stageView = "sketch";
    active = "Thickness";
    editingRate = false;
    viewKey++;
  }
  function changeShape(shape: ConcreteShape) {
    if (shape === input.shape) return;
    const {widthMm, thicknessMm, lengthMm, quantity} = input;
    sizes[input.shape] = {widthMm, thicknessMm, lengthMm, quantity};
    const base = defaults(market, unitSystem);
    const first = shape === "footing"
      ? { lengthMm, widthMm: market === "us" ? 457.2 : 450, thicknessMm: market === "us" ? 203.2 : 200, quantity: 1 }
      : { lengthMm: base.lengthMm, widthMm: shape === "steps" ? (market === "us" ? 1219.2 : 1200) : base.widthMm,
          thicknessMm: base.thicknessMm, quantity: 1 };
    Object.assign(input, sizes[shape] ?? first, {shape});
    if (stageView !== "cutaway3d") stageView = "sketch";
    active = "Thickness";
    viewKey++;
  }
  const invalidFields = new SvelteSet<string>();
  function reportInvalid(key: string, invalid: boolean) {
    if (invalid) invalidFields.add(key);
    else invalidFields.delete(key);
  }
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const std = $derived(CONCRETE_STANDARDS[market]);
  const presets = $derived(CONCRETE_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<ConcreteCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeConcrete(effectiveInput));

  const main = $derived(result.materials[0]!);
  const price = $derived(customPrices[main.id] ?? main.defaultUnitPrice);
  const orderText = $derived(input.supplyMode === "ready-mix" && unitSystem !== "metric" && market === "us"
    ? main.purchaseCount.toFixed(2) + " yd³" : result.activeScenario.orderDisplay);
  function money(value: number) {
    return currencySymbol + value.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
  }
  function setPrice(id: string, field: HTMLInputElement) {
    if (!Number.isFinite(field.valueAsNumber) || field.valueAsNumber < 0 || field.valueAsNumber > 1_000_000) {
      field.setCustomValidity("Enter a price between 0 and 1,000,000.");
      field.reportValidity();
      return;
    }
    field.setCustomValidity("");
    customPrices[id] = Math.round(field.valueAsNumber * 100) / 100;
  }
  function restorePrice(field: HTMLInputElement, value: number) {
    field.setCustomValidity("");
    field.value = String(value);
    editingRate = false;
  }
  function focusRate(field: HTMLInputElement) {
    previousRate = price;
    field.focus();
    field.select();
  }
  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  function applyPreset(presetId: string) {
    const p = presets.find((item) => item.id === presetId);
    if (!p) return;
    sizes = {};
    viewKey++;
    if (stageView !== "cutaway3d") stageView = "sketch";
    input = {
      ...input,
      shape: p.shape,
      supplyMode: p.supplyMode,
      lengthMm: p.lengthMm,
      widthMm: p.widthMm,
      thicknessMm: p.thicknessMm,
      diameterMm: p.diameterMm,
      depthMm: p.depthMm,
      stepCount: p.stepCount,
      stepRunMm: p.stepRunMm,
      stepRiseMm: p.stepRiseMm,
      landingDepthMm: p.landingDepthMm,
      quantity: p.quantity,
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
    await downloadConcretePdf({
      result: {
        ...result,
        materials: result.materials.map((item) => ({
          ...item,
          defaultUnitPrice: customPrices[item.id] ?? item.defaultUnitPrice,
        })),
      },
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
    });
  }

  async function handleAddToProject() {
    if (saving || invalidFields.size) return;
    saving = true;
    try {
      const { totalCount } = await addItemsToActiveProject(
        market,
        "concrete",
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
      addedMessage = "Saved to project";
    } catch {
      addedMessage = "Could not save. Try again.";
    } finally {
      saving = false;
    }
    setTimeout(() => (addedMessage = null), 2400);
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam ?? initialMarket);
    } else if (initialMarket && !regionParam && !params.get("s")) {
      regionStore.applyRegionPreset(initialMarket, false);
    }

    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<{ v: 1; input: ConcreteCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = defaults(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      reset();
    }
  });

  const stepPoints = $derived.by(() => {
    const n = result.input.stepCount;
    const run = result.input.stepRunMm;
    const rise = result.input.stepRiseMm;
    const landing = result.input.landingDepthMm;
    const totalW = n * run + landing;
    const totalH = n * rise;
    const pts: string[] = [`0,${totalH}`];
    for (let i = 0; i < n; i += 1) {
      const x = i * run;
      const yTop = totalH - (i + 1) * rise;
      pts.push(`${x},${totalH - i * rise}`);
      pts.push(`${x},${yTop}`);
      pts.push(`${x + run},${yTop}`);
    }
    if (landing > 0) {
      pts.push(`${totalW},0`);
    }
    pts.push(`${totalW},${totalH}`);
    return { totalW, totalH, poly: pts.join(" ") };
  });
</script>

{#snippet dimensions()}
      {#if input.shape === "slab" || input.shape === "footing"}
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Length"}
          label="Length"
          bind:valueMm={input.lengthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={200}
          maxMm={50000}
        />
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Width"}
          label="Width"
          bind:valueMm={input.widthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={200}
          maxMm={50000}
        />
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Thickness"}
          label="Thickness"
          bind:valueMm={input.thicknessMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={40}
          maxMm={2000}
        />
      {:else if input.shape === "column"}
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Tube Diameter"}
          label="Tube Diameter"
          bind:valueMm={input.diameterMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={100}
          maxMm={2000}
        />
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Depth / Height"}
          label="Depth / Height"
          bind:valueMm={input.depthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={100}
          maxMm={5000}
        />
      {:else}
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Stair Width"}
          label="Stair Width"
          bind:valueMm={input.widthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
          minMm={400}
          maxMm={10000}
        />
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Number of Steps
          <input
            type="number"
            min={1}
            max={20}
            value={input.stepCount}
          oninput={(event) => { if (event.currentTarget.value) input.stepCount = Math.min(20,Math.max(1,Math.round(event.currentTarget.valueAsNumber))); }}
          onblur={(event) => event.currentTarget.value = String(input.stepCount)}
            class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
          />
        </label>
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Tread Run (Depth)"}
          label="Tread Run (Depth)"
          bind:valueMm={input.stepRunMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={150}
          maxMm={600}
        />
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Riser Height"}
          label="Riser Height"
          bind:valueMm={input.stepRiseMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={100}
          maxMm={300}
        />
        <SmartDimensionInput
          {reportInvalid}
          stepper={!embed}
          activate={() => active = "Top Landing Depth"}
          label="Top Landing Depth"
          bind:valueMm={input.landingDepthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={0}
          maxMm={3000}
        />
      {/if}

{/snippet}

{#snippet diagram()}
    <!-- Canvas-First 2D Blueprint Section Diagram -->
    <div class="studio-canvas space-y-2.5 p-4 sm:p-5">
      <div class="flex items-center justify-between text-xs">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          2D Cross-Section Blueprint
        </h3>
        <span class="font-mono-num text-[var(--text-secondary)]">
          Footprint: {formatArea(result.footprintAreaM2, unitSystem)}
        </span>
      </div>

      <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/95 p-4">
        {#if input.shape === "slab" || input.shape === "footing"}
          <svg viewBox="0 0 600 180" class="h-44 w-full" role="img" aria-label="Concrete slab cross section">
            <!-- Gravel Sub-base -->
            {#if input.includeSubBase}
              <rect x="60" y="108" width="480" height="36" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="1.5" />
              <text x="300" y="130" text-anchor="middle" class="fill-[var(--text-primary)] font-mono-num text-[11px]">
                Compacted Gravel Sub-Base ({formatMm(std.subBaseThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })})
              </text>
            {/if}
            <!-- Formwork edges -->
            {#if input.includeFormwork}
              <rect x="44" y="46" width="16" height="64" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="1.5" />
              <rect x="540" y="46" width="16" height="64" class="fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]" stroke-width="1.5" />
            {/if}
            <!-- Concrete pour -->
            <rect x="60" y="48" width="480" height="60" class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="2" />
            {#if input.includeRebar}
              <line x1="72" y1="78" x2="528" y2="78" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="10 6" />
            {/if}
            <text x="300" y="72" text-anchor="middle" class="fill-[var(--text-primary)] font-mono-num text-[12px] font-semibold">
              Concrete {formatMm(result.input.thicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} thick
            </text>
            <text x="300" y="28" text-anchor="middle" class="fill-[var(--accent-brass)] font-mono-num text-[12px] font-semibold">
              {formatMm(result.input.lengthMm, unitSystem)} × {formatMm(result.input.widthMm, unitSystem)}
            </text>
          </svg>
        {:else if input.shape === "column"}
          <svg viewBox="0 0 600 180" class="h-44 w-full" role="img" aria-label="Concrete pier section">
            <line x1="80" y1="45" x2="520" y2="45" stroke="currentColor" stroke-dasharray="5 5" class="text-[var(--border-strong)]" />
            <text x="115" y="38" class="fill-[var(--text-secondary)] font-mono-num text-[11px]">Grade Level</text>
            <rect x="245" y="45" width="110" height="115" rx="4" class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]" stroke-width="2" />
            <text x="300" y="102" text-anchor="middle" class="fill-[var(--text-primary)] font-mono-num text-[12px] font-semibold">
              Ø {formatMm(result.input.diameterMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
            </text>
            <text x="300" y="122" text-anchor="middle" class="fill-[var(--text-secondary)] font-mono-num text-[11px]">
              Depth: {formatMm(result.input.depthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} (×{result.input.quantity})
            </text>
          </svg>
        {:else}
          <svg
            viewBox={`-20 -20 ${stepPoints.totalW + 40} ${stepPoints.totalH + 40}`}
            class="h-44 w-full"
            role="img"
            aria-label="Stepped concrete stairs cross section"
          >
            <polygon
              points={stepPoints.poly}
              stroke-width={Math.max(stepPoints.totalW, stepPoints.totalH) * 0.012}
              class="fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]"
            />
          </svg>
        {/if}
      </div>
    </div>

{/snippet}

{#if !embed}
  <div class="pour" id="concrete-editor">
    <section class="pour-stage" aria-label="Concrete model">
      <nav class="pour-shapes" aria-label="Concrete element">
        {#each shapes as shape (shape.id)}
          <button type="button" aria-pressed={input.shape === shape.id} onclick={() => changeShape(shape.id)}>
            <shape.icon aria-hidden="true" />{shape.label}
          </button>
        {/each}
      </nav>
      {#if stageView === "cutaway3d"}
        <div class="mt-16 w-full px-3 sm:px-5">
          <ConcreteCutaway3D
            shape={result.input.shape}
            lengthMm={result.input.lengthMm}
            widthMm={result.input.widthMm}
            thicknessMm={result.input.thicknessMm}
            diameterMm={result.input.diameterMm}
            depthMm={result.input.depthMm}
            stepCount={result.input.stepCount}
            stepRunMm={result.input.stepRunMm}
            stepRiseMm={result.input.stepRiseMm}
            landingDepthMm={result.input.landingDepthMm}
            quantity={result.input.quantity}
            includeSubBase={result.input.includeSubBase}
            includeVaporBarrier={result.input.includeVaporBarrier ?? true}
            includeInsulation={result.input.includeInsulation ?? false}
            insulationThicknessMm={result.input.insulationThicknessMm ?? 50}
            includeRebar={result.input.includeRebar}
            rebarSpacingMm={std.rebarSpacingMm}
            includeFormwork={result.input.includeFormwork}
            includeControlJoints={result.input.includeControlJoints ?? true}
            controlJointSpacingMm={result.controlJointSpacingMm}
          />
        </div>
      {:else if stageView === "section" || input.shape === "steps" || input.shape === "column"}
        <div class="pour-drawing">{@render diagram()}</div>
      {:else}
        {#key viewKey}
          <ConcreteView model={result.input} {active} {unitSystem} dark={regionStore.theme === "dark"} />
        {/key}
      {/if}
      <div class="pour-mode">
        {#if input.shape === "slab" || input.shape === "footing"}
          <button type="button" aria-pressed={stageView === "sketch"} onclick={() => (stageView = "sketch")}>Sketch</button>
        {/if}
        <button type="button" aria-pressed={stageView === "cutaway3d"} onclick={() => (stageView = "cutaway3d")}>3D Cutaway</button>
        <button
          type="button"
          aria-pressed={stageView === "section" || (stageView === "sketch" && (input.shape === "steps" || input.shape === "column"))}
          onclick={() => (stageView = "section")}
        >
          Section
        </button>
      </div>
    </section>

    <section class="pour-panel" aria-label="Concrete dimensions and order">
      <div class="pour-head">
        <h2>{shapes.find(shape => shape.id === input.shape)?.label} dimensions</h2>
        <a href="#mix-options" title="Mix, quantity and extras" aria-label="Mix, quantity and extras"><SlidersHorizontal /></a>
        <button type="button" onclick={reset}><RotateCcw />Reset</button>
      </div>
      <div class="pour-fields" data-active={active}>
        {#key viewKey}
          {@render dimensions()}
        {/key}
      </div>
      <div class="pour-pricing">
        <div>
          <h3>Extra concrete</h3>
          <div class="pour-choices" role="group" aria-label="Extra concrete">
            {#each SCENARIO_LIST as sc (sc.id)}
              {@const option = result.scenarios[sc.id]}
              <button type="button" aria-pressed={input.scenario === sc.id} title={option.label + " · " + option.orderDisplay}
                onclick={() => input.scenario = sc.id}>{option.wastePercent}%</button>
            {/each}
          </div>
        </div>
        <div>
          <h3>{input.supplyMode === "bags" ? "Price per bag" : input.supplyMode === "self-mix" ? "Cement bag rate" : "Ready-mix rate"}</h3>
          {#if editingRate}
            <input use:focusRate type="number" min="0" step="0.01" aria-label="Concrete unit price" value={price}
              oninput={(e) => setPrice(main.id, e.currentTarget)}
              onkeydown={(e) => { if (e.key === "Escape") { customPrices[main.id] = previousRate; editingRate = false; } else if (e.key === "Enter") e.currentTarget.blur(); }}
              onblur={(e) => restorePrice(e.currentTarget, price)} />
          {:else}
            <button class="pour-rate" aria-label="Edit concrete unit price" onclick={() => editingRate = true}>
              {money(price)} / {input.supplyMode === "ready-mix" ? std.readyMixUnitLabel : "bag"}<Pencil />
            </button>
          {/if}
        </div>
      </div>
      <div class="pour-total" aria-live="polite">
        <div>
          <span>{input.supplyMode === "bags" ? "Order quantity" : input.supplyMode === "self-mix" ? "Batch volume" : "Order volume"}</span>
          <strong class:small={orderText.length > 9}>{orderText}</strong>
        </div>
        <div><span>Est. cost</span><strong class:small={money(estimatedTotalCost).length > 7}>{money(estimatedTotalCost)}</strong></div>
        <p>{input.supplyMode === "bags" ? result.bagOption.label : input.supplyMode === "self-mix" ? `${result.selfMixBreakdown.cementBags} cement bags + ${result.selfMixBreakdown.sandUnits} sand + ${result.selfMixBreakdown.gravelUnits} stone` : "Rounded up to " + std.readyMixStepLabel + " increments"}{input.quantity > 1 ? " · " + input.quantity + " pours" : ""}{result.materials.length > 1 ? " · Includes assembly layers" : ""}</p>
      </div>
      <button class="pour-save" type="button" disabled={invalidFields.size > 0 || saving} onclick={handleAddToProject}>
        {#if addedMessage}{addedMessage}{:else}<FolderPlus />{saving ? "Saving…" : ui.addToBom}{/if}
      </button>
    </section>
  </div>
  <nav class="pour-links" aria-label="More calculator tools">
    <a href="#mix-options"><SlidersHorizontal /> Mix, bags &amp; extras</a>
    <button disabled={invalidFields.size > 0} onclick={handleExportPdf}><FileDown /> {ui.exportPdf}</button>
    <button disabled={invalidFields.size > 0} onclick={copyShareUrl}><Share2 />{shareCopied ? "Copied" : ui.shareLink}</button>
  </nav>
{/if}

<div id="mix-options" class:pour-details={!embed}>
  {#if !embed}
    <a class="pour-back" href="#concrete-editor">Back to dimensions</a>
  {/if}
<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Concrete calculator inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Structure &amp; Mix Specs</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Calculate ready-mix truck volume or premix concrete bags, gravel sub-base, and rebar.
      </p>
    </div>

    <!-- Quick Presets -->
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

    {#if embed}
    <!-- Shape Selector -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Concrete Element</span>
      <div class="grid grid-cols-2 gap-1.5">
        {#each [
          { id: "slab", label: "Slab / Patio" },
          { id: "footing", label: "Strip Footing" },
          { id: "column", label: "Column / Sonotube" },
          { id: "steps", label: "Concrete Steps" },
        ] as opt (opt.id)}
          <button
            type="button"
            onclick={() => (input.shape = opt.id as ConcreteShape)}
            class="rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors {input.shape === opt.id
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)] font-semibold'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            {opt.label}
          </button>
        {/each}
      </div>
    </div>

    {/if}
    <!-- Supply Mode -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Delivery / Supply Method</span>
      <div class="grid grid-cols-3 gap-1.5">
        {#each [
          { id: "ready-mix", label: market === "us" ? "Ready-Mix (yd³)" : "Ready-Mix (m³)" },
          { id: "bags", label: "Premix Bags" },
          { id: "self-mix", label: "Self-Mix Batch" },
        ] as opt (opt.id)}
          <button
            type="button"
            onclick={() => (input.supplyMode = opt.id as ConcreteSupplyMode)}
            class="rounded-lg border px-2 py-2 text-xs font-medium transition-colors {input.supplyMode === opt.id
              ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)] font-semibold'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
          >
            {opt.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {#if embed}{@render dimensions()}{/if}
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Quantity (Pour Count)
        <input
          type="number"
          min={1}
          max={100}
          value={input.quantity}
          oninput={(event) => { if (event.currentTarget.value) input.quantity = Math.min(100,Math.max(1,Math.round(event.currentTarget.valueAsNumber))); }}
          onblur={(event) => event.currentTarget.value = String(input.quantity)}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <!-- Grade, Bag Option, or Self-Mix Ratio -->
    <div class="grid grid-cols-1 gap-3">
      {#if input.supplyMode === "ready-mix"}
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Strength Grade
          <select bind:value={input.grade} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
            {#each std.grades as g (g)}
              <option value={g}>{g}</option>
            {/each}
          </select>
        </label>
      {:else if input.supplyMode === "bags"}
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Bag Size
          <select bind:value={input.bagId} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
            {#each std.bags as b (b.id)}
              <option value={b.id}>{b.label}</option>
            {/each}
          </select>
        </label>
      {:else}
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Mix Proportion (Cement : Sand : Stone)
          <select
            value={input.mixRatio ?? "1:2:3"}
            onchange={(e) => (input.mixRatio = (e.currentTarget as HTMLSelectElement).value as ConcreteMixRatio)}
            class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
          >
            {#each CONCRETE_MIX_RATIOS as ratio (ratio.id)}
              <option value={ratio.id}>{ratio.label}</option>
            {/each}
          </select>
        </label>
      {/if}
    </div>

    <!-- Pro Assembly Layers & Accessories -->
    {#if input.shape !== "column"}
      <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
        <span class="block text-xs font-medium text-[var(--text-secondary)]">Assembly Layers &amp; Reinforcement</span>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs font-medium text-[var(--text-primary)]">
          <label class="inline-flex items-center gap-2">
            <input type="checkbox" bind:checked={input.includeSubBase} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
            Gravel Sub-Base
          </label>
          {#if input.shape === "slab"}
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.includeVaporBarrier} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
              Vapor Barrier Poly
            </label>
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.includeInsulation} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
              Under-Slab XPS Foam
            </label>
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.includeControlJoints} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
              Control &amp; Expansion Joints
            </label>
          {/if}
          {#if input.shape === "slab" || input.shape === "footing"}
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.includeRebar} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
              Rebar + Chairs &amp; Wire
            </label>
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" bind:checked={input.includeFormwork} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
              Form Boards + Stakes
            </label>
          {/if}
        </div>
        {#if input.shape === "slab" && input.includeInsulation}
          <label class="mt-2 flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
            XPS Rigid Foam Thickness
            <select
              value={Math.round(input.insulationThicknessMm ?? 50)}
              onchange={(e) => (input.insulationThicknessMm = Number((e.currentTarget as HTMLSelectElement).value))}
              class="field-input px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value={50}>{market === "us" ? '2" (50 mm) — R-10 Standard' : "50 mm — Standard Thermal Break"}</option>
              <option value={100}>{market === "us" ? '4" (100 mm) — R-20 Cold Climate / Radiant' : "100 mm — Heated / Passive Slab"}</option>
            </select>
          </label>
        {/if}
      </div>
    {/if}
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Concrete takeoff results">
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

    {#if embed}{@render diagram()}{/if}
    <!-- Scenarios & Hero Card -->
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-structural)] pb-4">
        <div>
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Order Total ({result.activeScenario.label})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {orderText}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Exact net: {formatVolume(result.exactVolumeM3, unitSystem)} ·
            {#if input.supplyMode === "bags"}
              Dry weight: {formatWeight(result.activeScenario.totalDryWeightKg, market)} ·
            {:else}
              Or {result.activeScenario.bagsCount} × {result.bagOption.label.split(" ")[0]} bags ·
            {/if}
            Est. {money(estimatedTotalCost)}
          </div>
        </div>

        {#if invalidFields.size}
          <p role="alert" class="text-sm text-[var(--status-waste)]">Fix the highlighted sizes or press Escape to restore the last valid value before saving.</p>
        {/if}
        <div class="flex flex-wrap gap-2">
          {#if embed}
          <button
            type="button"
            disabled={invalidFields.size > 0}
            onclick={handleAddToProject}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
          >
            {#if addedMessage}
              <Check class="h-3.5 w-3.5" />
              {addedMessage}
            {:else}
              <FolderPlus class="h-3.5 w-3.5" />
              {ui.addToBom}
            {/if}
          </button>
          {/if}
          <button
            type="button"
            disabled={invalidFields.size > 0}
            onclick={handleExportPdf}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            {ui.exportPdf}
          </button>
          <button
            type="button"
            disabled={invalidFields.size > 0}
            onclick={copyShareUrl}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            {#if shareCopied}
              <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
              Copied
            {:else}
              <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              {ui.shareLink}
            {/if}
          </button>
          {#if !embed}
            <button
              type="button"
              onclick={() => (embedModalOpen = true)}
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Code2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              Embed
            </button>
          {/if}
        </div>
      </div>

      <div class="studio-options" role="group" aria-label="Concrete waste scenario">
        {#each SCENARIO_LIST as sc (sc.id)}
          {@const sData = result.scenarios[sc.id]}
          <button
            type="button"
            aria-pressed={input.scenario === sc.id}
            onclick={() => (input.scenario = sc.id as ScenarioId)}
            class="rounded-lg px-2.5 py-1.5 text-left transition-colors {input.scenario === sc.id
              ? 'bg-[var(--bg-surface)] shadow-xs'
              : 'hover:bg-[var(--bg-surface)]/50'}"
          >
            <div class="text-[11px] font-medium text-[var(--text-secondary)]">{sc.shortLabel}</div>
            <div class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              {sData.orderDisplay}
            </div>
          </button>
        {/each}
      </div>
    </div>

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Store &amp; Supplier Shopping List</h3>
        <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
          Est. {money(estimatedTotalCost)}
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
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener sponsored"
                    class="inline-flex items-center gap-0.5 text-[var(--accent-blueprint)] hover:underline"
                  >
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
                  step="0.01"
                  aria-label={`Unit price for ${item.name}`}
                  value={unitPrice}
                  oninput={(e) => setPrice(item.id, e.currentTarget)}
                  onblur={(e) => restorePrice(e.currentTarget, unitPrice)}
                  class="field-input font-mono-num w-24 px-2 py-1 text-right text-xs"
                />
              </label>
              <span class="font-mono-num w-16 text-right text-xs font-semibold text-[var(--text-primary)]">
                {money(item.purchaseCount * unitPrice)}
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
</div>

</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/concrete-calculator"
  title="Concrete Volume & Bags Calculator"
  marketStandard={market}
  theme={regionStore.theme}
/>
