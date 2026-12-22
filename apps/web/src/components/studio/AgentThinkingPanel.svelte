<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Check, Loader2, ShieldCheck } from "@lucide/svelte";
  import { fade, fly } from "svelte/transition";

  export interface StreamThinkingState {
    isLive: boolean;
    stageStatuses: Record<string, "active" | "done">;
    stageLabels: Record<string, string>;
    parsedItems: Array<{ key: string; label: string }>;
    computedTasks: Array<{ room: string; title: string; headline: string }>;
  }

  interface Props {
    prompt: string;
    isFollowUp?: boolean;
    streamState?: StreamThinkingState | null;
  }

  let { prompt, isFollowUp = false, streamState = null }: Props = $props();

  interface StageDef {
    id: string;
    label: string;
    detail: string;
    atMs: number;
  }

  const STAGES: StageDef[] = $derived(
    isFollowUp
      ? [
          { id: "verify", label: "Verifying request", detail: "Security token check", atMs: 0 },
          { id: "parse", label: "Reading your revision", detail: "Merging scope, dimensions & terms", atMs: 450 },
          { id: "validate", label: "Checking geometry & units", detail: "Validating SI mm dimensions & openings", atMs: 1400 },
          { id: "calc", label: "Recomputing takeoff", detail: "Running deterministic material calculators", atMs: 2600 },
          { id: "price", label: "Checking local Price Book", detail: "Preserving entered unit prices", atMs: 4200 },
        ]
      : [
          { id: "verify", label: "Verifying request", detail: "Security token check", atMs: 0 },
          { id: "parse", label: "Parsing brief into SI units", detail: "Rooms, dimensions, trades & notes", atMs: 500 },
          { id: "validate", label: "Checking constraints", detail: "Sides, openings, perimeter & missing specs", atMs: 1700 },
          { id: "calc", label: "Running calculators", detail: "Exact package rounding & waste rules", atMs: 3200 },
          { id: "price", label: "Matching Price Book", detail: "Looking up saved local supplier prices", atMs: 5000 },
        ],
  );

  const detectedTrades = $derived.by(() => {
    const p = prompt.toLowerCase();
    const list: string[] = [];
    if (/(concrete|slab|patio|footing|rebar|cement|бетон|плита|фундамент)/.test(p)) list.push("Concrete");
    if (/(tile|grout|porcelain|ceramic|плитк|кафел)/.test(p)) list.push("Tile");
    if (/(drywall|sheetrock|gypsum|greenboard|гипсокартон|гкл)/.test(p)) list.push("Drywall");
    if (/(paint|primer|coat|краск|покрас)/.test(p)) list.push("Paint");
    if (/(deck|joist|composite|террас|декинг)/.test(p)) list.push("Deck");
    if (/(fence|gate|post|забор|калитк)/.test(p)) list.push("Fence");
    if (/(floor|lvp|laminate|hardwood|ламинат|пол)/.test(p)) list.push("Flooring");
    if (/(frame|framing|stud|каркас|стойк)/.test(p)) list.push("Framing");
    if (/(roof|shingle|кровл|крыш)/.test(p)) list.push("Roofing");
    if (/(insulat|attic|r-\d+|утеплит|минват)/.test(p)) list.push("Insulation");
    if (/(paver|walkway|брусчатк|тротуар)/.test(p)) list.push("Pavers");
    if (/(cut\s*list|kerf|раскрой|отрез)/.test(p)) list.push("Cut List");
    return list;
  });

  let elapsedMs = $state(0);
  let intervalId: ReturnType<typeof setInterval> | null = null;

  const activeIndex = $derived.by(() => {
    if (streamState?.isLive) {
      let lastActive = 0;
      for (let i = 0; i < STAGES.length; i++) {
        const status = streamState.stageStatuses[STAGES[i]!.id];
        if (status === "active") return i;
        if (status === "done") lastActive = Math.min(STAGES.length - 1, i + 1);
      }
      return lastActive;
    }
    let idx = 0;
    for (let i = 0; i < STAGES.length; i++) {
      if (elapsedMs >= STAGES[i]!.atMs) idx = i;
    }
    return idx;
  });

  const progressPct = $derived.by(() => {
    if (streamState?.isLive) {
      const doneCount = STAGES.filter((s) => streamState.stageStatuses[s.id] === "done").length;
      return Math.min(96, Math.max(16, Math.round((doneCount / STAGES.length) * 90) + 12));
    }
    return Math.min(94, 10 + Math.round((1 - Math.exp(-elapsedMs / 3600)) * 84));
  });
  const elapsedLabel = $derived(`${(elapsedMs / 1000).toFixed(1)}s`);

  onMount(() => {
    const start = Date.now();
    intervalId = setInterval(() => {
      elapsedMs = Date.now() - start;
    }, 100);
  });

  onDestroy(() => {
    if (intervalId !== null) clearInterval(intervalId);
  });
</script>

<div
  class="surface-card agent-thinking-card space-y-5 p-5 sm:p-6"
  role="status"
  aria-live="polite"
  aria-label="Estimating agent is working"
  in:fly={{ y: 8, duration: 220 }}
  out:fade={{ duration: 140 }}
