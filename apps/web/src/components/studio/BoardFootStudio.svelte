<script lang="ts">
  import StudioLinks from "./StudioLinks.svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { ArrowRight, Check, FolderPlus, Plus, Trash2 } from "@lucide/svelte";
  import {
    computeBoardFeet,
    computeBoardFootSpeciesWeight,
    encodeShareState,
    formatMm, MM_PER_INCH, MM_PER_FOOT,
    LINEAR_STOCK_PRESETS,
    type LumberGrade,
    type LumberSpecies,
    type MarketStandard,
    type ScenarioId,
  } from "@kerfkit/core";
  import { addItemsToActiveProject } from "../../lib/db";
  import { regionStore } from "../../lib/region.svelte";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  const example = { thicknessMm: 25.4, widthMm: 152.4, lengthMm: 2438.4, count: 10 };
  let rows = $state([{ ...example, id: 1 }]);
  let nextId = 2;
  let selected = $state<ScenarioId>("recommended");
  const invalid = new SvelteSet<string>();
  function reportInvalid(key: string, bad: boolean) {
    if (bad) invalid.add(key);
    else invalid.delete(key);
  }
  const units = $derived(regionStore.unitSystem);
  const symbol = $derived(regionStore.config.currencySymbol);
  let prices = $state<Partial<Record<MarketStandard, number>>>({});
  const rate = $derived(prices[regionStore.marketStandard] ?? 0);
  const result = $derived(invalid.size || !(rate >= 0 && rate <= 100000) ||
    Math.abs(rate * 100 - Math.round(rate * 100)) > 1e-7
      ? null : computeBoardFeet(rows, Math.round(rate * 100)));
  const order = $derived(result?.scenarios.find(s => s.id === selected));
  const bf = (value: number) => value > 0 && value < 0.005 ? "<0.01" :
    value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const examples = [[2,6,8], [2,6,12], [1,6,8]] as const;
  function loadBoard(thickness: number, width: number, feet: number) {
    rows[0] = { id: nextId++, thicknessMm: thickness * MM_PER_INCH, widthMm: width * MM_PER_INCH,
      lengthMm: feet * MM_PER_FOOT, count: 1 };
  }
  const dimensions = [
    { key: "thicknessMm", label: "Thickness" },
    { key: "widthMm", label: "Width" },
    { key: "lengthMm", label: "Length" },
  ] as const;

  let addedMessage = $state<string | null>(null);
  let species = $state<LumberSpecies>("oak");
  let lumberGrade = $state<LumberGrade>("rough_sawn");
  const speciesCalc = $derived(
    order ? computeBoardFootSpeciesWeight(order.bf, species, lumberGrade) : null,
  );

  const cutOptimizerHref = $derived.by(() => {
    if (!result || !order) return "/tools/cut-list-optimizer";
    const market = regionStore.marketStandard;
    const presets = LINEAR_STOCK_PRESETS[market];
    const maxLen = Math.max(...rows.map((r) => r.lengthMm));
    const fittingPreset =
      presets.find((p) => p.lengthMm >= maxLen) ?? presets[presets.length - 1] ?? presets[0]!;
    const stockLengthMm = Math.max(fittingPreset.lengthMm, Math.ceil(maxLen));
    const token = encodeShareState({
      v: 1,
      market,
      stockPresetId: fittingPreset.id,
      stockLengthMm,
      sawKerfMm: fittingPreset.kerfMm,
      reusableOffcutMm: fittingPreset.reusableOffcutMm,
      parts: rows.map((r, idx) => ({
        id: `bf-${idx + 1}`,
        label: `Size ${idx + 1} (${formatMm(r.thicknessMm, units, { style: "inches-only", metricUnit: "mm" })}×${formatMm(r.widthMm, units, { style: "inches-only", metricUnit: "mm" })})`,
        lengthMm: r.lengthMm,
        quantity: order.quantities[idx] ?? r.count,
      })),
    });
    return `/tools/cut-list-optimizer?s=${encodeURIComponent(token)}`;
  });

  async function handleAddToProject() {
    if (!result || !order) return;
    const market = regionStore.marketStandard;
    const items = rows.map((r, idx) => {
      const qty = order.quantities[idx] ?? r.count;
      const bfEach = result.lines[idx]?.bfEach ?? 0;
      const unitPrice = rate > 0 ? Math.round(bfEach * rate * 100) / 100 : 0;
      const dimLabel = `${formatMm(r.thicknessMm, units, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(r.widthMm, units, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(r.lengthMm, units, { style: "feet-inches", metricUnit: "mm" })}`;
      return {
        name: `Lumber Size ${idx + 1} (${dimLabel})`,
        category: "Lumber & Framing",
        purchaseCount: qty,
        purchaseUnitLabel: qty === 1 ? "board" : "boards",
        packSizeLabel: `${bf(bfEach)} BF / board`,
        exactLabel: `${bf(bfEach * qty)} BF (${order.shortLabel})`,
        unitPrice,
        priceEntered: prices[regionStore.marketStandard] != null,
      };
    });
    const { totalCount, persisted } = await addItemsToActiveProject(market, "board-foot", items);
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = "Added to Project BOM";
    } else {
      addedMessage = "Browser storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2400);
  }
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-lg font-bold">Lumber list</h2>
      <button type="button" class="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] px-3 py-2 text-sm font-semibold" onclick={() => rows.push({ ...rows[rows.length - 1]!, id: nextId++, count: 1 })}>
        <Plus size={15} /> Add size
      </button>
    </div>
    <p class="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
      {units === "metric" ? "Bare numbers are millimeters." : "Use inches for thickness and width, feet for length."}
      Use the dimensions your supplier bills. Add units to override the defaults.
    </p>
    <section class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-sm" aria-label="Board foot examples">
      <h3 class="font-semibold">Linear feet to board feet</h3>
      <p class="text-xs">Replace size 1 with one nominal board. Enter measured dimensions for actual volume.</p>
      <div class="flex flex-wrap gap-2">
        {#each examples as [t,w,l]}
          <button type="button" class="rounded-lg border border-[var(--border-structural)] px-3 py-2 text-xs font-semibold hover:bg-[var(--accent-brass-soft)] aria-pressed:bg-[var(--accent-brass-soft)]" onclick={() => loadBoard(t,w,l)}>{t}×{w}×{l} ft</button>
        {/each}
      </div>
      {#if result}
        {@const line = result.lines[0]!}
        <p class="text-xs">Size 1 · {bf(line.thicknessMm / MM_PER_INCH)}″ × {bf(line.widthMm / MM_PER_INCH)}″ × {bf(line.linearFeet)} linear ft ÷ 12 = {bf(line.bfEach * line.count)} BF</p>
        <strong class="block" aria-live="polite">All sizes · {bf(result.netLinearFeet)} linear ft · {bf(result.netBf)} BF before spares</strong>
      {/if}
    </section>
    {#each rows as row, i (row.id)}
      <fieldset class="mt-5 min-w-0 border-t border-[var(--border-structural)] pt-3">
        <legend class="pr-2 text-xs font-semibold">Size {i + 1}</legend>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {#each dimensions as d}
            <SmartDimensionInput label={d.label} bind:valueMm={row[d.key]}
              unitSystem={units} defaultBareUnit={units === "metric" ? "mm" : d.key === "lengthMm" ? "ft" : "in"}
              metricUnit="mm" style={d.key === "lengthMm" ? "feet-inches" : "inches-only"}
              {reportInvalid} />
          {/each}
          <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">Pieces
            <input type="number" min="1" max="100000" step="1" class="field-input w-full px-2.5 py-1.5 font-mono-num text-sm" bind:value={row.count} />
          </label>
        </div>
        <div class="mt-2 flex min-h-8 items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>{#if result}{bf(result.lines[i]!.bfEach)} BF per piece · {bf(result.lines[i]!.bfEach * row.count)} BF net{/if}</span>
          {#if rows.length > 1}
            <button type="button" class="inline-flex items-center gap-1 p-2" aria-label={`Remove size ${i + 1}`} onclick={() => rows.splice(i, 1)}><Trash2 size={14}/> Remove</button>
          {/if}
        </div>
      </fieldset>
    {/each}
    <label class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-structural)] pt-4 text-sm font-semibold">
      Price per board foot ({symbol})
      <input type="number" class="field-input w-28 px-3 py-2 font-mono-num" min="0" max="100000" step="0.01" placeholder="Optional" bind:value={prices[regionStore.marketStandard]} />
    </label>
    <div class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Wood Species (Weight Est.)
        <select bind:value={species} class="field-input px-2.5 py-1.5 text-xs text-[var(--text-primary)]">
          <option value="oak">Red / White Oak (~705 kg/m³)</option>
          <option value="maple">Hard Maple (~710 kg/m³)</option>
          <option value="walnut">Black Walnut (~640 kg/m³)</option>
          <option value="pine">Southern / White Pine (~510 kg/m³)</option>
          <option value="cedar">Western Red Cedar (~370 kg/m³)</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Milling Grade
        <select bind:value={lumberGrade} class="field-input px-2.5 py-1.5 text-xs text-[var(--text-primary)]">
          <option value="rough_sawn">Rough-Sawn (4/4–8/4 Tally)</option>
          <option value="s4s_surfaced">S4S Planed (+15% Planing Allowance)</option>
        </select>
      </label>
    </div>
    <p class="mt-2 text-xs text-[var(--text-secondary)]">Example values only. Use zero to skip pricing. Tax and delivery excluded.</p>
  </section>
  <section id="estimate" class="studio-output" aria-label="Lumber order">
    {#if result && order}
      <p class="text-xs font-bold uppercase tracking-widest text-[var(--text-secondary)]">Order volume</p>
      <div aria-live="polite" class="mt-1 break-words font-mono-num text-3xl font-bold text-[var(--accent-brass)]">{bf(order.bf)} BF</div>
      <p class="mt-1 text-sm">{order.count} pieces · {bf(result.netBf)} BF net</p>
      <div class="mt-4 flex h-4 overflow-hidden rounded" aria-hidden="true">
        <div style:width={100 * result.netBf / order.bf + "%"} class="bg-[var(--border-strong)]"></div>
        <div class="grow bg-[var(--accent-brass)]"></div>
      </div>
      <p class="mt-2 text-xs text-[var(--text-secondary)]">Extra volume from whole spare boards: {bf(order.bf - result.netBf)} BF</p>
      <div class="my-4 grid gap-2" role="group" aria-label="Waste allowance">
        {#each result.scenarios as option}
          <button type="button" aria-pressed={selected === option.id} onclick={() => selected = option.id}
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-3 text-left text-sm {selected === option.id ? 'border-[var(--accent-blueprint)] bg-[var(--bg-subtle)] font-semibold' : 'border-[var(--border-structural)]'}">
            <span>{option.shortLabel}</span><span class="font-mono-num">{bf(option.bf)} BF</span>
          </button>
        {/each}
      </div>
      {#each order.quantities as qty, i}
        <div class="flex justify-between border-t border-[var(--border-structural)] py-2 text-sm"><span>Size {i + 1}</span><b>{qty} pieces</b></div>
      {/each}
      {#if rate > 0}
        <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-base font-bold"><span>Estimated total</span><span class="font-mono-num">{symbol}{(order.priceCents / 100).toFixed(2)}</span></div>
      {/if}
      {#if speciesCalc}
        <div class="mt-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[var(--text-secondary)]">Est. Payload ({speciesCalc.speciesLabel})</span>
            <strong class="font-mono-num text-[var(--text-primary)]">{speciesCalc.totalWeightKg.toLocaleString("en-US")} kg · {speciesCalc.totalWeightLbs.toLocaleString("en-US")} lb</strong>
          </div>
          {#if speciesCalc.planingWastePercent > 0}
            <div class="font-mono-num mt-0.5 text-[11px] text-[var(--accent-brass)]">
              Includes +15% S4S milling stock ({bf(speciesCalc.adjustedBf)} gross BF needed)
            </div>
          {/if}
        </div>
      {/if}
      <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-structural)] pt-4">
        <button
          type="button"
          onclick={handleAddToProject}
          class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
        >
          {#if addedMessage}
            <Check size={14} />
            {addedMessage}
          {:else}
            <FolderPlus size={14} />
            Add to Project BOM
          {/if}
        </button>
        <a
          href={cutOptimizerHref}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
        >
          Optimize Cuts in 1D Planner
          <ArrowRight size={14} class="text-[var(--accent-brass)]" />
        </a>
      </div>
      <p class="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">Each size rounds up separately to whole boards. Price uses the unrounded volume. Combine equal sizes before applying a spare allowance.</p>
    {:else}
      <p role="alert" class="text-sm">Check dimensions, quantities (1–100,000 whole boards) and price (0–100,000 with up to two decimal places).</p>
    {/if}
  </section>
  {#if result && order}
    <StickyEstimateBar
      headline={`${bf(order.bf)} BF`}
      sublabel={`${order.count} pieces${rate > 0 ? ` · ${symbol}${(order.priceCents / 100).toFixed(2)}` : ""}`}
      onAdd={handleAddToProject}
      {addedMessage}
    />
  {/if}
</div>
