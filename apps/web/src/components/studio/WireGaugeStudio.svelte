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
    Zap,
  } from "@lucide/svelte";
  import {
    computeWireGauge,
    createDefaultWireGaugeInput,
    decodeShareState,
    encodeShareState,
    formatLinear,
    SCENARIO_LIST,
    WIRE_CIRCUIT_PRESETS,
    type ConductorMaterial,
    type ElectricalPhase,
    type MarketStandard,
    type ScenarioId,
    type WireGaugeInput,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { downloadWireGaugePdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  let { embed = false }: { embed?: boolean } = $props();

  let input = $state<WireGaugeInput>(createDefaultWireGaugeInput("us"));
  let customPrices = $state<Record<string, number>>({});
  let showMathProof = $state(false);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(WIRE_CIRCUIT_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const effectiveInput = $derived<WireGaugeInput>({
    ...input,
    marketStandard: market,
    unitSystem,
  });

  const result = $derived(computeWireGauge(effectiveInput));

  const estimatedTotalCost = $derived(
    result.materials.reduce((sum, item) => {
      const price = customPrices[item.id] ?? item.defaultUnitPrice;
      return sum + item.purchaseCount * price;
    }, 0),
  );

  const dropBarPercent = $derived(Math.min(100, (result.voltageDropPercent / 6) * 100));
  const dropStatusColor = $derived(
    result.voltageDropPercent <= 3
      ? "var(--status-reusable)"
      : result.voltageDropPercent <= 5
        ? "var(--accent-brass)"
        : "var(--status-waste)",
  );

  const focusedComparisonRows = $derived.by(() => {
    const rows = result.comparisonRows;
    const recIdx = rows.findIndex((r) => r.isRecommended);
    if (recIdx === -1) return rows.slice(-5);
    const start = Math.max(0, recIdx - 2);
    const end = Math.min(rows.length, recIdx + 4);
    return rows.slice(start, end);
  });

  function applyPreset(id: string) {
    const p = presets.find((item) => item.id === id);
    if (!p) return;
    input = {
      ...input,
      voltage: p.voltage,
      phase: p.phase,
      loadAmps: p.loadAmps,
      oneWayLengthMm: p.oneWayLengthMm,
      continuousLoad: p.continuousLoad,
      material: p.material,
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
    if (result.materials.length === 0 || !result.recommendedSize) return;
    await downloadWireGaugePdf({
      result,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddToProject() {
    if (result.materials.length === 0 || !result.recommendedSize) return;
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "wire-gauge",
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
      const decoded = decodeShareState<{ v: 1; input: WireGaugeInput; customPrices?: Record<string, number> }>(shareParam);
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
      input = createDefaultWireGaugeInput(regionStore.marketStandard, regionStore.unitSystem);
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      input = createDefaultWireGaugeInput(currentMarket, regionStore.unitSystem);
      customPrices = {};
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-5" aria-label="Electrical circuit inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Circuit Load &amp; Distance</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Auto-switches between US NEC AWG (75°C) and UK/EU IEC 60228 metric cable sizes.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Circuit Presets</span>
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
        Conductor Material
        <select
          bind:value={input.material}
          onchange={(e) => (input.material = (e.currentTarget as HTMLSelectElement).value as ConductorMaterial)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="copper">Copper (Cu)</option>
          <option value="aluminum">Aluminum (Al)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        System Phase
        <select
          bind:value={input.phase}
          onchange={(e) => (input.phase = (e.currentTarget as HTMLSelectElement).value as ElectricalPhase)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value="single">Single-Phase (2×L·I·ρ/A)</option>
          <option value="three">Three-Phase (√3×L·I·ρ/A)</option>
        </select>
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        System Voltage (V)
        <input
          type="number"
          min={12}
          max={600}
          bind:value={input.voltage}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Load Current (Amps)
        <input
          type="number"
          min={1}
          max={250}
          bind:value={input.loadAmps}
          class="field-input font-mono-num px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SmartDimensionInput
        label="One-Way Wire Run"
        bind:valueMm={input.oneWayLengthMm}
        {unitSystem}
        defaultBareUnit={unitSystem === "metric" ? "m" : "ft"}
        minMm={1000}
        maxMm={500000}
      />

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Max Allowed Drop (%)
        <select bind:value={input.maxDropPercent} class="field-input font-mono-num px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value={2}>2% (Sensitive electronics)</option>
          <option value={3}>3% (NEC / IEC Branch Target)</option>
          <option value={5}>5% (Total Feeder + Branch)</option>
        </select>
      </label>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Conductors in Cable
        <select bind:value={input.conductorCount} class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]">
          <option value={2}>2-Wire (L + N / Hot-Hot)</option>
          <option value={3}>3-Wire (w/ Ground or Red/Blk/Wht)</option>
          <option value={4}>4-Wire (3-Phase / Subpanel Feeder)</option>
        </select>
      </label>

      <div class="flex flex-col justify-center gap-2 pt-2 text-xs font-medium text-[var(--text-primary)]">
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.continuousLoad} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Continuous Load ≥ 3h (+125%)
        </label>
        <label class="inline-flex items-center gap-2">
          <input type="checkbox" bind:checked={input.includeGroundAndHardware} class="h-4 w-4 accent-[var(--accent-blueprint)]" />
          Include Breaker &amp; Staples
        </label>
        <label class="inline-flex items-center gap-2">
          <input
            type="checkbox"
            checked={input.includeConduitAndBoxes ?? false}
            onchange={(e) => (input.includeConduitAndBoxes = (e.currentTarget as HTMLInputElement).checked)}
            class="h-4 w-4 accent-[var(--accent-blueprint)]"
          />
          Include PVC / EMT Conduit Sticks
        </label>
      </div>

      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)] sm:col-span-2">
        Ambient Temperature Rating (Derating: ×{result.tempDeratingFactor})
        <select
          value={input.ambientTempC ?? 30}
          onchange={(e) => (input.ambientTempC = Number((e.currentTarget as HTMLSelectElement).value))}
          class="field-input font-mono-num px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          <option value={30}>≤ 30°C / 86°F (1.00× Standard)</option>
          <option value={35}>35°C / 95°F (0.94× Warm)</option>
          <option value={40}>40°C / 104°F (0.88× Hot Conduit)</option>
          <option value={45}>45°C / 113°F (0.82× Attic / Roof)</option>
          <option value={50}>50°C / 122°F (0.75× Extreme Ambient)</option>
        </select>
      </label>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Wire gauge estimate">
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
            <Zap class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Minimum Conductor Size ({result.governingFactor === "exceeds_table" ? "Exceeds Single-Run Table" : result.governingFactor === "voltage_drop" ? "Voltage-Drop Governed" : "Ampacity Rated"})
          </div>
          <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
            {result.recommendedSize ? result.recommendedSize.shortLabel : "Exceeds Table"}
            <span class="text-base font-semibold text-[var(--text-primary)]">
              · {input.material === "copper" ? "Copper" : "Aluminum"}
            </span>
          </div>
          <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
            Drop: {result.voltageDropVolts}V ({result.voltageDropPercent}%) · Load gets {result.deliveredVoltage}V · Breaker: {result.breakerRatingAmps}A
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            onclick={handleAddToProject}
            disabled={result.materials.length === 0 || !result.recommendedSize}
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
            disabled={result.materials.length === 0 || !result.recommendedSize}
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

      <!-- 2D Circuit Schematic & Voltage Drop Gauge -->
      <div class="blueprint-grid rounded-xl border border-[var(--border-structural)] p-3 sm:p-4">
        <div class="mb-2 flex items-center justify-between text-xs">
          <span class="font-semibold text-[var(--text-primary)]">Circuit Run &amp; Voltage-Drop Meter</span>
          <span class="font-mono-num text-[var(--text-secondary)]">
            Max run @ {input.maxDropPercent}%: {result.maxRecommendedLengthMm > 0 ? formatLinear(result.maxRecommendedLengthMm / 1000, unitSystem) : "Out of table"}
          </span>
        </div>

        <svg viewBox="0 0 640 132" class="w-full" role="img" aria-label="Electrical circuit run and voltage drop meter">
          <!-- Panel box -->
          <rect x="16" y="16" width="110" height="54" rx="6" fill="var(--bg-surface)" stroke="var(--accent-blueprint)" stroke-width="2" />
          <text x="71" y="38" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="700">PANEL</text>
          <text x="71" y="56" text-anchor="middle" fill="var(--text-secondary)" font-size="11" class="font-mono-num">
            {input.voltage}V · {result.breakerRatingAmps}A
          </text>

          <!-- Run line -->
          <line x1="126" y1="43" x2="504" y2="43" stroke={dropStatusColor} stroke-width="4" stroke-dasharray="10 4" />
          <rect x="215" y="16" width="210" height="24" rx="4" fill="var(--bg-surface)" stroke="var(--border-structural)" />
          <text x="320" y="32" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="600" class="font-mono-num">
            {result.recommendedSize?.shortLabel ?? "Oversized"} · {formatLinear(input.oneWayLengthMm / 1000, unitSystem)}
          </text>

          <!-- Load box -->
          <rect x="504" y="16" width="120" height="54" rx="6" fill="var(--bg-surface)" stroke={dropStatusColor} stroke-width="2" />
          <text x="564" y="38" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="700">LOAD ({input.loadAmps}A)</text>
          <text x="564" y="56" text-anchor="middle" fill={dropStatusColor} font-size="11" font-weight="700" class="font-mono-num">
            {result.deliveredVoltage}V (-{result.voltageDropPercent}%)
          </text>

          <!-- Voltage Drop Meter 0%..6% -->
          <rect x="16" y="92" width="608" height="14" rx="7" fill="var(--bg-surface)" stroke="var(--border-structural)" />
          <rect x="16" y="92" width={Math.max(8, (dropBarPercent / 100) * 608)} height="14" rx="7" fill={dropStatusColor} opacity="0.88" />
          <!-- 3% marker -->
          <line x1="320" y1="86" x2="320" y2="112" stroke="var(--accent-blueprint)" stroke-width="2" />
          <text x="320" y="126" text-anchor="middle" fill="var(--text-secondary)" font-size="10" class="font-mono-num">3.0% Branch Limit</text>
          <!-- 5% marker -->
          <line x1="523" y1="86" x2="523" y2="112" stroke="var(--accent-brass)" stroke-width="2" />
          <text x="523" y="126" text-anchor="middle" fill="var(--text-secondary)" font-size="10" class="font-mono-num">5.0% Feeder Max</text>
          <text x="20" y="126" fill="var(--text-secondary)" font-size="10" class="font-mono-num">0%</text>
        </svg>

        {#if result.voltageDropCurve.length >= 2}
          {@const curvePoints = result.voltageDropCurve.map((pt, i) => {
            const x = 36 + (i / (result.voltageDropCurve.length - 1)) * 568;
            const y = 84 - Math.min(72, (pt.dropPercent / 6) * 72);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          }).join(" ")}
          <div class="mt-3 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
            <div class="mb-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span class="font-semibold text-[var(--text-primary)]">Voltage Drop vs Run Distance Curve</span>
              <span class="font-mono-num">0 → {result.voltageDropCurve[result.voltageDropCurve.length - 1]?.lengthM} m</span>
            </div>
            <svg viewBox="0 0 640 96" class="h-20 w-full" role="img" aria-label="Voltage drop vs cable distance curve">
              <line x1="36" y1="48" x2="604" y2="48" stroke="var(--accent-blueprint)" stroke-dasharray="4 3" stroke-opacity="0.55" stroke-width="1.2" />
              <text x="608" y="51" font-size="9" fill="var(--accent-blueprint)" class="font-mono-num">3%</text>
              <line x1="36" y1="24" x2="604" y2="24" stroke="var(--accent-brass)" stroke-dasharray="4 3" stroke-opacity="0.55" stroke-width="1.2" />
              <text x="608" y="27" font-size="9" fill="var(--accent-brass)" class="font-mono-num">5%</text>
              <polyline fill="none" stroke="var(--accent-brass)" stroke-width="2.4" points={curvePoints} />
            </svg>
          </div>
        {/if}

        <!-- Neighbor gauge comparison -->
        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="border-b border-[var(--border-structural)] text-[11px] text-[var(--text-secondary)]">
              <tr>
                <th class="py-1.5 pr-2">Size</th>
                <th class="py-1.5 pr-2">75°C Ampacity</th>
                <th class="py-1.5 pr-2">Volt Drop</th>
                <th class="py-1.5 pr-2">Load Voltage</th>
                <th class="py-1.5">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-structural)]/60 font-mono-num">
              {#each focusedComparisonRows as row (row.sizeId)}
                <tr class={row.isRecommended ? "bg-[var(--accent-blueprint-soft)] font-semibold" : ""}>
                  <td class="py-1.5 pr-2 text-[var(--text-primary)]">{row.label}</td>
                  <td class="py-1.5 pr-2 text-[var(--text-secondary)]">{row.ampacity}A</td>
                  <td class="py-1.5 pr-2 text-[var(--text-secondary)]">{row.voltageDropPercent}% ({row.voltageDropVolts}V)</td>
                  <td class="py-1.5 pr-2 text-[var(--text-secondary)]">{row.deliveredVoltage}V</td>
                  <td class="py-1.5">
                    {#if row.isRecommended}
                      <span class="rounded-full bg-[var(--accent-blueprint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-blueprint-fg)]">Selected</span>
                    {:else if row.meetsAmpacity && row.meetsDrop}
                      <span class="text-[var(--status-reusable)]">Pass</span>
                    {:else if !row.meetsAmpacity}
                      <span class="text-[var(--status-waste)]">Under ampacity</span>
                    {:else}
                      <span class="text-[var(--accent-brass)]">Drop &gt; {input.maxDropPercent}%</span>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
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

    <!-- Shopping List -->
    <div class="surface-card space-y-3 p-4 sm:p-5">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Wire Coils, Breaker &amp; Hardware</h3>
        <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
          Est. {currencySymbol}{estimatedTotalCost.toFixed(0)}
        </span>
      </div>

      <div class="divide-y divide-[var(--border-structural)]">
        {#if result.materials.length === 0}
          <div class="flex items-start gap-2 py-3 text-xs text-[var(--status-waste)]">
            <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
            <span>No standard conductor in table satisfies ampacity and voltage drop. Increase voltage, split load, or engineer parallel conductors; no hardware added.</span>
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
                <input
                  type="number"
                  min={0}
                  step="1"
                  aria-label={`Unit price for ${item.name}`}
                  value={unitPrice}
                  oninput={(e) => {
                    const val = Number((e.currentTarget as HTMLInputElement).value);
                    customPrices = { ...customPrices, [item.id]: Number.isFinite(val) ? val : 0 };
                  }}
                  class="field-input font-mono-num w-16 px-2 py-1 text-right text-xs"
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
    headline={result.recommendedSize ? result.recommendedSize.label : "Exceeds table"}
    sublabel={result.recommendedSize ? `${result.voltageDropPercent.toFixed(1)}% drop · Est. ${currencySymbol}${estimatedTotalCost.toFixed(0)}` : "Consult licensed electrician"}
    onAdd={result.recommendedSize ? handleAddToProject : undefined}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/wire-gauge-calculator"
  title="Wire Gauge & Voltage Drop"
  marketStandard={market}
  theme={regionStore.theme}
/>