>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="space-y-1">
      <div class="flex items-center gap-2">
        <span class="agent-pulse-dot" aria-hidden="true"></span>
        <span class="text-sm font-semibold text-[var(--text-primary)]">
          {streamState?.isLive
            ? streamState.stageLabels[STAGES[activeIndex]?.id ?? ""] ?? STAGES[activeIndex]?.label ?? "Preparing estimate"
            : STAGES[activeIndex]?.label ?? "Preparing estimate"}
        </span>
        {#if streamState?.isLive}
          <span class="rounded bg-[var(--status-reusable-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--status-reusable)]">
            live
          </span>
        {/if}
      </div>
      <p class="max-w-xl truncate text-xs text-[var(--text-secondary)]">
        “{prompt.trim()}”
      </p>
    </div>
    <span class="font-mono-num rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]">
      {elapsedLabel}
    </span>
  </div>

  <!-- Progress rail -->
  <div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
    <div
      class="agent-progress-fill h-full rounded-full bg-[var(--accent-blueprint)]"
      style={`width: ${progressPct}%;`}
    ></div>
  </div>

  <!-- Detected trade tags -->
  {#if detectedTrades.length > 0}
    <div class="flex flex-wrap items-center gap-1.5 text-xs">
      <span class="text-[var(--text-secondary)]">Detected:</span>
      {#each detectedTrades as trade (trade)}
        <span
          class="rounded-md border border-[var(--accent-blueprint)]/30 bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-blueprint)]"
          in:fade={{ duration: 180 }}
        >
          {trade}
        </span>
      {/each}
    </div>
  {/if}

  <!-- Pipeline steps -->
  <ol class="space-y-2.5">
    {#each STAGES as stage, i (stage.id)}
      {@const liveStatus = streamState?.isLive ? streamState.stageStatuses[stage.id] : undefined}
      {@const done = liveStatus ? liveStatus === "done" : i < activeIndex}
      {@const active = liveStatus ? liveStatus === "active" : i === activeIndex}
      {@const liveLabel = streamState?.isLive ? streamState.stageLabels[stage.id] : undefined}
      <li
        class="flex items-start gap-3 rounded-lg px-2.5 py-2 transition-colors duration-200 {active
          ? 'bg-[var(--bg-subtle)]/80'
          : ''}"
      >
        <div
          class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all duration-200 {done
            ? 'border-[var(--status-reusable)] bg-[var(--status-reusable-soft)] text-[var(--status-reusable)]'
            : active
              ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)]/50'}"
        >
          {#if done}
            <Check class="h-3 w-3" />
          {:else if active}
            <Loader2 class="h-3 w-3 animate-spin" />
          {:else}
            <span class="h-1.5 w-1.5 rounded-full bg-current"></span>
          {/if}
        </div>
        <div class="min-w-0 flex-1">
          <div
            class="text-xs font-semibold transition-colors {done || active
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]/70'}"
          >
            {liveLabel ?? stage.label}
          </div>
          <div class="text-[11px] text-[var(--text-secondary)]">
            {stage.detail}
          </div>
        </div>
        {#if done}
          <span class="font-mono-num text-[11px] font-medium text-[var(--status-reusable)]">done</span>
        {:else if active}
          <span class="font-mono-num text-[11px] font-medium text-[var(--accent-blueprint)]">working</span>
        {/if}
      </li>
    {/each}
  </ol>

  <!-- Live extracted facts or subtle blueprint skeleton preview -->
  {#if streamState && (streamState.parsedItems.length > 0 || streamState.computedTasks.length > 0)}
    <div class="space-y-2.5 border-t border-[var(--border-structural)] pt-4" in:fade={{ duration: 180 }}>
      {#if streamState.parsedItems.length > 0}
        <div class="flex flex-wrap gap-1.5">
          {#each streamState.parsedItems as item (item.key)}
            <span
              class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
              in:fly={{ y: 4, duration: 180 }}
            >
              {item.label}
            </span>
          {/each}
        </div>
      {/if}
      {#if streamState.computedTasks.length > 0}
        <div class="grid gap-2 sm:grid-cols-2">
          {#each streamState.computedTasks as ct, idx (`${ct.room}-${idx}`)}
            <div
              class="flex items-center justify-between gap-2 rounded-lg border border-[var(--status-reusable)]/35 bg-[var(--status-reusable-soft)]/50 px-3 py-2 text-xs"
              in:fly={{ y: 6, duration: 200 }}
            >
              <span class="truncate font-semibold text-[var(--text-primary)]">{ct.room} · {ct.title}</span>
              <span class="font-mono-num shrink-0 font-bold text-[var(--status-reusable)]">{ct.headline}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <div class="grid gap-3 border-t border-[var(--border-structural)] pt-4 sm:grid-cols-2" aria-hidden="true">
      <div class="agent-skeleton h-20 rounded-xl"></div>
      <div class="agent-skeleton h-20 rounded-xl"></div>
    </div>
  {/if}

  <div class="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
    <ShieldCheck class="h-3.5 w-3.5 shrink-0 text-[var(--status-reusable)]" />
    <span>AI extracts SI dimensions only; deterministic calculators compute final material counts.</span>
  </div>
</div>

<style>
  .agent-thinking-card {
    border-left: 3px solid var(--accent-blueprint);
  }
  .agent-pulse-dot {
    display: inline-block;
    height: 8px;
    width: 8px;
    border-radius: 9999px;
    background: var(--accent-blueprint);
    animation: agent-pulse 1.3s ease-in-out infinite;
  }
  .agent-progress-fill {
    transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .agent-skeleton {
    background: linear-gradient(
      90deg,
      var(--bg-subtle) 25%,
      color-mix(in srgb, var(--border-structural) 55%, var(--bg-subtle)) 50%,
      var(--bg-subtle) 75%
    );
    background-size: 200% 100%;
    animation: agent-shimmer 1.6s ease-in-out infinite;
  }
  @keyframes agent-pulse {
    0%, 100% {
      transform: scale(1);
      opacity: 1;
    }
    50% {
      transform: scale(1.35);
      opacity: 0.55;
    }
  }
  @keyframes agent-shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .agent-pulse-dot,
    .agent-skeleton {
      animation: none;
    }
    .agent-progress-fill {
      transition: none;
    }
  }
</style>
