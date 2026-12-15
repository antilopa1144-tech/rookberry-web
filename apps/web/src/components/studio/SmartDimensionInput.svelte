<script lang="ts">
  import { dimensionLabel } from "../../lib/concrete-label";
  import { Minus, Plus } from "@lucide/svelte";
  import {
    MM_PER_INCH,
    formatMm,
    parseDimensionToMm,
    type BareDimensionUnit,
    type UnitSystem,
  } from "@kerfkit/core";

  let {
    label = "",
    valueMm = $bindable<number>(),
    unitSystem,
    defaultBareUnit,
    minMm = 1,
    maxMm = 50_000,
    style = "auto",
    metricUnit = "auto",
    placeholder = "",
    compact = false,
    stepper = false,
    activate,
    id = undefined,
    onchange,
    reportInvalid,
  }: {
    label?: string;
    valueMm: number;
    unitSystem: UnitSystem;
    defaultBareUnit?: BareDimensionUnit;
    minMm?: number;
    maxMm?: number;
    style?: "feet-inches" | "inches-only" | "auto";
    metricUnit?: "mm" | "m" | "auto";
    placeholder?: string;
    compact?: boolean;
    stepper?: boolean;
    activate?: () => void;
    id?: string;
    reportInvalid?: (key: string, invalid: boolean) => void;
    onchange?: (mm: number) => void;
  } = $props();

  const inputId = $props.id();
  let draft = $state("");
  let focused = $state(false);
  let errorText = $state<string | null>(null);
  let inputEl = $state<HTMLInputElement | null>(null);

  const formattedDisplay = $derived(
    stepper ? dimensionLabel(valueMm, unitSystem, style === "inches-only") : formatMm(valueMm, unitSystem, { style, metricUnit }),
  );

  const secondaryMetricOrImperial = $derived.by(() => {
    if (unitSystem === "metric") {
      return formatMm(valueMm, "imperial_frac", { style });
    }
    return formatMm(valueMm, "metric", { metricUnit });
  });

  // Presets can replace the model while an invalid draft is visible.
  $effect(() => {
    void valueMm;
    void unitSystem;
    errorText = null;
  });

  $effect(() => {
    const formatted = formattedDisplay;
    if (!focused && !errorText) draft = formatted;
  });

  $effect(() => {
    const report = reportInvalid;
    if (report && errorText) {
      report(inputId, true);
      return () => report(inputId, false);
    }
  });

  function parse(text: string) {
    return parseDimensionToMm(text, {
      unitSystem, defaultBareUnit, minMm, maxMm, allowZero: minMm === 0,
    });
  }

  function handleFocus(field: HTMLInputElement) {
    activate?.();
    focused = true;
    // Keep an editable, lossless value when the short display rounds it.
    if (!errorText && parse(draft)?.mm !== valueMm) {
      draft = unitSystem === "metric"
        ? `${valueMm}mm`
        : `${Number((valueMm / MM_PER_INCH).toFixed(8))}"`;
      // Commit the expanded value before selection, including when pasting on focus.
      field.value = draft;
    }
    if (!compact) field.select();
  }

  function edit(text: string) {
    draft = text;
    const parsed = parse(text);
    if (!parsed) {
      errorText = "Check this dimension. Results still use the last valid size.";
      return;
    }
    errorText = null;
    valueMm = parsed.mm;
    onchange?.(parsed.mm);
  }

  function handleBlur() {
    // Typing already committed a valid value. Never parse rounded display text.
    focused = false;
  }

  function appendChip(snippet: string) {
    const needsSpace =
      draft.length > 0 &&
      !draft.endsWith(" ") &&
      !draft.endsWith("'") &&
      snippet !== "'" &&
      snippet !== '"';
    edit(`${draft}${needsSpace ? " " : ""}${snippet}`);
    inputEl?.focus();
  }

  const FRACTION_CHIPS = [`'`, `"`, `1/8`, `1/4`, `3/8`, `1/2`, `5/8`, `3/4`];

  const stepMm = $derived.by(() => {
    if (unitSystem === "metric") {
      if (maxMm >= 2000 && metricUnit !== "mm") return 100;
      if (stepper) return 10;
      if (maxMm >= 1000) return 50;
      return 10;
    }
    if (defaultBareUnit === "ft" || (maxMm >= 3000 && style !== "inches-only")) {
      return 152.4; // 6 inches
    }
    if (stepper && style === "inches-only") return 6.35;
    if (maxMm <= 500) return 6.35; // 1/4 inch
    return 25.4; // 1 inch
  });

  function nudge(dir: -1 | 1) {
    activate?.();
    const next = Math.max(minMm, Math.min(maxMm, Math.round((valueMm + dir * stepMm) * 100) / 100));
    errorText = null;
    valueMm = next;
    draft = formatMm(next, unitSystem, { style, metricUnit });
    onchange?.(next);
  }
</script>

<div class:pour-size={!compact} class:studio-size={!compact && !stepper} class="flex flex-col gap-1">
  {#if label}
    <div class="flex items-baseline justify-between gap-2">
      <label
        for={id ?? inputId}
        class="text-xs font-medium text-[var(--text-secondary)]"
      >
        {label}
      </label>
      {#if !compact && !stepper}
        <span class="font-mono-num text-[11px] text-[var(--text-secondary)] opacity-80">
          {secondaryMetricOrImperial}
        </span>
      {/if}
    </div>
  {/if}

  <div class="relative flex items-center">
    {#if !compact}<button type="button" aria-label={"Decrease " + label} onclick={() => nudge(-1)}><Minus /></button>{/if}
    <input
      id={id ?? inputId}
      aria-label={label || "Dimension"}
      bind:this={inputEl}
      type="text"
      inputmode="text"
      autocomplete="off"
      spellcheck={false}
      value={draft}
      placeholder={placeholder || (unitSystem === "metric" ? "e.g. 2400mm or 2.4m" : `e.g. 8' 4 1/2" or 96"`)}
      onfocus={(event) => handleFocus(event.currentTarget)}
      oninput={(e) => edit(e.currentTarget.value)}
      onkeydown={(e) => {
        if (!compact && e.key === "Enter") inputEl?.blur();
        if (e.key === "Escape") {
          errorText = null;
          draft = formattedDisplay;
          inputEl?.blur();
        }
      }}
      onblur={handleBlur}
      class="field-input font-mono-num w-full {compact ? 'px-2.5 py-1.5 text-sm' : ''} {errorText
        ? 'border-[var(--status-waste)]!'
        : ''}"
      aria-invalid={errorText ? "true" : "false"}
    />
    {#if !compact}
      <button type="button" aria-label={"Increase " + label} onclick={() => nudge(1)}><Plus /></button>
    {/if}
  </div>

  {#if focused && unitSystem === "imperial_frac" && !compact && !stepper}
    <div class="fractions flex flex-wrap gap-1 pt-0.5">
      {#each FRACTION_CHIPS as chip (chip)}
        <button
          type="button"
          onmousedown={(e) => {
            e.preventDefault();
            appendChip(chip);
          }}
          class="font-mono-num rounded border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
        >
          {chip}
        </button>
      {/each}
    </div>
  {/if}

  {#if errorText}
    <p class="text-xs text-[var(--status-waste)]">{errorText}</p>
  {/if}
</div>
