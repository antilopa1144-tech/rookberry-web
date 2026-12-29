<script lang="ts">
  import {
    computeStairs, encodeShareState, formatMm, MM_PER_INCH,
    type StairCalculatorInput, type UnitSystem,
  } from "@kerfkit/core";

  let { input = $bindable(), unitSystem, fromDeck = false }: {
    input: StairCalculatorInput;
    unitSystem: UnitSystem;
    fromDeck?: boolean;
  } = $props();

  const plan = $derived(computeStairs({ ...input, unitSystem }));
  const size = (mm: number) => formatMm(mm, unitSystem, { style: "inches-only", metricUnit: "mm" });
  const selected = (mm: number, inches: number) => Math.abs(mm - inches * MM_PER_INCH) < 0.00001;

  function openPlan() {
    const token = encodeShareState({ v: 1, input: plan.input });
    window.location.assign("/calculators/stair-stringer-calculator?s=" + token);
  }
</script>

<section aria-label="Stair comparison" class="space-y-3 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-xs">
  <h3 class="text-sm font-bold">Stair rise &amp; stringer spacing</h3>
  {#if fromDeck}
    <p>Plan stairs separately from deck materials. The upper landing is the last step.</p>
  {/if}
  <fieldset>
    <legend>Total rise · resets riser count to auto</legend>
    {#each [30, 36, 48, 84, 96, 120] as inches}
      <button type="button" aria-pressed={selected(plan.input.totalRiseMm, inches) && !input.stepCountOverride}
        onclick={() => { input.totalRiseMm = inches * MM_PER_INCH; input.stepCountOverride = null; }}>
        {inches >= 48 ? inches / 12 + " ft" : inches + " in"}
      </button>
    {/each}
  </fieldset>
  <div class="flex flex-wrap gap-x-4 gap-y-2">
    <fieldset>
      <legend>Stair width</legend>
      {#each [36, 48] as inches}
        <button type="button" aria-pressed={selected(plan.input.stairWidthMm, inches)}
          onclick={() => input.stairWidthMm = inches * MM_PER_INCH}>{inches} in</button>
      {/each}
    </fieldset>
    <fieldset>
      <legend>Spacing limit</legend>
      {#each [9, 12, 16] as inches}
        <button type="button" aria-pressed={selected(plan.input.stringerSpacingMm, inches)}
          onclick={() => input.stringerSpacingMm = inches * MM_PER_INCH}>{inches} in</button>
      {/each}
    </fieldset>
  </div>
  <div aria-live="polite" class="space-y-1">
    <strong>{plan.riserCount} risers · {plan.treadCount} treads · {size(plan.totalRunMm)} run</strong>
    <p>{size(plan.input.totalRiseMm)} ÷ {plan.riserCount} ≈ {size(plan.actualRiserMm)} per riser</p>
    <svg viewBox="0 0 300 32" class="w-full" role="img" aria-label="Front view of stringers under one tread">
      <rect x="4" y="2" width="292" height="6" rx="2" fill="var(--accent-brass)" />
      {#each Array(plan.stringerCount) as _, i}
        <rect x={4 + 284 * i / (plan.stringerCount - 1)} y="8" width="8" height="22" rx="1" fill="var(--text-primary)" />
      {/each}
    </svg>
    <strong>{plan.stringerCount} stringers · {plan.stringerCount - 1} intervals of ≈ {size(plan.layoutIntervalMm)}</strong>
    <p>Uses the full {size(plan.input.stairWidthMm)} width and at least three supports. Check tread specifications and local requirements before choosing a spacing limit.</p>
    {#if !plan.materials.length}
      <p class="font-semibold">Stock too short for a continuous piece. Shopping list unavailable.</p>
    {:else if !plan.allCodesPassed}
      <p class="font-semibold">Review the flagged geometry checks in the stair estimate.</p>
    {/if}
  </div>
  {#if fromDeck}
    <button type="button" onclick={openPlan}>Open these stairs in the 2D / 3D planner →</button>
  {/if}
</section>

<style>
  button {
    margin: 0.35rem 0.22rem 0 0;
    padding: 0.6rem;
    border: 1px solid var(--border-structural);
    border-radius: 0.5rem;
    font-weight: 600;
  }
  button[aria-pressed="true"], button:hover {
    background: var(--accent-blueprint);
    color: var(--accent-blueprint-fg);
  }
</style>
