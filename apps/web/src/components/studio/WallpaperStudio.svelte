<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import { priceSummary, lineAmount, editPrice } from "../../lib/pricing";
  import { onMount } from "svelte";
  import {
    AlertTriangle,
    Check,
    FolderPlus,
    Share2,
  } from "@lucide/svelte";
  import {
    computeWallpaper,
    createDefaultWallpaperInput,
    decodeShareState,
    formatArea,
    formatMm, MM_PER_INCH, MM_PER_FOOT,
    getWallpaperPresetsForMarket,
    type MarketStandard,
    type WallpaperInput,
    type WallpaperMatchType,
    type WallpaperScopeMode,
    type ScenarioId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { trackFunnelEvent } from "../../lib/analytics";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<WallpaperInput>(createDefaultWallpaperInput("us", "imperial_frac"));
  let roomLabel = $state("Dining Room");
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let addedMessage = $state<string | null>(null);
  let shareCopied = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);
  const presets = $derived(getWallpaperPresetsForMarket(market));

  const effectiveInput = $derived<WallpaperInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeWallpaper(effectiveInput));

  // Wall elevation drop & pattern repeat preview SVG
  const wallSvg = $derived.by(() => {
    // Visualize the main accent/primary wall (or first 4.5 m of wall elevation)
    const wallW = Math.max(1200, result.input.roomLengthMm);
    const wallH = Math.max(1200, result.input.wallHeightMm);
    const scale = Math.min(430 / wallW, 165 / wallH);
    const drawW = wallW * scale;
    const drawH = wallH * scale;
    const ox = (540 - drawW) / 2;
    const oy = (210 - drawH) / 2;
    const dropPx = Math.max(10, result.input.rollWidthMm * scale);
    const repeatPx =
      result.input.matchType !== "free" && result.input.patternRepeatMm > 0
        ? Math.max(12, result.input.patternRepeatMm * scale)
        : 0;

    const drops: Array<{ idx: number; x: number; w: number; motifYs: number[] }> = [];
    let x = ox;
    let idx = 0;
    while (x < ox + drawW - 0.5 && idx < 40) {
      const w = Math.min(dropPx, ox + drawW - x);
      const motifYs: number[] = [];
      if (repeatPx > 0) {
        const offset = result.input.matchType === "half_drop" && idx % 2 === 1 ? repeatPx * 0.5 : 0;
        for (let y = oy + offset + repeatPx * 0.5; y < oy + drawH - 4; y += repeatPx) {
          motifYs.push(y);
        }
      }
      drops.push({ idx: idx + 1, x, w, motifYs });
      x += dropPx;
      idx += 1;
    }

    return { ox, oy, drawW, drawH, drops, repeatPx };
  });

  function accentExample() {
    selectPreset("us-double");
    input = { ...input, mode: "accent_wall", roomLengthMm: 12 * MM_PER_FOOT, wallHeightMm: 8 * MM_PER_FOOT,
      matchType: "straight", patternRepeatMm: 20 * MM_PER_INCH, trimAllowanceMm: 4 * MM_PER_INCH,
      doorCount: 0, windowCount: 0 };
  }

  function selectPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      presetId: p.id,
      rollWidthMm: p.rollWidthMm,
      rollLengthMm: p.rollLengthMm,
    };
  }

  async function handleAddToBom() {
    const cleanRoom = roomLabel.trim() || "Wallpaper";
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "wallpaper",
      result.materials.map((m) => ({
        room: cleanRoom,
        name: m.name,
        category: m.category,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        exactLabel: m.exactQtyLabel,
        unitPrice: customPrices[m.id] ?? 0,
        priceEntered: customPrices[m.id] != null,
      })),
    );
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = `Added ${result.materials.length} items (${cleanRoom})`;
      trackFunnelEvent("bom_added", { tool: "wallpaper", market });
    } else {
      addedMessage = "Storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2600);
  }

  async function copyShareUrl() {
    await copyShareStateUrl({ v: 1, input: effectiveInput, roomLabel });
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }
    const token = params.get("s");
    if (token) {
      const decoded = decodeShareState<{ v?: number; input?: Partial<WallpaperInput>; roomLabel?: string }>(token);
      if (decoded?.input) {
        input = { ...createDefaultWallpaperInput(regionStore.marketStandard, regionStore.unitSystem), ...decoded.input };
        if (decoded.roomLabel) roomLabel = decoded.roomLabel;
        lastMarketSynced = regionStore.marketStandard;
        return;
      }
    }
    lastMarketSynced = regionStore.marketStandard;
    input = createDefaultWallpaperInput(regionStore.marketStandard, regionStore.unitSystem);
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultWallpaperInput(currentMarket, regionStore.unitSystem);
    }
  });

  const WASTE_OPTIONS: ScenarioId[] = ["tight", "recommended", "safe"];
  let customPrices = $state<Record<string, number>>({});
  const pricing = $derived(priceSummary(result.materials, customPrices, currencySymbol));
  let priceMarket = $state("");
  $effect(() => {
    if (priceMarket !== market) {
      priceMarket = market;
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench">
  {#if !embed}
    <StudioLinks />
  {/if}

  <!-- Left Column: Drop & Pattern Repeat Elevation -->
  <section id="estimate" class="studio-output space-y-5">
      <div class="studio-canvas surface-card overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] px-4 py-3">
          <div>
            <div class="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-brass)]">
              Wall Elevation &amp; Pattern Match Preview
            </div>
            <div class="text-sm font-semibold text-[var(--text-primary)]">
              {result.netDrops} drops total · {result.dropsPerRoll} drops/roll · cut {formatMm(result.dropCutLengthMm, unitSystem)}
            </div>
          </div>
          <div class="font-mono-num text-xs text-[var(--text-secondary)]">
            {formatArea(result.grossWallAreaM2, unitSystem)} gross · {result.usableRollPercent}% roll efficiency
          </div>
        </div>

        <div class="px-4 pt-3">
          <div class="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-secondary)] mb-1">
            <span>Per-roll usable wall yield ({result.usableRollPercent}%)</span>
            <span>Pattern/trim margin: {100 - result.usableRollPercent}%</span>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div class="h-full bg-[var(--accent-brass)] transition-all" style={`width:${result.usableRollPercent}%`}></div>
          </div>
        </div>

        <div class="bg-[var(--bg-subtle)]/40 p-4">
          <svg
            viewBox="0 0 540 220"
            class="h-auto w-full"
            role="img"
            aria-label="Wallpaper drops and pattern repeat diagram"
          >
            <rect
              x={wallSvg.ox}
              y={wallSvg.oy}
              width={wallSvg.drawW}
              height={wallSvg.drawH}
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              stroke-width="2"
            />

            {#each wallSvg.drops as d (d.idx)}
              <rect
                x={d.x}
                y={wallSvg.oy}
                width={d.w}
                height={wallSvg.drawH}
                fill={d.idx % 2 === 0 ? "var(--accent-brass)" : "transparent"}
                fill-opacity={d.idx % 2 === 0 ? "0.06" : "0"}
                stroke="var(--accent-brass)"
                stroke-opacity="0.45"
                stroke-width="0.9"
              />
              {#if d.w > 18}
                <text
                  x={d.x + d.w / 2}
                  y={wallSvg.oy + 12}
                  text-anchor="middle"
                  class="fill-[var(--text-secondary)] font-mono-num text-[8px]"
                >
                  #{d.idx}
                </text>
              {/if}
              {#each d.motifYs as my}
                <polygon
                  points={`${d.x + d.w / 2},${my - 4} ${d.x + d.w / 2 + 4},${my} ${d.x + d.w / 2},${my + 4} ${d.x + d.w / 2 - 4},${my}`}
                  fill="var(--accent-brass)"
                  fill-opacity="0.65"
                />
              {/each}
            {/each}

            <!-- Dimensions -->
            <text
              x={wallSvg.ox + wallSvg.drawW / 2}
              y={wallSvg.oy - 8}
              text-anchor="middle"
              class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
            >
              Primary Wall: {formatMm(result.input.roomLengthMm, unitSystem)}
            </text>
            <text
              x={wallSvg.ox - 10}
              y={wallSvg.oy + wallSvg.drawH / 2}
              text-anchor="end"
              dominant-baseline="middle"
              class="fill-[var(--text-primary)] font-mono-num text-[11px] font-semibold"
            >
              {formatMm(result.input.wallHeightMm, unitSystem)}
            </text>
            <text
              x={wallSvg.ox + wallSvg.drawW / 2}
              y={wallSvg.oy + wallSvg.drawH + 16}
              text-anchor="middle"
              class="fill-[var(--text-secondary)] font-mono-num text-[10px]"
            >
              {result.input.matchType === "half_drop"
                ? "Half-Drop Offset: alternating strips shift by 50% of repeat (alternate 2 rolls to minimize waste)"
                : result.input.matchType === "straight"
                  ? `Straight Match: motifs align horizontally every ${formatMm(result.input.patternRepeatMm, unitSystem)}`
                  : "Free Match: no vertical pattern repeat alignment required"}
            </text>
          </svg>
        </div>

        {#if result.rollTooShortWarning}
          <div class="flex items-start gap-2 border-t border-[var(--border-structural)] bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Drop cut length ({formatMm(result.dropCutLengthMm, unitSystem)}) exceeds a single roll length. Switch to a Double Roll (33 ft / 10.05 m) or commercial bolt.
            </span>
          </div>
        {/if}
      </div>

      <!-- 3-Scenario Cards -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {#each WASTE_OPTIONS as mode}
          {@const sc = result.scenarios[mode]}
          {@const active = result.input.wasteMode === mode}
          <button
            type="button"
            onclick={() => (input.wasteMode = mode)}
            class="surface-card p-3.5 text-left transition-colors {active
              ? 'border-[var(--accent-brass)] ring-1 ring-[var(--accent-brass)]'
              : 'hover:border-[var(--border-strong)]'}"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-[var(--text-primary)]">{sc.label}</span>
              <span class="font-mono-num text-[11px] text-[var(--accent-brass)]">
                {sc.wastePercent === 0 ? "Exact" : `+${sc.wastePercent}%`}
              </span>
            </div>
            <div class="font-mono-num mt-1 text-xl font-bold text-[var(--text-primary)]">
              {sc.purchaseQuantity} <span class="text-xs font-normal text-[var(--text-secondary)]">rolls</span>
            </div>
            <p class="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">{sc.assumption}</p>
          </button>
        {/each}
      </div>

      <!-- Material Schedule & Math Proof -->
      <div class="surface-card p-5 space-y-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-base font-bold text-[var(--text-primary)]">Material Order Schedule</h2>
          <span class="font-mono-num text-sm font-bold text-[var(--accent-brass)]">
            {pricing.label}
          </span>
        </div>

        <div class="divide-y divide-[var(--border-structural)] text-sm">
          {#each result.materials as item (item.id)}
            <div class="flex items-center justify-between gap-3 py-2.5">
              <div class="min-w-0">
                <div class="font-medium text-[var(--text-primary)]">{item.name}</div>
                <div class="font-mono-num text-xs text-[var(--text-secondary)]">
                  {item.exactQtyLabel} · {item.packSizeLabel}
                </div>
              </div>
              <div class="shrink-0 text-right">
                <div class="font-mono-num font-bold text-[var(--text-primary)]">
                  {item.purchaseCount} {item.purchaseUnitLabel}
                </div>
                <div class="font-mono-num text-xs text-[var(--text-secondary)]">
                  <input type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Price"
                  aria-label={`Unit price for ${item.name}`} value={customPrices[item.id] ?? ""}
                  oninput={(e) => customPrices = editPrice(customPrices, item.id, e.currentTarget)}
                  class="field-input font-mono-num w-20 rounded-md px-2 py-1 text-right text-xs" />
                {lineAmount(currencySymbol, item.purchaseCount, customPrices[item.id])}
                </div>
              </div>
            </div>
          {/each}
        </div>

        <details class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3 text-xs">
          <summary class="cursor-pointer font-semibold text-[var(--text-primary)]">
            Math Proof &amp; Drop Yield Audit
          </summary>
          <ol class="mt-2.5 list-decimal space-y-1.5 pl-4 font-mono-num text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {#each result.proofSteps as step}
              <li>{step}</li>
            {/each}
          </ol>
        </details>
      </div>
  </section>

  <!-- Right Column: Controls -->
  <aside id="controls" class="studio-controls space-y-5">
      <div class="border-b border-[var(--border-structural)] pb-4">
        <div class="font-mono-num text-xs uppercase tracking-wider text-[var(--text-secondary)]">
          Wallpaper Rolls ({result.activeScenario.label})
        </div>
        <div class="font-mono-num text-3xl font-bold text-[var(--text-primary)]">
          {result.rollTooShortWarning ? "Longer roll needed" : `${result.rollsToOrder} rolls`}
        </div>
        <div class="font-mono-num text-xs text-[var(--text-secondary)]">
          {result.netDrops} drops · {result.dropsPerRoll} drops/roll · {pricing.label}
        </div>
      </div>

      <div>
        <label for="wp-room-label" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
          Room / Zone Name (for Multi-Room BOM)
        </label>
        <input
          id="wp-room-label"
          type="text"
          bind:value={roomLabel}
          placeholder="e.g. Powder Room, Dining Room"
          class="field-input w-full px-3 py-2 text-sm"
        />
      </div>

      <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Wallpaper cutting plan">
        <h3 class="font-semibold">How many strips per roll?</h3>
        {#if market === "us"}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)]" onclick={accentExample}>Load 12 × 8 ft wall · 20″ repeat</button>
        {/if}
        {#if result.dropsPerRoll}
          <p aria-live="polite"><strong>{result.dropsPerRoll} strips per roll</strong> · {formatMm(result.dropCutLengthMm, unitSystem)} per strip</p>
          <div class="flex h-6 overflow-hidden rounded-md bg-[var(--border-structural)]" aria-hidden="true">
            {#each Array(result.dropsPerRoll) as _, i}
              <span class="border-r border-black/30" style:width={100 * result.dropCutLengthMm / result.input.rollLengthMm + "%"} style:background={i % 2 ? "#cb905c" : "#dfb98b"}></span>
            {/each}
          </div>
          <p class="text-xs">{formatMm(result.leftoverMm, unitSystem)} left after a full batch. Cut {result.lastRollDrops} strips from the final working roll. Keep reserve rolls sealed.</p>
          {#if input.matchType === "half_drop"}<p class="text-xs">Conservative estimate with an extra half repeat per strip. Check alternating starts before cutting.</p>{/if}
        {:else}
          <p>Roll too short for a full drop. Choose a longer roll.</p>
        {/if}
      </section>

      <!-- Scope Toggle -->
      <div class="flex flex-wrap gap-1.5">
        {#each ([["room", "Full 4-Wall Room"], ["accent_wall", "Single Accent Wall"]] as Array<[WallpaperScopeMode, string]>) as [mode, label]}
          <button
            type="button"
            onclick={() => (input.mode = mode)}
            class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.mode === mode
              ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
              : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
          >
            {label}
          </button>
        {/each}
      </div>

      <!-- Roll Preset -->
      <div>
        <label for="wp-preset" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
          Roll Format ({market.toUpperCase()})
        </label>
        <select
          id="wp-preset"
          value={input.presetId}
          onchange={(e) => selectPreset((e.currentTarget as HTMLSelectElement).value)}
          class="field-input w-full px-3 py-2 text-sm"
        >
          {#each presets as p (p.id)}
            <option value={p.id}>{p.label}</option>
          {/each}
        </select>
      </div>

      <SmartDimensionInput label="Total trim per strip" bind:valueMm={input.trimAllowanceMm} {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={0} maxMm={250} />
      <!-- Wall Dimensions -->
      <div class="grid grid-cols-2 gap-3">
        <SmartDimensionInput
          label={input.mode === "accent_wall" ? "Wall Width" : "Room Length"}
          bind:valueMm={input.roomLengthMm}
          {unitSystem}
        />
        {#if input.mode === "room"}
          <SmartDimensionInput
            label="Room Width"
            bind:valueMm={input.roomWidthMm}
            {unitSystem}
          />
        {/if}
        <SmartDimensionInput
          label="Ceiling / Wall Height"
          bind:valueMm={input.wallHeightMm}
          {unitSystem}
        />
      </div>

      <!-- Pattern Match & Repeat -->
      <div class="space-y-3">
        <div class="flex flex-wrap gap-1.5">
          {#each ([
            ["free", "Free Match"],
            ["straight", "Straight Match"],
            ["half_drop", "Half-Drop"],
          ] as Array<[WallpaperMatchType, string]>) as [mt, label]}
            <button
              type="button"
              onclick={() => (input.matchType = mt)}
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold {input.matchType === mt
                ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
                : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
            >
              {label}
            </button>
          {/each}
        </div>

        {#if input.matchType !== "free"}
          <SmartDimensionInput
            label="Pattern Repeat Height" defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={0} maxMm={1500}
            bind:valueMm={input.patternRepeatMm}
            {unitSystem}
          />
        {/if}
      </div>

      <!-- Openings -->
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="wp-doors" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
            Doors
          </label>
          <input
            id="wp-doors"
            type="number"
            min="0"
            max="8"
            bind:value={input.doorCount}
            class="field-input font-mono-num w-full px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label for="wp-windows" class="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
            Windows
          </label>
          <input
            id="wp-windows"
            type="number"
            min="0"
            max="12"
            bind:value={input.windowCount}
            class="field-input font-mono-num w-full px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div class="space-y-2 text-xs">
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includePaste} class="h-4 w-4 rounded" />
          <span>Include wallpaper paste / adhesive</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={input.includePrimer} class="h-4 w-4 rounded" />
          <span>Include acrylic wall sizing / primer</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={input.includeLiningPaper ?? false}
            onchange={(e) => (input.includeLiningPaper = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 rounded"
          />
          <span>Include Grade 1000 wall lining paper</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={input.includeHangKit ?? false}
            onchange={(e) => (input.includeHangKit = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 rounded"
          />
          <span>Include smoother, seam roller &amp; knife kit</span>
        </label>
      </div>

      <!-- Primary Actions -->
      <div class="flex flex-wrap gap-2 pt-2">
        <button
          type="button"
          onclick={handleAddToBom}
          class="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent-blueprint)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-blueprint-fg)] shadow-sm transition hover:bg-[var(--accent-blueprint-hover)]"
        >
          {#if addedMessage}
            <Check class="h-4 w-4" />
            {addedMessage}
          {:else}
            <FolderPlus class="h-4 w-4" />
            Add to Project BOM
          {/if}
        </button>

        <button
          type="button"
          onclick={copyShareUrl}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
        >
          {#if shareCopied}
            <Check class="h-3.5 w-3.5 text-emerald-600" />
            Copied
          {:else}
            <Share2 class="h-3.5 w-3.5" />
            Share
          {/if}
        </button>
      </div>
  </aside>

  <StickyEstimateBar
    headline={result.rollTooShortWarning ? "Longer roll needed" : `${result.rollsToOrder} rolls`}
    sublabel={`${result.netDrops} drops · ${pricing.label}`}
    onAdd={handleAddToBom}
    {addedMessage}
    {embed}
  />
</div>
