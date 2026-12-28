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
    Share2,
  } from "@lucide/svelte";
  import {
    computePaint,
    createDefaultPaintInput,
    decodeShareState,
    formatArea,
    formatLiquid, MM_PER_FOOT, SQFT_PER_M2, GAL_US_IN_LITERS,
    formatMm,
    PAINT_PRESETS,
    SCENARIO_LIST,
    type MarketStandard,
    type PaintCalculatorInput,
    type PaintSheen,
    type PrimerType,
    type ScenarioId,
    type SurfaceTexture,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadPaintPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import PaintRoom3D from "./PaintRoom3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<PaintCalculatorInput>(createDefaultPaintInput("us"));
  let diagramTab = $state<"2d-plan" | "3d-room">("2d-plan");
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(PAINT_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<PaintCalculatorInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computePaint(effectiveInput));

  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));

  const coatOptions = $derived(([1, 2, 3] as const).map(coats => ({
    coats, liters: computePaint({ ...effectiveInput, coats }).wallPaintLiters,
  })));
  const coverageFactor = SQFT_PER_M2 * GAL_US_IN_LITERS;
  function loadRoom(length: number, width: number) {
    input = { ...input, measuredRoom: undefined, roomLengthMm: length * MM_PER_FOOT,
      roomWidthMm: width * MM_PER_FOOT, wallHeightMm: 8 * MM_PER_FOOT,
      doorCount: 0, windowCount: 0, includeCeiling: false, accentWall: false, includeTrimPaint: false,
      coats: 2, surfaceTexture: "smooth", finishCoverageM2PerL: 350 / coverageFactor };
  }

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      roomLengthMm: p.roomLengthMm,
      roomWidthMm: p.roomWidthMm,
      wallHeightMm: p.wallHeightMm,
      doorCount: p.doorCount,
      windowCount: p.windowCount,
    };
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, customPrices: Object.keys(customPrices).length > 0 ? customPrices : undefined });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    await downloadPaintPdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "paint",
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
      const decoded = decodeShareState<{ v: 1; input: PaintCalculatorInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultPaintInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultPaintInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
  const wallPanels = $derived.by(() => {
    const L = Math.max(800, input.roomLengthMm);
    const W = Math.max(800, input.roomWidthMm);
    const totalPerim = 2 * (L + W);
    const svgW = 540;
    const gap = 8;
    const usableW = svgW - gap * 3;
    const defs = [
      { id: "north", label: input.accentWall ? "Accent Wall" : "North Wall", lenMm: L, accent: input.accentWall },
      { id: "east", label: "East Wall", lenMm: W, accent: false },
      { id: "south", label: "South Wall", lenMm: L, accent: false },
      { id: "west", label: "West Wall", lenMm: W, accent: false },
    ];
    let cursorX = 20;
    return defs.map((d) => {
      const w = (d.lenMm / totalPerim) * usableW;
      const x = cursorX;
      cursorX += w + gap;
      return { ...d, x, w };
    });
  });
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <!-- Unfolded Room Surface Elevation Blueprint or 3D Paint Room -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Compare wall paint">
      <h3 class="font-semibold">Paint by room size</h3>
      {#if market === "us"}
        <p class="text-xs">Load four smooth 8 ft walls, two coats, no openings or ceiling. Primer is separate.</p>
        <div class="flex flex-wrap gap-2">
          {#each [[10,12],[12,14],[20,20]] as size}
            <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadRoom(size[0]!, size[1]!)}>{size[0]}×{size[1]} ft</button>
          {/each}
        </div>
      {/if}
      <p class="text-xs">Finish coverage per coat · {market === "us" ? Math.round(result.input.finishCoverageM2PerL! * coverageFactor) + " sq ft/gal" : result.input.finishCoverageM2PerL!.toFixed(1) + " m²/L"}</p>
      <div class="flex flex-wrap gap-2">
        {#each (market === "us" ? [300,350,400] : [8,10,12]) as coverage}
          {@const rate = market === "us" ? coverage / coverageFactor : coverage}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={Math.abs(result.input.finishCoverageM2PerL! - rate) < 0.001}
            onclick={() => input.finishCoverageM2PerL = rate}>{coverage} {market === "us" ? "sq ft/gal" : "m²/L"}</button>
        {/each}
        <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => input.finishCoverageM2PerL = undefined}>Default</button>
      </div>
      <p class="text-xs">Main walls · {formatArea(result.netWallAreaM2 - result.accentWallAreaM2, unitSystem)} · includes {input.scenario} waste</p>
      <div class="grid grid-cols-3 gap-1" aria-live="polite">
        {#each coatOptions as option}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" aria-pressed={option.coats === input.coats} onclick={() => input.coats = option.coats}>
            {option.coats} {option.coats === 1 ? "coat" : "coats"}<strong class="block">{formatLiquid(option.liters, market)}</strong>
          </button>
        {/each}
      </div>
      <p class="text-xs">Buy {result.wallPaintPlan.displayName} for the main walls. Accent and ceiling paint are counted separately.</p>
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-room" ? "3D Painted Room & Accent Wall Preview" : "Unfolded Room Elevation & Paint Zones"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          Walls {formatArea(result.netWallAreaM2, unitSystem)}
          {#if input.accentWall} · Accent {formatArea(result.accentWallAreaM2, unitSystem)}{/if}
          {#if input.includeCeiling} · Ceiling {formatArea(result.ceilingAreaM2, unitSystem)}{/if}
        </p>
      </div>
      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          onclick={() => (diagramTab = "2d-plan")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-plan'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Room Plan
        </button>
        <button
          type="button"
          onclick={() => (diagramTab = "3d-room")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '3d-room'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          3D Room
        </button>
      </div>
    </div>

    {#if diagramTab === "3d-room"}
      <PaintRoom3D
        roomLengthMm={result.input.roomLengthMm}
        roomWidthMm={result.input.roomWidthMm}
        wallHeightMm={result.input.wallHeightMm}
        includeCeiling={result.input.includeCeiling}
        accentWall={result.input.accentWall}
        doorCount={result.input.doorCount}
        windowCount={result.input.windowCount}
      />
    {:else}
      <svg
        viewBox="0 0 580 215"
        class="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/75"
        role="img"
        aria-label="Unfolded 4-wall room elevation showing paintable surfaces, openings, and optional ceiling"
      >
      {#if input.includeCeiling}
        <rect
          x="20"
          y="14"
          width="540"
          height="32"
          rx="4"
          class="fill-[var(--control)] stroke-[var(--border-strong)]"
          stroke-width="1.2"
          stroke-dasharray="5 3"
        />
        <text x="290" y="34" text-anchor="middle" class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold">
          CEILING · {formatArea(result.ceilingAreaM2, unitSystem)} ({formatMm(input.roomLengthMm, unitSystem)} × {formatMm(input.roomWidthMm, unitSystem)})
        </text>
      {/if}

      {#each wallPanels as wall, idx (wall.id)}
        {@const wallTop = input.includeCeiling ? 58 : 34}
        {@const wallH = input.includeCeiling ? 116 : 138}
        {@const doorsHere = Math.floor(input.doorCount / 4) + (idx < input.doorCount % 4 ? 1 : 0)}
        {@const winsHere = Math.floor(input.windowCount / 4) + (idx < input.windowCount % 4 ? 1 : 0)}
        <g>
          <rect
            x={wall.x}
            y={wallTop}
            width={wall.w}
            height={wallH}
            rx="3"
            class={wall.accent
              ? "fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]"
              : "fill-[var(--field)] stroke-[var(--border-strong)]"}
            stroke-width={wall.accent ? "2" : "1.25"}
          />
          <text
            x={wall.x + wall.w / 2}
            y={wallTop + 17}
            text-anchor="middle"
            class="fill-[var(--text-primary)] text-[10px] font-semibold"
          >
            {wall.label}
          </text>
          <text
            x={wall.x + wall.w / 2}
            y={wallTop + wallH + 16}
            text-anchor="middle"
            class="fill-[var(--text-secondary)] font-mono-num text-[10px]"
          >
            {formatMm(wall.lenMm, unitSystem)}
          </text>

          {#each Array(Math.min(doorsHere, 2)) as _, dIdx}
            {@const dw = Math.min(24, wall.w * 0.24)}
            {@const dh = wallH * 0.62}
            <rect
              x={wall.x + 8 + dIdx * (dw + 6)}
              y={wallTop + wallH - dh}
              width={dw}
              height={dh}
              rx="1.5"
              class="fill-[var(--pour-stage)] stroke-[var(--border-strong)]"
              stroke-width="1"
            />
          {/each}

          {#each Array(Math.min(winsHere, 2)) as _, wIdx}
            {@const ww = Math.min(28, wall.w * 0.28)}
            {@const wh = wallH * 0.34}
            <rect
              x={wall.x + wall.w - 8 - ww - wIdx * (ww + 6)}
              y={wallTop + wallH * 0.26}
              width={ww}
              height={wh}
              rx="1.5"
              class="fill-[#dbeafe]/65 stroke-[var(--border-strong)] dark:fill-[#1e3a5f]/55"
              stroke-width="1"
            />
          {/each}
        </g>
      {/each}

      <text x="20" y="206" class="fill-[var(--text-secondary)] font-mono-num text-[10px]">
        Height: {formatMm(input.wallHeightMm, unitSystem)} · {input.doorCount} {input.doorCount === 1 ? "door" : "doors"} · {input.windowCount} {input.windowCount === 1 ? "window" : "windows"}
      </text>
      <text x="560" y="206" text-anchor="end" class="fill-[var(--accent-brass)] font-mono-num text-[10px] font-semibold">
        {result.wallPaintPlan.displayName}
      </text>
    </svg>
    {/if}
  </div>

  <section id="dimensions" class="studio-controls space-y-5" aria-label="Paint inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Room Surfaces &amp; Coats</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Matches optimal real-store cans (qt / gal / 5-gal or 1 L / 2.5 L / 5 L / 10 L) without waste.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Room Presets</span>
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
      <SmartDimensionInput label="Length" bind:valueMm={input.roomLengthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={800} maxMm={30000} />
      <SmartDimensionInput label="Width" bind:valueMm={input.roomWidthMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={800} maxMm={30000} />
      <SmartDimensionInput label="Height" bind:valueMm={input.wallHeightMm} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={1500} maxMm={6000} />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Doors
        <input type="number" min={0} max={10} bind:value={input.doorCount} class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Windows
        <input type="number" min={0} max={15} bind:value={input.windowCount} class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Paint Coats
        <select bind:value={input.coats} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value={1}>1 Coat (Refresh)</option>
          <option value={2}>2 Coats (Standard)</option>
          <option value={3}>3 Coats (Dark-to-Light)</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Wall Texture
        <select bind:value={input.surfaceTexture} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value="smooth">Smooth Drywall</option>
          <option value="textured">Orange Peel / Textured (+15%)</option>
          <option value="porous">Raw Plaster / Masonry (+30%)</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Wall Sheen
        <select
          value={input.sheen ?? "eggshell"}
          onchange={(e) => (input.sheen = (e.currentTarget as HTMLSelectElement).value as PaintSheen)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="matte">Matte / Flat</option>
          <option value="eggshell">Eggshell (Walls Standard)</option>
          <option value="satin">Satin (Washable)</option>
          <option value="semi-gloss">Semi-Gloss (Bath / Kitchen)</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Primer Formula
        <select
          value={input.primerType ?? "pva_drywall"}
          onchange={(e) => (input.primerType = (e.currentTarget as HTMLSelectElement).value as PrimerType)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="pva_drywall">PVA New Drywall Sealer</option>
          <option value="stain_blocking">Stain-Blocking Shellac</option>
          <option value="bonding">High-Grip Bonding Primer</option>
        </select>
      </label>
    </div>

    <div class="flex flex-wrap gap-4 text-xs font-medium text-[var(--text-primary)]">
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeCeiling} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Paint Ceiling (2 coats)
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.accentWall} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Separate Accent Wall
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includePrimer} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Add Primer Coat
      </label>
      <label class="inline-flex items-center gap-2">
        <input
          type="checkbox"
          checked={input.includeTrimPaint ?? false}
          onchange={(e) => (input.includeTrimPaint = (e.currentTarget as HTMLInputElement).checked)}
          class="h-4 w-4 accent-[var(--accent-blueprint)]"
        />
        Doors &amp; Trim Enamel
      </label>
      <label class="inline-flex items-center gap-2">
        <input type="checkbox" bind:checked={input.includeSupplies} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
        Tape &amp; Roller Kit
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Paint estimate">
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
          <div class="text-xs font-medium text-[var(--text-secondary)]">
            Main Wall Paint ({input.coats} coats)
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.wallPaintPlan.displayName}
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Exact: {formatLiquid(result.wallPaintLiters, market)} · Net walls: {formatArea(result.netWallAreaM2, unitSystem)} · {pricing.label}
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

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Paint Cans &amp; Supplies List</h3>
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
    headline={result.wallPaintPlan.displayName}
    sublabel={`${pricing.label} · ${input.coats} ${input.coats === 1 ? "coat" : "coats"}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/paint-calculator"
  title="Paint & Primer Studio"
  marketStandard={market}
  theme={regionStore.theme}
/>
