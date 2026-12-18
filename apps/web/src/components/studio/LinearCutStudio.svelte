<script lang="ts">
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    AlertTriangle,
    Check,
    Code2,
    FileDown,
    FolderPlus,
    Plus,
    RotateCcw,
    Share2,
    Trash2,
  } from "@lucide/svelte";
  import {
    calculateLinearCutLayout,
    decodeShareState,
    encodeShareState,
    formatLinear,
    formatMm,
    LINEAR_CUT_STARTERS,
    LINEAR_STOCK_PRESETS,
    type LinearCutLayoutResult,
    type LinearCutPartInput,
    type MarketStandard,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject, getDb } from "../../lib/db";
  import { downloadLinearCutPdf } from "../../lib/pdf-export";
  import { runLinearCutAsync } from "../../lib/cut-runner";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  interface SharePayload {
    v: 1;
    market: MarketStandard;
    stockPresetId: string;
    stockLengthMm: number;
    sawKerfMm: number;
    reusableOffcutMm: number;
    parts: LinearCutPartInput[];
  }

  let { embed = false }: { embed?: boolean } = $props();

  let stockPresetId = $state("us-2x4-8");
  let stockLengthMm = $state(2438.4);
  let sawKerfMm = $state(3.175);
  let miterKerfExtraMm = $state(0);
  let reusableOffcutMm = $state(304.8);
  let parts = $state<LinearCutPartInput[]>(
    LINEAR_CUT_STARTERS.us[0]!.parts.map((p) => ({ ...p })),
  );

  let checkedCutIds = $state<Set<string>>(new Set());
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presetsForMarket = $derived(LINEAR_STOCK_PRESETS[market]);
  const startersForMarket = $derived(LINEAR_CUT_STARTERS[market]);

  const activeStockPreset = $derived(
    presetsForMarket.find((p) => p.id === stockPresetId) ?? presetsForMarket[0]!,
  );

  let computeSeq = 0;
  let result = $state<LinearCutLayoutResult>(
    calculateLinearCutLayout({
      stockLengthMm: 2438.4,
      sawKerfMm: 3.175,
      reusableOffcutMm: 304.8,
      parts: LINEAR_CUT_STARTERS.us[0]!.parts.map((p) => ({ ...p })),
    }),
  );

  $effect(() => {
    const inputSnapshot = {
      stockLengthMm,
      sawKerfMm,
      miterKerfExtraMm,
      reusableOffcutMm,
      parts: parts.map((p) => ({
        id: p.id,
        label: p.label,
        lengthMm: p.lengthMm,
        quantity: p.quantity,
      })),
    };
    const seq = ++computeSeq;
    runLinearCutAsync(inputSnapshot)
      .then((next) => {
        if (seq === computeSeq) {
          result = next;
        }
      })
      .catch(() => {
        if (seq === computeSeq) {
          result = calculateLinearCutLayout(inputSnapshot);
        }
      });
  });

  const incomplete = $derived(result.errors.length > 0 || !result.partCount);

  function loadStarter(starterId: string) {
    const starter = startersForMarket.find((s) => s.id === starterId) ?? startersForMarket[0];
    if (!starter) return;
    const preset =
      presetsForMarket.find((p) => p.id === starter.stockPresetId) ?? presetsForMarket[0]!;
    stockPresetId = preset.id;
    stockLengthMm = preset.lengthMm;
    sawKerfMm = preset.kerfMm;
    reusableOffcutMm = preset.reusableOffcutMm;
    parts = starter.parts.map((p) => ({ ...p }));
    checkedCutIds = new Set();
  }

  function selectStockPreset(id: string) {
    stockPresetId = id;
    const preset = presetsForMarket.find((p) => p.id === id);
    if (preset) {
      stockLengthMm = preset.lengthMm;
      sawKerfMm = preset.kerfMm;
      reusableOffcutMm = preset.reusableOffcutMm;
    }
  }

  function addPart() {
    const idx = parts.length + 1;
    parts = [
      ...parts,
      {
        id: `part-${Date.now()}-${idx}`,
        label: `Cut Piece ${idx}`,
        lengthMm: unitSystem === "metric" ? 800 : 609.6,
        quantity: 2,
      },
    ];
  }

  function removePart(id: string) {
    if (parts.length <= 1) return;
    parts = parts.filter((p) => p.id !== id);
  }

  async function toggleCutCheck(pieceId: string) {
    const next = new Set(checkedCutIds);
    if (next.has(pieceId)) next.delete(pieceId);
    else next.add(pieceId);
    checkedCutIds = next;

    const db = getDb();
    if (db) {
      await db.cutProgress.put({
        id: "linear-cut-active",
        checkedIds: [...next],
        updatedAt: Date.now(),
      });
    }
  }

  async function copyShareUrl() {
    const payload: SharePayload = {
      v: 1,
      market,
      stockPresetId,
      stockLengthMm,
      sawKerfMm,
      reusableOffcutMm,
      parts,
    };
    const token = encodeShareState(payload);
    const url = new URL(window.location.href);
    url.searchParams.set("s", token);
    await navigator.clipboard.writeText(url.toString());
    window.history.replaceState({}, "", url.toString());
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    if (incomplete) return;
    await downloadLinearCutPdf({
      result,
      unitSystem,
      paperFormat: regionStore.config.paperFormat,
      stockLabel: activeStockPreset.label,
    });
  }

  async function handleAddToProject() {
    if (incomplete) return;
    const { totalCount } = await addItemsToActiveProject(market, "linear-cut", [
      {
        name: activeStockPreset.label,
        category: "Lumber & Linear Stock",
        purchaseCount: result.stockCount,
        purchaseUnitLabel: result.stockCount === 1 ? "board" : "boards",
        packSizeLabel: formatMm(stockLengthMm, unitSystem),
        exactLabel: `${formatLinear(result.exactLengthM, unitSystem)} net (${result.partCount} cuts)`,
        unitPrice: 0,
      },
    ]);
    regionStore.setBomCount(totalCount);
    addedMessage = "Added to Project BOM";
    setTimeout(() => (addedMessage = null), 2400);
  }

  onMount(async () => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }

    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<SharePayload>(shareParam);
      if (decoded && decoded.v === 1 && Array.isArray(decoded.parts) && decoded.parts.length > 0) {
        hydratedFromShare = true;
        regionStore.applyRegionPreset(decoded.market, false);
        stockPresetId = decoded.stockPresetId;
        stockLengthMm = decoded.stockLengthMm;
        sawKerfMm = decoded.sawKerfMm;
        reusableOffcutMm = decoded.reusableOffcutMm;
        parts = decoded.parts;
        lastMarketSynced = decoded.market;
      }
    }

    if (!hydratedFromShare) {
      lastMarketSynced = regionStore.marketStandard;
      loadStarter(LINEAR_CUT_STARTERS[regionStore.marketStandard][0]!.id);
    }

    const db = getDb();
    if (db) {
      const saved = await db.cutProgress.get("linear-cut-active");
      if (saved?.checkedIds) {
        checkedCutIds = new Set(saved.checkedIds);
      }
    }
  });

  // Update starter defaults when user explicitly switches US / UK / EU region after initial load
  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      loadStarter(LINEAR_CUT_STARTERS[currentMarket][0]!.id);
    }
  });

  const PIECE_PALETTE = [
    "fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]",
    "fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]",
    "fill-[#e3ece6] stroke-[#2b6b4b] dark:fill-[#182720] dark:stroke-[#52b788]",
    "fill-[#ede5dc] stroke-[#7c5838] dark:fill-[#292119] dark:stroke-[#d4a373]",
    "fill-[#e6e7e9] stroke-[#4b5563] dark:fill-[#22252a] dark:stroke-[#9ca3af]",
  ];

  function colorForPart(partId: string): string {
    const idx = Math.max(0, parts.findIndex((p) => p.id === partId));
    return PIECE_PALETTE[idx % PIECE_PALETTE.length]!;
  }
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Cut list inputs">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] pb-3">
      <div>
        <h2 class="text-base font-semibold text-[var(--text-primary)]">Stock & Cut Parts</h2>
        <p class="text-xs text-[var(--text-secondary)]">
          Type fractions like <span class="font-mono-num">8' 4 3/8"</span>, <span class="font-mono-num">48-1/2"</span>, or <span class="font-mono-num">2400mm</span>.
        </p>
      </div>
    </div>

    <!-- Starter Templates -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Quick Starter Projects</span>
      <div class="flex flex-wrap gap-1.5">
        {#each startersForMarket as starter (starter.id)}
          <button
            type="button"
            onclick={() => loadStarter(starter.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {starter.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Stock Configuration -->
    <div class="space-y-3 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-3.5">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Stock Material Preset
        <select
          value={stockPresetId}
          onchange={(e) => selectStockPreset((e.currentTarget as HTMLSelectElement).value)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          {#each presetsForMarket as preset (preset.id)}
            <option value={preset.id}>
              {preset.label} ({preset.actualDimensionsLabel})
            </option>
          {/each}
        </select>
      </label>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SmartDimensionInput
          label="Stock Length"
          bind:valueMm={stockLengthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "ft"}
          minMm={300}
          maxMm={20000}
          metricUnit="mm"
        />
        <SmartDimensionInput
          label="Saw Kerf"
          bind:valueMm={sawKerfMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={0}
          maxMm={25}
        />
        <SmartDimensionInput
          label="Min Reusable Offcut"
          bind:valueMm={reusableOffcutMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={0}
          maxMm={stockLengthMm}
        />
        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Miter Kerf Extra (mm)
          <input
            type="number"
            min={0}
            max={20}
            step="0.5"
            bind:value={miterKerfExtraMm}
            class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
          />
        </label>
      </div>
    </div>

    <!-- Parts Table -->
    <div class="space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-medium text-[var(--text-secondary)]">
          Required Cut Pieces ({parts.length} types, {result.partCount} total cuts)
        </span>
        <button
          type="button"
          onclick={addPart}
          class="inline-flex items-center gap-1 rounded-full bg-[var(--accent-blueprint)] px-3 py-1 text-xs font-semibold text-[var(--accent-blueprint-fg)] hover:bg-[var(--accent-blueprint-hover)]"
        >
          <Plus class="h-3.5 w-3.5" />
          Add piece
        </button>
      </div>

      <div class="space-y-2">
        {#each parts as part, index (part.id)}
          <div class="grid grid-cols-12 items-start gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
            <div class="col-span-12 sm:col-span-5">
              <label class="sr-only" for={`part-label-${part.id}`}>Part name</label>
              <input
                id={`part-label-${part.id}`}
                type="text"
                bind:value={part.label}
                placeholder={`Piece ${index + 1}`}
                class="field-input w-full px-2.5 py-1.5 text-sm"
              />
            </div>

            <div class="col-span-7 sm:col-span-4">
              <SmartDimensionInput
                bind:valueMm={part.lengthMm}
                {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
                style="inches-only"
                metricUnit="mm"
                minMm={10}
                maxMm={20000}
                compact
              />
            </div>

            <div class="col-span-3 sm:col-span-2">
              <label class="sr-only" for={`part-qty-${part.id}`}>Quantity</label>
              <input
                id={`part-qty-${part.id}`}
                type="number"
                min={1}
                max={500}
                bind:value={part.quantity}
                class="field-input font-mono-num w-full px-2 py-1.5 text-center text-sm"
              />
            </div>

            <div class="col-span-2 flex justify-end sm:col-span-1">
              <button
                type="button"
                onclick={() => removePart(part.id)}
                disabled={parts.length <= 1}
                aria-label="Remove piece"
                class="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--status-waste-soft)] hover:text-[var(--status-waste)] disabled:opacity-30"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>
          </div>
        {/each}
      </div>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Optimized cut plan">
    {#if result.errors.length > 0}
      <div class="flex items-start gap-2.5 rounded-xl border border-[var(--status-waste)] bg-[var(--status-waste-soft)] p-3.5 text-sm text-[var(--status-waste)]">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          {#each result.errors as err}
            <p class="font-medium">{err}</p>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Slim KPI Telemetry Strip + Pill Actions -->
    <div class="surface-card space-y-3 p-4">
      <div class="grid grid-cols-2 gap-3 border-b border-[var(--border-structural)] pb-3 sm:grid-cols-4">
        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Boards to Buy</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--accent-brass)]">
            {result.stockCount}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {formatMm(stockLengthMm, unitSystem)} stock
          </div>
        </div>

        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Total Waste</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--text-primary)]">
            {result.wastePercent}%
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {formatLinear(result.offcutLengthM, unitSystem)} offcut
          </div>
        </div>

        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Reusable Offcuts</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--status-reusable)]">
            {result.reusableOffcuts}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            ≥ {formatMm(reusableOffcutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
          </div>
        </div>

        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Net / Purchased</div>
          <div class="font-mono-num mt-0.5 text-lg font-bold text-[var(--text-primary)]">
            {formatLinear(result.exactLengthM, unitSystem)}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            of {formatLinear(result.purchasedLengthM, unitSystem)}
          </div>
        </div>
      </div>

      {#if result.salvageableOffcutList && result.salvageableOffcutList.length > 0}
        <div class="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-structural)] pb-3 text-[11px]">
          <span class="font-semibold text-[var(--text-secondary)]">Salvageable Drops:</span>
          {#each result.salvageableOffcutList.slice(0, 6) as drop (drop.stockIndex)}
            <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-primary)]">
              Stock #{drop.stockIndex}: {formatMm(drop.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
            </span>
          {/each}
        </div>
      {/if}

      <!-- Action Toolbar -->
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={incomplete}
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
          disabled={incomplete}
          onclick={handleExportPdf}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          PDF ({regionStore.config.paperFormat === "letter" ? "US Letter" : "A4"})
        </button>

        <button
          type="button"
          onclick={copyShareUrl}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          {#if shareCopied}
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            Share Link Copied
          {:else}
            <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Share Link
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

        {#if checkedCutIds.size > 0}
          <button
            type="button"
            onclick={async () => {
              checkedCutIds = new Set();
              const db = getDb();
              if (db) await db.cutProgress.delete("linear-cut-active");
            }}
            class="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            Reset cut ticks ({checkedCutIds.size})
          </button>
        {/if}
      </div>
    </div>

    <!-- Interactive SVG Cut Map -->
    <div class="studio-canvas space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">
            Interactive Cut Diagram & Jobsite Checklist
          </h3>
          <p class="text-xs text-[var(--text-secondary)]">
            Click any piece on the board diagram to check it off as you cut on the saw.
          </p>
        </div>
        <div class="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--status-reusable)] bg-[var(--status-reusable-soft)]"></span>
            Reusable offcut
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--status-waste)] bg-[var(--status-waste-soft)]"></span>
            Scrap
          </span>
        </div>
      </div>

      <div class="space-y-3.5">
        {#each result.stock as board (board.index)}
          <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-semibold text-[var(--text-primary)] font-mono-num">
                Board #{board.index}
              </span>
              <span class="font-mono-num text-[var(--text-secondary)]">
                Offcut:
                <strong class={board.reusable ? "text-[var(--status-reusable)]" : "text-[var(--status-waste)]"}>
                  {formatMm(board.offcutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
                </strong>
                {board.reusable ? " (Reusable)" : ""}
              </span>
            </div>

            <svg
              viewBox={`0 0 1000 54`}
              class="h-14 w-full overflow-visible"
              role="img"
              aria-label={`Cutting diagram for stock board ${board.index}`}
            >
              <!-- Base Stock Bar -->
              <rect
                x="0"
                y="4"
                width="1000"
                height="46"
                rx="4"
                class={board.reusable
                  ? "fill-[#dcfce7]/65 stroke-[#166534] dark:fill-[#163b28]/45 dark:stroke-[#4ade80]"
                  : "fill-[#fee2e2]/65 stroke-[#b91c1c] dark:fill-[#3f1d1d]/45 dark:stroke-[#f87171]"}
                stroke-width="1.5"
              />

              {#each board.placements as piece (piece.id)}
                {@const xPct = (piece.xMm / result.input.stockLengthMm) * 1000}
                {@const wPct = Math.max(4, (piece.lengthMm / result.input.stockLengthMm) * 1000)}
                {@const isDone = checkedCutIds.has(piece.id)}
                <g
                  role="button"
                  tabindex="0"
                  onclick={() => toggleCutCheck(piece.id)}
                  onkeydown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleCutCheck(piece.id);
                    }
                  }}
                  class="cursor-pointer transition-opacity {isDone ? 'opacity-45' : 'hover:opacity-90'}"
                >
                  <title>
                    {piece.label}: {formatMm(piece.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} — Click to mark cut
                  </title>
                  <rect
                    x={xPct}
                    y="6"
                    width={wPct}
                    height="42"
                    rx="2.5"
                    stroke-width="1.5"
                    class={colorForPart(piece.partId)}
                  />
                  {#if wPct > 48}
                    <text
                      x={xPct + wPct / 2}
                      y="24"
                      text-anchor="middle"
                      class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
                    >
                      {formatMm(piece.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
                    </text>
                  {/if}
                  {#if wPct > 85}
                    <text
                      x={xPct + wPct / 2}
                      y="40"
                      text-anchor="middle"
                      class="fill-[var(--text-secondary)] text-[10px]"
                    >
                      {isDone ? "✓ Cut" : piece.label.slice(0, 14)}
                    </text>
                  {/if}
                </g>
              {/each}
            </svg>

            <!-- Compact Cut Chips for easy tapping on mobile -->
            <div class="mt-2 flex flex-wrap gap-1.5">
              {#each board.placements as piece (piece.id)}
                {@const isDone = checkedCutIds.has(piece.id)}
                <button
                  type="button"
                  onclick={() => toggleCutCheck(piece.id)}
                  class="font-mono-num inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors {isDone
                    ? 'border-[var(--status-reusable)] bg-[var(--status-reusable-soft)] text-[var(--status-reusable)] line-through'
                    : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]'}"
                >
                  <span>{isDone ? "✓" : "○"}</span>
                  <span>{piece.label}</span>
                  <strong>{formatMm(piece.lengthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}</strong>
                </button>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    </div>
  </section>
  <StickyEstimateBar
    headline={`${result.stockCount} ${result.stockCount === 1 ? "board" : "boards"}`}
    sublabel={`${result.partCount} cuts · ${result.wastePercent}% waste`}
    onAdd={incomplete ? undefined : handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/cut-list-optimizer"
  title="Linear Cut List Optimizer"
  marketStandard={market}
  theme={regionStore.theme}
/>
