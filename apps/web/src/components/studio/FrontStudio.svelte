<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { frontDefaults, planFronts, formatMm, MM_PER_INCH, type FrontMode, type FrontInput } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";

  let { mode }: { mode: FrontMode } = $props();
  const drawers = $derived(mode === "drawer");
  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  let p = $state(untrack(() => frontDefaults(mode, "us")));
  const plan = $derived(planFronts(p, market));
  let errors = $state<Record<string, boolean>>({});
  function reportInvalid(key: string, invalid: boolean) {
    errors[key] = invalid;
  }
  const invalid = $derived(Object.values(errors).some(Boolean));
  const decimal = (mm: number) => unitSystem === "metric"
    ? Number(mm.toFixed(4)) + " mm" : Number((mm / MM_PER_INCH).toFixed(6)) + " in";
  function size(mm: number) {
    const ticks = mm / MM_PER_INCH * 16;
    return unitSystem === "imperial_frac" && Math.abs(ticks - Math.round(ticks)) < 1e-8
      ? formatMm(mm, unitSystem, { style: "inches-only" }) : decimal(mm);
  }
  type Field = Exclude<keyof FrontInput, "mode" | "count" | "inset" | "shaker">;
  let revision = $state(0);
  onMount(() => {
    const region = new URLSearchParams(location.search).get("region");
    if (!regionStore.initialized || region) {
      regionStore.initFromEnvironment(region === "us" || region === "uk" || region === "eu" ? region : null);
    }
    p = frontDefaults(mode, market);
  });
</script>

