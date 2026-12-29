<script lang="ts">
  import { onMount } from "svelte";
  import {
    ArrowRight,
    Check,
    Copy,
    FileDown,
    FolderPlus,
  } from "@lucide/svelte";
  import type {
    CabinetBoxInput,
    CabinetHingeStyle,
    CabinetJoinery,
    CabinetStyle,
    MarketStandard,
  } from "@kerfkit/core";
  import {
    CABINET_BOX_PRESETS,
    cabinetFrontGeometry, computeCabinetBox, compareCabinetBatch,
    createDefaultCabinetBoxInput,
    formatLinear,
    formatMm,
    generatePanelCutDxf,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { trackFunnelEvent } from "../../lib/analytics";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";
  import CabinetPlans from "./CabinetPlans.svelte";
  import CabinetBox3D from "./CabinetBox3D.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<CabinetBoxInput>(createDefaultCabinetBoxInput("us", "imperial_frac"));
  let diagramTab = $state<"2d-blueprint" | "3d-cabinet">("3d-cabinet");
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let csvCopied = $state(false);
  let addedMessage = $state<string | null>(null);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);
  const presets = $derived(CABINET_BOX_PRESETS[market]);

  const effectiveInput = $derived<CabinetBoxInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeCabinetBox(effectiveInput));
  const front = $derived(cabinetFrontGeometry(result.input));
  function kitchenPreset() {
    input = { ...createDefaultCabinetBoxInput(market, unitSystem), ...presets.find(p => p.patch.style === "base_cabinet")?.patch,
      frontMode: "hinged", overlapMm: market === "us" ? 25.4 : 25, trackDeductionMm: market === "us" ? 12.7 : 12 };
  }
  let batchSize = $state<1 | 2 | 3 | 4>(2);
  const single = $derived(compareCabinetBatch(result, 1));
  const batch = $derived(compareCabinetBatch(result, batchSize));

  // Scaled orthographic front + side SVG elevation geometry
  const elevationSvg = $derived.by(() => {
    const W = Math.max(300, result.input.widthMm);
    const H = Math.max(300, result.input.heightMm);
    const D = Math.max(150, result.input.depthMm);
    const gapMm = Math.max(320, Math.round(W * 0.42));
    const totalW = W + gapMm + D;
    const scale = Math.min(430 / totalW, 170 / H);
    const drawW = W * scale;
    const drawH = H * scale;
    const drawD = D * scale;
    const gap = gapMm * scale;
    const ox = (540 - (drawW + gap + drawD)) / 2;
    const oy = (210 - drawH) / 2 + 6;
    const tPx = Math.max(2.5, result.input.materialThicknessMm * scale);
    const kickPx = result.input.toeKickHeightMm * scale;
    const dividers = Math.max(0, Math.min(3, Math.round(result.input.dividerCount)));
    const bayCount = dividers + 1;
    const innerTopY = oy + tPx;
    const innerBotY = oy + drawH - kickPx - tPx;
    const innerH = Math.max(10, innerBotY - innerTopY);
    const shelfCount = Math.max(0, Math.min(10, Math.round(result.input.shelfCount)));

    const shelfYs: number[] = [];
    for (let i = 1; i <= shelfCount; i++) {
      shelfYs.push(innerTopY + (innerH * i) / (shelfCount + 1));
    }

    const dividerXs: number[] = [];
    const innerW = Math.max(20, drawW - 2 * tPx);
    for (let d = 1; d <= dividers; d++) {
      dividerXs.push(ox + tPx + (innerW * d) / bayCount);
    }

    const doorCount = result.input.includeDoors ? Math.max(1, Math.min(4, Math.round(result.input.doorCount))) : 0;
    const doorSplitXs: number[] = [];
    for (let k = 1; k < doorCount; k++) {
      if (front.sliding) doorSplitXs.push(ox + (W - front.overlap)*scale/2, ox + (W + front.overlap)*scale/2);
      else doorSplitXs.push(ox + (drawW * k) / doorCount);
    }

    return {
      ox,
      oy,
      drawW,
      drawH,
      drawD,
      sideX: ox + drawW + gap,
      tPx,
      kickPx,
      innerTopY,
      innerBotY,
      shelfYs,
      dividerXs,
      doorCount,
      doorSplitXs,
    };
  });

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      ...p.patch, frontMode: "hinged",
    };
  }

  async function copyCutListCsv() {
    const header = "Label,Width,Length,Qty,Edge Banding";
    const rows = result.allParts.map((p) => {
      const w = formatMm(p.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" });
      const h = formatMm(p.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" });
      const edge = p.edgeBanding === "all_four" ? "4 sides" : p.edgeBanding === "two_long" ? "2 long" : "None";
      return `${p.label}, ${w}, ${h}, ${p.quantity}, ${edge}`;
    });
    await navigator.clipboard.writeText([header, ...rows].join("\n"));
    csvCopied = true;
    setTimeout(() => (csvCopied = false), 2200);
  }

  function handleExportDxf() {
    const units = unitSystem === "metric" ? "mm" : "in";
    const dxfContent = generatePanelCutDxf(result.carcassNesting, {
      units,
      includeOffcuts: true,
      includeLabels: true,
    });
    const blob = new Blob([dxfContent], { type: "application/dxf;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rookberry-cabinet-${input.style}-${units}.dxf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    trackFunnelEvent("quote_exported", { tool: "cabinet-box", market, format: `dxf-${units}` });
  }

  async function handleAddToProject() {
    const sheetCount = result.carcassNesting.totalSheets;
    const unitPrice = 0;
    const items = [
      {
        name: `Cabinet Carcass Sheet (${result.stockPresetLabel})`,
        category: "Cabinetry & Sheet Goods",
        purchaseCount: sheetCount,
        purchaseUnitLabel: sheetCount === 1 ? "sheet" : "sheets",
        packSizeLabel: `${result.totalCarcassPieces} parts nested (${result.carcassNesting.wastePercent}% waste)`,
        exactLabel: `${sheetCount} ${sheetCount === 1 ? "sheet" : "sheets"}`,
        unitPrice,
      },
    ];
    if (result.backParts.length > 0) {
      items.push({
        name: `Cabinet Back Panel Sheet (${unitSystem === "metric" ? "6 mm" : '1/4"'} Ply/HDF)`,
        category: "Cabinetry & Sheet Goods",
        purchaseCount: 1,
        purchaseUnitLabel: "sheet",
        packSizeLabel: result.backParts[0]!.label,
        exactLabel: `${formatMm(result.backParts[0]!.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(result.backParts[0]!.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
        unitPrice: 0,
      });
    }
    for (const hw of result.hardwareMaterials) {
      items.push({
        name: hw.name,
        category: hw.category,
        purchaseCount: hw.purchaseCount,
        purchaseUnitLabel: hw.purchaseUnitLabel,
        packSizeLabel: hw.packSizeLabel,
        exactLabel: hw.exactQtyLabel,
        unitPrice: hw.defaultUnitPrice,
      });
    }
    const { totalCount, persisted } = await addItemsToActiveProject(market, "sheet-cut", items);
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = `Added ${items.length} items`;
      trackFunnelEvent("bom_added", { tool: "cabinet-box", market });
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
    lastMarketSynced = regionStore.marketStandard;
    kitchenPreset();
    trackFunnelEvent("tool_open", { tool: "cabinet-box", market: regionStore.marketStandard });
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultCabinetBoxInput(currentMarket, regionStore.unitSystem);
    }
  });

  const STYLES: Array<{ id: CabinetStyle; label: string }> = [
    { id: "bookshelf", label: "Bookshelf" },
    { id: "base_cabinet", label: "Base Cabinet" },
    { id: "wall_cabinet", label: "Wall Upper" },
    { id: "credenza", label: "Credenza" },
  ];

  const JOINERIES: Array<{ id: CabinetJoinery; label: string }> = [
    { id: "butt", label: "Butt Joint" },
    { id: "dado", label: "Dado Groove" },
    { id: "top_over", label: "Top/Bot Over" },
  ];
</script>

<div class="studio-workbench has-plan">
  <StudioLinks plan />

  <!-- LIVE ORTHOGRAPHIC CABINET BLUEPRINT & 3D VIEWER -->
  <div id="plan" class="studio-canvas space-y-3 p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          {diagramTab === "3d-cabinet" ? "Interactive 3D Cabinet & Joinery Viewer" : "Orthographic Front & Side Elevation"}
        </h3>
        <p class="font-mono-num text-xs text-[var(--text-secondary)]">
          {formatMm(result.input.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} W ×
          {formatMm(result.input.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} H ×
          {formatMm(result.input.depthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} D ·
          {result.totalCarcassPieces} parts → {result.carcassNesting.totalSheets} {result.carcassNesting.totalSheets === 1 ? "sheet" : "sheets"}
        </p>
      </div>
      <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
        <button
          type="button"
          onclick={() => (diagramTab = "2d-blueprint")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '2d-blueprint'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          2D Blueprint
        </button>
        <button
          type="button"
          onclick={() => (diagramTab = "3d-cabinet")}
          class="whitespace-nowrap rounded-full px-3 py-1 transition-colors {diagramTab === '3d-cabinet'
            ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        >
          3D Interactive
        </button>
      </div>
    </div>

    {#if diagramTab === "3d-cabinet"}
      <div class="grid grid-cols-3 gap-1" role="group" aria-label="Cabinet fronts">
        {#each ["Open case", "Hinged", "Sliding"] as label,i}
          <button type="button" class="min-h-11 rounded-xl border text-sm font-semibold aria-pressed:bg-amber-300 aria-pressed:text-black"
            aria-pressed={i === (!input.includeDoors ? 0 : front.sliding ? 2 : 1)}
            onclick={() => { input.includeDoors = i !== 0; input.frontMode = i === 2 ? "sliding" : "hinged"; }}>{label}</button>
        {/each}
      </div>
      <CabinetBox3D input={result.input} />
      {#if input.includeDoors}
        <p class="text-sm">{front.count} × {formatMm(front.width, unitSystem)} × {formatMm(front.height, unitSystem)}
          {#if front.sliding} · {formatMm(front.travel, unitSystem)} slide travel{/if}</p>
      {/if}
    {:else}
    <svg
      viewBox="0 0 540 230"
      class="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)]/85"
      role="img"
      aria-label="Front and side elevation blueprint of the cabinet box cut list"
    >
      <!-- Front Elevation Box -->
      <rect
        x={elevationSvg.ox}
        y={elevationSvg.oy}
        width={elevationSvg.drawW}
        height={elevationSvg.drawH}
        class="fill-[var(--accent-brass-soft)] stroke-[var(--text-primary)]"
        stroke-width="1.6"
      />
      <!-- Interior cavity -->
      <rect
        x={elevationSvg.ox + elevationSvg.tPx}
        y={elevationSvg.innerTopY}
        width={Math.max(4, elevationSvg.drawW - 2 * elevationSvg.tPx)}
        height={Math.max(4, elevationSvg.innerBotY - elevationSvg.innerTopY)}
        class="fill-[var(--bg-surface)] stroke-[var(--border-strong)]"
        stroke-width="0.9"
      />
      <!-- Toe kick band -->
      {#if elevationSvg.kickPx > 1}
        <rect
          x={elevationSvg.ox + elevationSvg.tPx}
          y={elevationSvg.oy + elevationSvg.drawH - elevationSvg.kickPx}
          width={Math.max(4, elevationSvg.drawW - 2 * elevationSvg.tPx)}
          height={elevationSvg.kickPx}
          class="fill-[var(--bg-subtle)] stroke-[var(--border-strong)]"
          stroke-width="0.8"
        />
      {/if}
      <!-- Adjustable shelves -->
      {#each elevationSvg.shelfYs as sy}
        <line
          x1={elevationSvg.ox + elevationSvg.tPx}
          y1={sy}
          x2={elevationSvg.ox + elevationSvg.drawW - elevationSvg.tPx}
          y2={sy}
          class="stroke-[var(--text-primary)]"
          stroke-width={Math.max(1.5, elevationSvg.tPx * 0.75)}
        />
      {/each}
      <!-- Vertical dividers -->
      {#each elevationSvg.dividerXs as dx}
        <line
          x1={dx}
          y1={elevationSvg.innerTopY}
          x2={dx}
          y2={elevationSvg.innerBotY}
          class="stroke-[var(--text-primary)]"
          stroke-width={Math.max(1.8, elevationSvg.tPx * 0.85)}
        />
      {/each}
      <!-- Optional Door Overlay Split Lines -->
      {#if elevationSvg.doorCount > 0}
        <rect
          x={elevationSvg.ox + 2}
          y={elevationSvg.oy + 2}
          width={Math.max(4, elevationSvg.drawW - 4)}
          height={Math.max(4, elevationSvg.drawH - elevationSvg.kickPx - 4)}
          fill="none"
          class="stroke-[var(--accent-brass)]"
          stroke-width="1.3"
          stroke-dasharray="5 3"
        />
        {#each elevationSvg.doorSplitXs as sx}
          <line
            x1={sx}
            y1={elevationSvg.oy + 2}
            x2={sx}
            y2={elevationSvg.oy + elevationSvg.drawH - elevationSvg.kickPx - 2}
            class="stroke-[var(--accent-brass)]"
            stroke-width="1.3"
            stroke-dasharray="5 3"
          />
        {/each}
      {/if}

      <!-- Side Elevation Box -->
      <rect
        x={elevationSvg.sideX}
        y={elevationSvg.oy}
        width={elevationSvg.drawD}
        height={elevationSvg.drawH}
        class="fill-[var(--bg-subtle)] stroke-[var(--text-primary)]"
        stroke-width="1.5"
      />
      {#if elevationSvg.kickPx > 1}
        <line
          x1={elevationSvg.sideX}
          y1={elevationSvg.oy + elevationSvg.drawH - elevationSvg.kickPx}
          x2={elevationSvg.sideX + elevationSvg.drawD}
          y2={elevationSvg.oy + elevationSvg.drawH - elevationSvg.kickPx}
          class="stroke-[var(--border-strong)]"
          stroke-width="1"
          stroke-dasharray="3 2"
        />
      {/if}

      <!-- Dimension Labels -->
      <text
        x={elevationSvg.ox + elevationSvg.drawW / 2}
        y={Math.max(14, elevationSvg.oy - 8)}
        text-anchor="middle"
        class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
      >
        W {formatMm(result.input.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
      </text>
      <text
        x={elevationSvg.sideX + elevationSvg.drawD / 2}
        y={Math.max(14, elevationSvg.oy - 8)}
        text-anchor="middle"
        class="fill-[var(--text-secondary)] font-mono-num text-[11px] font-semibold"
      >
        D {formatMm(result.input.depthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
      </text>
      <text
        x={Math.max(10, elevationSvg.ox - 8)}
        y={elevationSvg.oy + elevationSvg.drawH / 2}
        text-anchor="end"
        class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
      >
        H {formatMm(result.input.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
      </text>
      <text
        x={elevationSvg.ox + elevationSvg.drawW / 2}
        y={222}
        text-anchor="middle"
        class="fill-[var(--text-secondary)] font-mono-num text-[10px]"
      >
        FRONT ELEVATION{elevationSvg.doorCount > 0 ? ` (${elevationSvg.doorCount} DOORS)` : ""}
      </text>
      <text
        x={elevationSvg.sideX + elevationSvg.drawD / 2}
        y={222}
        text-anchor="middle"
        class="fill-[var(--text-secondary)] font-mono-num text-[10px]"
      >
        SIDE
      </text>
    </svg>
    {/if}
  </div>

  <!-- RIGHT CONTROLS -->
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Cabinet box parameters">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Cabinet &amp; Bookshelf Specs</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Enter exterior box dimensions and sheet thickness — every carcass panel, shelf, toe-kick rail, and overlay door updates automatically.
      </p>
    </div>

    <!-- Presets -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Quick Starter Boxes</span>
      <div class="flex flex-wrap gap-1.5">
        {#each presets as p (p.id)}
          <button
            type="button"
            onclick={() => applyPreset(p.id)}
            title={p.desc}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {p.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Cabinet Style -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Cabinet Style</span>
      <div class="grid grid-cols-2 gap-2">
        {#each STYLES as s (s.id)}
          <button
            type="button"
            onclick={() => {
              input.style = s.id;
              if (s.id === "wall_cabinet") input.toeKickHeightMm = 0;
              if (s.id === "base_cabinet" && input.toeKickHeightMm === 0) {
                input.toeKickHeightMm = market === "us" ? 101.6 : 100;
              }
            }}
            class="rounded-xl border px-3 py-2 text-xs font-semibold {input.style === s.id
              ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
              : 'border-[var(--border-structural)] bg-[var(--field)] text-[var(--text-secondary)]'}"
          >
            {s.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Overall Exterior Dimensions -->
    <div class="grid grid-cols-1 gap-3">
      <SmartDimensionInput
        label="Exterior Width"
        bind:valueMm={input.widthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={250}
        maxMm={3000}
      />
      <SmartDimensionInput
        label="Exterior Height"
        bind:valueMm={input.heightMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={250}
        maxMm={2600}
      />
      <SmartDimensionInput
        label="Box Depth"
        bind:valueMm={input.depthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={150}
        maxMm={1000}
      />
      <SmartDimensionInput
        label="Sheet Thickness"
        bind:valueMm={input.materialThicknessMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
        style="inches-only"
        metricUnit="mm"
        minMm={9}
        maxMm={38}
      />
    </div>

    <!-- Joinery -->
    <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Carcass Joinery</span>
      <div class="grid grid-cols-3 gap-1.5">
        {#each JOINERIES as j (j.id)}
          <button
            type="button"
            onclick={() => (input.joinery = j.id)}
            class="rounded-lg border px-2 py-2 text-xs font-semibold {input.joinery === j.id
              ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
              : 'border-[var(--border-structural)] bg-[var(--field)] text-[var(--text-secondary)]'}"
          >
            {j.label}
          </button>
        {/each}
      </div>
      {#if input.joinery === "dado"}
        <SmartDimensionInput
          label="Dado Depth (per side)"
          bind:valueMm={input.dadoDepthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={2}
          maxMm={12}
        />
      {/if}
    </div>

    <!-- Shelves, Dividers, Toe Kick -->
    <div class="grid grid-cols-2 gap-3 border-t border-[var(--border-structural)] pt-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Shelves / Bay
        <input
          type="number"
          min={0}
          max={10}
          bind:value={input.shelfCount}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Center Dividers
        <input
          type="number"
          min={0}
          max={3}
          bind:value={input.dividerCount}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <SmartDimensionInput
      label="Toe Kick Height (0 = none)"
      bind:valueMm={input.toeKickHeightMm}
      {unitSystem}
      defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
      style="inches-only"
      metricUnit="mm"
      minMm={0}
      maxMm={300}
    />

    <!-- Back Panel & Overlay Doors -->
    <div class="space-y-3 border-t border-[var(--border-structural)] pt-3">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Back Panel ({unitSystem === "metric" ? "6 mm" : '1/4"'} Ply / HDF)
        <select
          bind:value={input.backStyle}
          class="field-input px-3 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="inset_rabbet">Inset in Rabbet (recessed back)</option>
          <option value="overlay">Flush Rear Overlay (nailed/screwed)</option>
          <option value="none">No Back Panel (open pass-through)</option>
        </select>
      </label>

      <div class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--field)] p-3">
        <label class="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <span class="inline-flex items-center gap-2">
            <input type="checkbox" bind:checked={input.includeDoors} class="h-4 w-4 accent-[var(--accent-brass)]" />
            Include doors
          </span>
          {#if input.includeDoors && !front.sliding}
            <select
              bind:value={input.doorCount}
              aria-label="Number of doors"
              class="field-input !min-h-[34px] px-2 py-0.5 text-xs"
            >
              <option value={1}>1 door</option>
              <option value={2}>2 doors</option>
              <option value={3}>3 doors</option>
              <option value={4}>4 doors</option>
            </select>
          {/if}
        </label>

        <label class="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input type="checkbox" bind:checked={input.lockGrainOnExterior} class="accent-[var(--accent-brass)]" />
          Lock wood grain on exterior sides &amp; doors
        </label>

        {#if front.sliding}
          <SmartDimensionInput label="Panel overlap" valueMm={input.overlapMm ?? 25} onchange={v => input.overlapMm = v} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={5} maxMm={80}/>
          <SmartDimensionInput label="Total track height deduction" valueMm={input.trackDeductionMm ?? 12} onchange={v => input.trackDeductionMm = v} {unitSystem} defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={0} maxMm={60}/>
          <p>Two external tracks. Use the overlap and total height deduction from your hardware kit. Check thickness, load and pull clearance before cutting.</p>
        {:else if input.includeDoors}
          <label class="flex flex-col gap-1 pt-1 text-xs font-medium text-[var(--text-secondary)]">
            35 mm Euro Hinge Hardware
            <select
              value={input.hingeStyle ?? "soft_close"}
              onchange={(e) => (input.hingeStyle = (e.currentTarget as HTMLSelectElement).value as CabinetHingeStyle)}
              class="field-input !min-h-[36px] px-2.5 py-1 text-xs text-[var(--text-primary)]"
            >
              <option value="soft_close">Soft-Close Integrated Damper Hinges</option>
              <option value="standard">Standard European Cup Hinges</option>
            </select>
          </label>
        {/if}
      </div>
    </div>
  </section>

  <!-- LEFT ESTIMATE & GENERATED CUT LIST -->
  <section id="estimate" class="studio-output room-estimate space-y-6" aria-label="Generated cabinet cut list">
    <section aria-label="Cabinet plywood comparison" class="space-y-3 rounded-xl border border-[var(--border-structural)] p-3 text-xs">
      <h3 class="text-sm font-bold">Plywood for matching cabinets</h3>
      <p>Compare a shared cut list with cutting each unit separately. The standard estimate and exports below cover one unit.</p>
      <div class="flex flex-wrap gap-2">
        {#each [1, 2, 3, 4] as count}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 font-semibold aria-pressed:bg-[var(--accent-blueprint)] aria-pressed:text-[var(--accent-blueprint-fg)]"
            aria-pressed={batchSize === count} onclick={() => batchSize = count as typeof batchSize}>
            {count} {count === 1 ? "unit" : "units"}
          </button>
        {/each}
      </div>
      {#if batch.incomplete}
        <p>Some parts do not fit. Adjust the cabinet dimensions before ordering.</p>
      {:else}
        <div class="space-y-1" aria-live="polite">
          <strong>{result.totalCarcassPieces * batchSize} main parts · {batch.mainSheets} sheets together vs {batch.separate} separately</strong>
          <p>Thin backs · {batch.backSheets} additional sheets</p>
          <p>Edge banding · {formatLinear(batch.bandingM, unitSystem)} net · {batch.rolls} rolls of {formatLinear(result.hardware.edgeBandingRollLengthM, unitSystem)} with 15% extra</p>
        </div>
        <div class="flex flex-wrap gap-3 font-semibold underline">
          <a href={batch.mainHref}>Open combined cut list</a>
          {#if batch.backHref}<a href={batch.backHref}>Open thin backs separately</a>{/if}
        </div>
      {/if}
    </section>
    <div class="surface-card space-y-4">
      <div class="studio-total">
        <div>
          <span class="font-mono-num text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Carcass Sheet Estimate ({result.stockPresetLabel})
          </span>
          <div class="text-3xl font-bold font-mono-num">
            {result.carcassNesting.totalSheets} {result.carcassNesting.totalSheets === 1 ? "sheet" : "sheets"}
          </div>
          <p class="font-mono-num text-xs text-[var(--text-secondary)]">
            {result.totalCarcassPieces} carcass pieces · {result.carcassNesting.wastePercent}% nested waste · Edge banding: {formatLinear(result.totalEdgeBandingMeters, unitSystem)}
          </p>
        </div>
      </div>

      {#if result.backOptimizerHref && result.backParts[0]}
        {@const back = result.backParts[0]}
        <div class="space-y-1 rounded-xl bg-[var(--bg-subtle)] p-3 text-sm">
          <strong>Separate back sheet · {formatMm(result.input.backThicknessMm, unitSystem)} thick</strong>
          <p>Cut {formatMm(back.widthMm, unitSystem)} × {formatMm(back.heightMm, unitSystem)} from the back sheet. Check the sheet size and saw kerf in the optimizer.</p>
          <a class="inline-flex items-center gap-1 py-2 font-semibold underline" href={result.backOptimizerHref}>
            Open back panel cut map <ArrowRight size={15} />
          </a>
        </div>
      {/if}

      <!-- Primary & Secondary Actions -->
      <div class="flex flex-wrap items-center gap-2">
        <a
          href={result.sheetOptimizerHref}
          class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-bold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
        >
          Open carcass cut map ({result.totalCarcassPieces} pieces)
          <ArrowRight class="h-3.5 w-3.5" />
        </a>

        <button
          type="button"
          disabled={!!result.carcassNesting.unplacedParts.length}
          onclick={handleExportDxf}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          CNC DXF ({unitSystem === "metric" ? "mm" : "in"})
        </button>

        <button
          type="button"
          onclick={copyCutListCsv}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          {#if csvCopied}
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            CSV Copied
          {:else}
            <Copy class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Copy Cut List CSV
          {/if}
        </button>

        <button
          type="button"
          disabled={single.incomplete}
          onclick={handleAddToProject}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          {#if addedMessage}
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            {addedMessage}
          {:else}
            <FolderPlus class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Add Sheets + Hardware to BOM
          {/if}
        </button>
      </div>
    </div>

    <CabinetPlans box={result} back={single.back} />
    <!-- Generated Parts Table -->
    <div class="surface-card space-y-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h3>Generated Cut List ({formatMm(result.input.materialThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} Carcass)</h3>
        <span class="font-mono-num text-xs text-[var(--text-secondary)]">
          Exact joinery deductions applied
        </span>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="border-b border-[var(--border-structural)] text-[var(--text-secondary)]">
            <tr>
              <th class="whitespace-nowrap py-2 pr-3 font-semibold">Part</th>
              <th class="whitespace-nowrap py-2 pr-3 font-semibold">Width × Length</th>
              <th class="whitespace-nowrap py-2 pr-3 text-center font-semibold">Qty</th>
              <th class="whitespace-nowrap py-2 pr-3 font-semibold">Edge Banding</th>
              <th class="whitespace-nowrap py-2 font-semibold">Joinery Note</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-structural)] text-[var(--text-primary)]">
            {#each result.carcassParts as p (p.id)}
              <tr>
                <td class="py-2.5 pr-3 font-semibold">{p.label}</td>
                <td class="font-mono-num py-2.5 pr-3">
                  {formatMm(p.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(p.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
                </td>
                <td class="font-mono-num py-2.5 pr-3 text-center font-bold">{p.quantity}</td>
                <td class="py-2.5 pr-3 text-[var(--text-secondary)]">
                  {p.edgeBanding === "all_four" ? "4 sides" : p.edgeBanding === "two_long" ? "2 long" : "None"}
                </td>
                <td class="py-2.5 text-[var(--text-secondary)]">{p.formulaNote}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      {#if result.backParts.length > 0}
        <div class="border-t border-[var(--border-structural)] pt-3">
          <div class="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
            Back Panel Sheet ({formatMm(result.input.backThicknessMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} Ply / HDF — cut separately)
          </div>
          {#each result.backParts as bp (bp.id)}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs">
              <span class="font-semibold text-[var(--text-primary)]">{bp.label}</span>
              <span class="font-mono-num text-[var(--text-primary)]">
                {formatMm(bp.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(bp.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · qty {bp.quantity}
              </span>
              <span class="text-[var(--text-secondary)]">{bp.formulaNote}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Hardware & Edge-Banding BOM -->
    <div class="surface-card space-y-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h3>Hardware &amp; Edge-Banding BOM</h3>
        <span class="font-mono-num text-xs font-semibold text-[var(--accent-brass)]">
          Add prices in Projects
        </span>
      </div>
      <div class="divide-y divide-[var(--border-structural)]">
        {#each result.hardwareMaterials as hw (hw.id)}
          <div class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline gap-2">
                <span class="font-mono-num rounded bg-[var(--accent-brass-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-brass)]">
                  {hw.purchaseCount} {hw.purchaseUnitLabel}
                </span>
                <span class="font-semibold text-[var(--text-primary)]">{hw.name}</span>
              </div>
              <p class="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {hw.subtitle} · Exact: <span class="font-mono-num">{hw.exactQtyLabel}</span>
              </p>
            </div>
          </div>
        {/each}
      </div>
    </div>
  </section>

  <StickyEstimateBar
    headline={`${result.carcassNesting.totalSheets} ${result.carcassNesting.totalSheets === 1 ? "sheet" : "sheets"} · ${result.totalCarcassPieces} parts`}
    sublabel={`Edge ${formatLinear(result.totalEdgeBandingMeters, unitSystem)}`}
    onAdd={handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>
