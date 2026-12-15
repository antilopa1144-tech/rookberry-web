<script lang="ts">
  import { ArrowRight, Check, Minus, Plus } from "@lucide/svelte";
  import {
    computeRoomProject,
    createDefaultRoomProjectInput,
    encodeShareState,
    formatArea,
    formatMm,
    MM_PER_FOOT,
    type RoomProjectInput,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";

  interface HeroPreset {
    id: string;
    label: string;
    roomName: string;
    lengthMm: number;
    widthMm: number;
    ceilingMm: number;
    doors: number;
    windows: number;
  }

  const US_PRESETS: HeroPreset[] = [
    {
      id: "bath",
      label: "Primary Bath · 8' × 10'",
      roomName: "Primary Bathroom Remodel",
      lengthMm: 10 * MM_PER_FOOT,
      widthMm: 8 * MM_PER_FOOT,
      ceilingMm: 8 * MM_PER_FOOT,
      doors: 1,
      windows: 1,
    },
    {
      id: "bed",
      label: "Bedroom · 14' × 16'",
      roomName: "Master Bedroom Remodel",
      lengthMm: 16 * MM_PER_FOOT,
      widthMm: 14 * MM_PER_FOOT,
      ceilingMm: 8 * MM_PER_FOOT,
      doors: 2,
      windows: 2,
    },
    {
      id: "living",
      label: "Living · 18' × 14'",
      roomName: "Living Room Remodel",
      lengthMm: 18 * MM_PER_FOOT,
      widthMm: 14 * MM_PER_FOOT,
      ceilingMm: 9 * MM_PER_FOOT,
      doors: 2,
      windows: 3,
    },
  ];

  const METRIC_PRESETS: HeroPreset[] = [
    {
      id: "bath",
      label: "Bathroom · 3.0 × 2.4 m",
      roomName: "Bathroom Refurbishment",
      lengthMm: 3000,
      widthMm: 2400,
      ceilingMm: 2500,
      doors: 1,
      windows: 1,
    },
    {
      id: "bed",
      label: "Bedroom · 4.2 × 3.6 m",
      roomName: "Bedroom Renovation",
      lengthMm: 4200,
      widthMm: 3600,
      ceilingMm: 2600,
      doors: 1,
      windows: 1,
    },
    {
      id: "living",
      label: "Living · 5.0 × 4.0 m",
      roomName: "Living Room Renovation",
      lengthMm: 5000,
      widthMm: 4000,
      ceilingMm: 2600,
      doors: 1,
      windows: 2,
    },
  ];

  let activePresetId = $state("bath");
  let roomName = $state("Primary Bathroom Remodel");
  let lengthMm = $state(10 * MM_PER_FOOT);
  let widthMm = $state(8 * MM_PER_FOOT);
  let ceilingMm = $state(8 * MM_PER_FOOT);
  let doors = $state(1);
  let windows = $state(1);
  let lastUnitMode = $state<"metric" | "imperial" | null>(null);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const presets = $derived(unitSystem === "metric" ? METRIC_PRESETS : US_PRESETS);

  function selectPreset(p: HeroPreset) {
    activePresetId = p.id;
    roomName = p.roomName;
    lengthMm = p.lengthMm;
    widthMm = p.widthMm;
    ceilingMm = p.ceilingMm;
    doors = p.doors;
    windows = p.windows;
  }

  $effect(() => {
    const mode = unitSystem === "metric" ? "metric" : "imperial";
    if (lastUnitMode !== null && mode !== lastUnitMode) {
      const nextList = mode === "metric" ? METRIC_PRESETS : US_PRESETS;
      const match = nextList.find((p) => p.id === activePresetId) ?? nextList[0]!;
      selectPreset(match);
    }
    lastUnitMode = mode;
  });

  function stepDim(which: "length" | "width", dir: -1 | 1) {
    const delta = unitSystem === "metric" ? 200 : 152.4; // 200 mm or 6"
    if (which === "length") {
      lengthMm = Math.max(1800, Math.min(12000, lengthMm + dir * delta));
    } else {
      widthMm = Math.max(1500, Math.min(10000, widthMm + dir * delta));
    }
  }

  const projectInput = $derived<RoomProjectInput>({
    ...createDefaultRoomProjectInput(market, unitSystem),
    roomName,
    roomLengthMm: lengthMm,
    roomWidthMm: widthMm,
    ceilingHeightMm: ceilingMm,
    doorCount: doors,
    windowCount: windows,
  });

  const liveProject = $derived(computeRoomProject(projectInput));

  const openRoomStudioHref = $derived(
    `/planners/room-takeoff?s=${encodeURIComponent(encodeShareState({ v: 1, input: projectInput }))}`,
  );
</script>

<section class="home-stage border-b border-[var(--border-structural)] bg-[var(--pour-stage)]">
  <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-16">
    <div class="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
      <!-- Left Editorial Outcome Column -->
      <div class="space-y-6 lg:col-span-6">
        <p class="font-mono-num text-xs font-medium text-[var(--text-secondary)]">
          Field takeoff &amp; quoting workspace · US Imperial &amp; UK/EU Metric
        </p>

        <h1 class="text-4xl font-bold tracking-[-0.045em] text-[var(--text-primary)] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.03]">
          From room measurements to material order &amp; client quote.
        </h1>

        <p class="max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
          Enter dimensions once. Rookberry calculates drywall, paint, floor tile, and trim in real store packaging — ready for your shopping list or client PDF.
        </p>

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <a
            href={openRoomStudioHref}
            class="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-[var(--accent-blueprint)] px-6 py-3 text-sm font-bold text-[var(--accent-blueprint-fg)] shadow-sm transition-colors hover:bg-[var(--accent-blueprint-hover)]"
          >
            <span>Start Room Quote</span>
            <ArrowRight class="h-4 w-4" />
          </a>

          <a
            href="#tools"
            class="inline-flex min-h-[50px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--field)] px-5 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--text-primary)]"
          >
            All 23 calculators
          </a>
        </div>

        <!-- Quiet Engineering Trust Bar -->
        <ul class="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-xs text-[var(--text-secondary)]">
          <li class="inline-flex items-center gap-1.5">
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            <span>100 unit-tested SI formulas</span>
          </li>
          <li class="inline-flex items-center gap-1.5">
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            <span>Rounds to real store packs</span>
          </li>
          <li class="inline-flex items-center gap-1.5">
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            <span>Local-first · No account needed</span>
          </li>
        </ul>
      </div>

      <!-- Right Interactive Live Job Ticket (Zero WebGL, Instant Paint) -->
      <div class="lg:col-span-6">
        <div class="rounded-2xl border border-[var(--border-strong)] bg-[var(--field)] p-5 shadow-sm sm:p-6">
          <!-- Ticket Header -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] pb-3.5">
            <div>
              <div class="font-mono-num text-xs font-medium text-[var(--text-secondary)]">
                LIVE JOB TICKET · {liveProject.currencyCode}
              </div>
              <div class="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                {roomName}
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5">
              {#each presets as p (p.id)}
                <button
                  type="button"
                  aria-pressed={activePresetId === p.id}
                  onclick={() => selectPreset(p)}
                  class="rounded-full border px-2.5 py-1 text-xs font-medium transition-colors {activePresetId === p.id
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                    : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'}"
                >
                  {p.label.split("·")[0]?.trim()}
                </button>
              {/each}
            </div>
          </div>

          <!-- Interactive Dimensions Row -->
          <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-2.5">
              <div class="text-xs text-[var(--text-secondary)]">Length</div>
              <div class="mt-1 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onclick={() => stepDim("length", -1)}
                  aria-label="Decrease length"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--control)] text-[var(--text-primary)] hover:bg-[var(--border-structural)]"
                >
                  <Minus class="h-3.5 w-3.5" />
                </button>
                <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                  {formatMm(lengthMm, unitSystem)}
                </span>
                <button
                  type="button"
                  onclick={() => stepDim("length", 1)}
                  aria-label="Increase length"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--control)] text-[var(--text-primary)] hover:bg-[var(--border-structural)]"
                >
                  <Plus class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-2.5">
              <div class="text-xs text-[var(--text-secondary)]">Width</div>
              <div class="mt-1 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onclick={() => stepDim("width", -1)}
                  aria-label="Decrease width"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--control)] text-[var(--text-primary)] hover:bg-[var(--border-structural)]"
                >
                  <Minus class="h-3.5 w-3.5" />
                </button>
                <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                  {formatMm(widthMm, unitSystem)}
                </span>
                <button
                  type="button"
                  onclick={() => stepDim("width", 1)}
                  aria-label="Increase width"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--control)] text-[var(--text-primary)] hover:bg-[var(--border-structural)]"
                >
                  <Plus class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div class="col-span-2 flex items-center justify-between rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 px-3 py-2.5 sm:col-span-1 sm:flex-col sm:items-start sm:justify-center">
              <span class="text-xs text-[var(--text-secondary)]">Measured Area</span>
              <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                {formatArea(liveProject.geometry.floorAreaM2, unitSystem)} floor
              </span>
            </div>
          </div>

          <!-- 4-Trade Live Material Schedule -->
          <div class="mt-4 divide-y divide-[var(--border-structural)] border-y border-[var(--border-structural)]">
            {#each liveProject.trades as trade (trade.id)}
              <div class="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div class="min-w-0">
                  <span class="font-semibold text-[var(--text-primary)]">{trade.title}</span>
                  <span class="font-mono-num ml-2 text-xs text-[var(--text-secondary)]">
                    {trade.headlineMetric}
                  </span>
                </div>
                <span class="font-mono-num shrink-0 font-semibold text-[var(--text-primary)]">
                  {liveProject.currencySymbol}{trade.estimatedCost.toFixed(0)}
                </span>
              </div>
            {/each}
          </div>

          <!-- Ticket Total & Single Hand-Off -->
          <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div class="text-xs text-[var(--text-secondary)]">
                Estimated Materials ({liveProject.combinedMaterials.length} purchase lines)
              </div>
              <div class="font-mono-num text-3xl font-bold tracking-[-0.03em] text-[var(--accent-brass)]">
                {liveProject.currencySymbol}{liveProject.estimatedTotalCost.toFixed(0)}
              </div>
            </div>

            <a
              href={openRoomStudioHref}
              class="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--text-primary)]"
            >
              <span>Edit &amp; Export PDF</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>