{#snippet field(key: Field, label: string, min = 0, max = 250)}
  <SmartDimensionInput {label} bind:valueMm={p[key]} {unitSystem} {reportInvalid}
    defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm"
    minMm={min} maxMm={max} />
{/snippet}

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <section id="dimensions" class="studio-controls space-y-4" aria-label="Opening dimensions">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="font-bold">Clear opening</h2>
      <button type="button" onclick={() => { p = frontDefaults(mode, market); revision++; }}>Reset example</button>
    </div>
    <p>Measure inside the opening at several points. Use the smallest clear width and height. Check that the corners are square.</p>
    {#key revision}
      <div class="grid grid-cols-2 gap-3">
        {@render field("width", "Opening width", 50, 5000)}
        {@render field("height", "Opening height", 50, 5000)}
      </div>
      <fieldset>
        <legend>{drawers ? "Equal drawers" : "Doors"}</legend>
        {#each Array(drawers ? 8 : 2) as _, i}
          <button type="button" aria-pressed={p.count === i + 1} onclick={() => p.count = i + 1}>{i + 1}</button>
        {/each}
      </fieldset>
      <fieldset>
        <legend>Front fit</legend>
        <button type="button" aria-pressed={p.inset} onclick={() => p.inset = true}>Inset</button>
        <button type="button" aria-pressed={!p.inset} onclick={() => p.inset = false}>Overlay</button>
      </fieldset>
      <div class="grid grid-cols-2 gap-3">
        {#if p.inset}
          {@render field("reveal", "Outer gap per edge")}
        {:else}
          {@render field("overlay", "Overlay per edge")}
        {/if}
        {#if p.count > 1}{@render field("gap", "Gap between fronts")}{/if}
      </div>
      {#if drawers}
        <h3 class="font-bold">Side-mounted box</h3>
        <p>Use your slide manufacturer's side clearance and box depth. This example assumes a single opening without horizontal dividers.</p>
        <div class="grid grid-cols-2 gap-3">
          {@render field("depth", "Clear depth", 50, 2500)}
          {@render field("boxDepth", "Box depth", 50, 2500)}
          {@render field("clearance", "Clearance per side")}
          {@render field("vertical", "Total height allowance per box")}
          {@render field("thickness", "Box wall thickness", 1)}
          {@render field("bottom", "Bottom thickness", 1)}
        </div>
      {:else}
        <fieldset>
          <legend>Door style</legend>
          <button type="button" aria-pressed={!p.shaker} onclick={() => p.shaker = false}>Slab</button>
          <button type="button" aria-pressed={p.shaker} onclick={() => p.shaker = true}>Shaker</button>
        </fieldset>
        {#if p.shaker}
          <div class="grid grid-cols-2 gap-3">
            {@render field("frame", "Rail & stile width", 1, 600)}
            {@render field("tongue", "Rail tongue per end")}
            {@render field("engagement", "Panel insertion per edge")}
          </div>
          <p>Enter net panel insertion after allowing for movement. Check the joint against a sample cut.</p>
        {/if}
      {/if}
    {/key}
  </section>

  <section id="plan" class="studio-canvas space-y-3 p-4" aria-label="Front elevation">
    <h2 class="font-bold">{drawers ? "Drawer front spacing" : "Door layout"}</h2>
    {#if invalid || plan.error !== null}
      <p role="alert">{invalid ? "Correct the highlighted measurement to update the plan." : plan.error}</p>
    {:else}
      {@const pad = Math.max(plan.span, plan.rise) * 0.065 + Math.max(0, -plan.margin)}
      <svg class="w-full" style="height:clamp(230px,40vh,450px)" viewBox={[-pad,-pad,plan.span+2*pad,plan.rise+2*pad].join(" ")}
        role="img" aria-label={p.count + " fronts with dashed opening outline"}>
        {#each Array(p.count) as _, i}
          <g transform={`translate(${drawers ? 0 : i * (plan.w + p.gap)} ${drawers ? i * (plan.h + p.gap) : 0})`}>
            <rect width={plan.w} height={plan.h} fill="#bf8959" stroke="#674229" stroke-width="1" vector-effect="non-scaling-stroke" />
            {#if plan.frame}
              <rect x={p.frame} y={p.frame} width={plan.frame.innerW} height={plan.frame.innerH} fill="#97653d" stroke="#674229" />
              {#each [p.frame,plan.w - p.frame] as x}
                <line x1={x} x2={x} y1="0" y2={plan.h} stroke="#674229" />
              {/each}
            {/if}
            <text x={plan.w/2} y={plan.h/2} text-anchor="middle" dominant-baseline="central"
              fill="#fff" font-weight="bold" font-size={Math.min(plan.w * 0.12, plan.h * 0.3)}>{i+1}</text>
          </g>
        {/each}
        <rect x={plan.margin} y={plan.margin} width={p.width} height={p.height} fill="none" stroke="var(--text-primary)"
          stroke-dasharray="5 4" vector-effect="non-scaling-stroke" stroke-width="1.5" />
      </svg>
      <p>Dashed outline · clear opening {size(p.width)} × {size(p.height)}</p>
      <strong class="block text-lg">Each front · {size(plan.w)} × {size(plan.h)}</strong>
      <p>{decimal(plan.w)} wide × {decimal(plan.h)} high. Dimensions are rounded for display only.</p>
      <details>
        <summary class="cursor-pointer text-sm font-bold">Mark front edges from the {drawers ? "top" : "left"} of the opening</summary>
        <p>Measure every mark from the same edge. Negative marks extend beyond the opening.</p>
        <table class="mt-2 w-full text-left text-xs">
          <thead><tr><th>Front</th><th>{drawers ? "Top" : "Left"}</th><th>{drawers ? "Bottom" : "Right"}</th></tr></thead>
          <tbody>
            {#each plan.marks as mark, i}
              <tr class="border-t border-[var(--border-structural)]"><th class="py-2">{i+1}</th><td>{decimal(mark.start)}</td><td>{decimal(mark.end)}</td></tr>
            {/each}
          </tbody>
        </table>
      </details>
      {#if plan.box}
        <p>Box W × H × D · {size(plan.box.width)} × {size(plan.box.height)} × {size(p.boxDepth)}. Rear space · {size(plan.box.rear)}.</p>
      {/if}
    {/if}
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Front cut list" aria-live="polite">
    <h2 class="font-bold">Cut list for this opening</h2>
    {#if invalid || plan.error !== null}
      <p>Check the opening and allowances before cutting.</p>
    {:else}
      <p>Opening {size(p.width)} × {size(p.height)} {p.inset ? "less" : "plus"} {size(Math.abs(plan.margin))} on each edge.</p>
      {#if p.count > 1}
        <p>({size(drawers ? plan.rise : plan.span)} − {p.count - 1} × {size(p.gap)}) ÷ {p.count} = {decimal(drawers ? plan.h : plan.w)} per {drawers ? "front height" : "door width"}.</p>
      {/if}
      {#if plan.frame}<p>Rail length · {size(plan.frame.innerW)} between stiles + two {size(p.tongue)} tongues.</p>{/if}
      {#if plan.box}
        <p>Box width · {size(p.width)} − 2 × {size(p.clearance)}. Height · {size(p.height)} ÷ {p.count} − {size(p.vertical)}. Ends fit between full-depth sides. The bottom attaches underneath.</p>
      {/if}
      {#each plan.groups as group}
        <div class="space-y-2 border-t border-[var(--border-structural)] pt-3">
          <h3 class="font-bold">{group.label}</h3>
          {#each group.parts as item}
            <p>{item.quantity} × {item.label} · {size(item.widthMm)} × {size(item.heightMm)}</p>
          {/each}
          {#if group.href}
            <a class="block font-semibold underline" href={group.href}>Map {group.label.toLowerCase()} → {group.sheets} × {group.stock}</a>
          {:else}
            <p role="alert">This group exceeds the stock size with grain locked.</p>
          {/if}
        </div>
      {/each}
      <p>Each map uses separate stock with rotation locked. Match thickness to the part group. Compare tight, recommended and safe orders in the sheet optimizer.</p>
    {/if}
  </section>
</div>

<style>
  p, fieldset, a { font-size: 0.82rem; line-height: 1.55; }
  legend { font-weight: 600; }
  button { margin: 0.25rem 0.22rem 0 0; min-width: 2.4rem; border: 1px solid var(--border-structural); border-radius: 0.55rem; padding: 0.6rem; font-size: 0.8rem; font-weight: 600; }
  button[aria-pressed="true"],button:hover { background:var(--accent-blueprint); color:var(--accent-blueprint-fg); }
</style>
