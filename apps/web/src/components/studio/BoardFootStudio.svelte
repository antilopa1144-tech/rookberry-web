<script lang="ts">
  import StudioLinks from "./StudioLinks.svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { Plus, Trash2 } from "@lucide/svelte";
  import { computeBoardFeet, type MarketStandard, type ScenarioId } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";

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
  let prices = $state<Record<MarketStandard, number>>({ us: 4.25, uk: 0, eu: 0 });
  const rate = $derived(prices[regionStore.marketStandard]);
  const result = $derived(invalid.size || !(rate >= 0 && rate <= 100000) ||
    Math.abs(rate * 100 - Math.round(rate * 100)) > 1e-7
      ? null : computeBoardFeet(rows, Math.round(rate * 100)));
  const order = $derived(result?.scenarios.find(s => s.id === selected));
  const bf = (value: number) => value > 0 && value < 0.005 ? "<0.01" :
    value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const dimensions = [
    { key: "thicknessMm", label: "Thickness" },
    { key: "widthMm", label: "Width" },
    { key: "lengthMm", label: "Length" },
  ] as const;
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
      <input type="number" class="field-input w-28 px-3 py-2 font-mono-num" min="0" max="100000" step="0.01" bind:value={prices[regionStore.marketStandard]} />
    </label>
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
      <p class="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">Each size rounds up separately to whole boards. Price uses the unrounded volume. Combine equal sizes before applying a spare allowance.</p>
    {:else}
      <p role="alert" class="text-sm">Check dimensions, quantities (1–100,000 whole boards) and price (0–100,000 with up to two decimal places).</p>
    {/if}
  </section>
</div>
