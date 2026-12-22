<script lang="ts">
  import { lineAmount, unitKey, readPrice, priceSummary, editPrice } from "../../lib/pricing";
  import StudioLinks from "./StudioLinks.svelte";
  import AgentThinkingPanel, { type StreamThinkingState } from "./AgentThinkingPanel.svelte";
  import { onMount, tick } from "svelte";
  import { fade, fly, slide } from "svelte/transition";
  import {
    ArrowUpRight,
    Bot,
    Check,
    ChevronDown,
    ExternalLink,
    FileDown,
    FolderPlus,
    Info,
    Loader2,
    RotateCcw,
    Send,
    Sparkles,
  } from "@lucide/svelte";
  import {
    AI_TAKEOFF_EXAMPLES,
    repriceAgentEstimate,
    type AgentCalcTask,
    type AgentExecutionResult,
    formatLinear,
    formatMm,
    parseProjectBrief,
    type AgentEstimatePlan,
    type MarketStandard,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { AgentQuotaError, runEstimatingAgentWithAi, type AgentStreamEvent } from "../../lib/ai-client";
  import {
    addItemsToActiveProject,
    createProjectWithQuoteAndItems,
    listPriceBookEntries,
    normalizeMaterialKey,
    type BomSourceTool,
  } from "../../lib/db";
  import { downloadAiTakeoffPdf } from "../../lib/pdf-export";
  import { getRetailerLinks } from "../../lib/retailers";

  const AGENT_PRESETS: Record<MarketStandard, Array<{ label: string; prompt: string }>> = {
    us: [
      {
        label: "8×10 Bath Remodel",
        prompt:
          "Bathroom 8x10 ft with 8 ft ceiling (1 door, 1 window): floor tile, moisture drywall, paint, 20 hrs labor at $85/hr, 20% markup for client Jordan.",
      },
      {
        label: "Basement + Patio",
        prompt:
          "Finish a 12x16 ft basement bedroom (8 ft ceiling, 1 door, no windows, drywall, insulation, paint, flooring) plus pour a 12x16 ft 4-inch concrete patio slab outside. Add 15% markup.",
      },
      {
        label: "Deck + Fence",
        prompt:
          "Build a 12x16 ft backyard deck plus 60 ft long, 6 ft high wood privacy fence with 1 gate, 24 hours labor at $80/hr and 15% material markup.",
      },
    ],
    uk: [
      {
        label: "2.5×3 m Bath Refurb",
        prompt:
          "Bathroom 2.5x3.0 m (2.4 m ceiling, 1 door, no windows): porcelain tile, drywall, bathroom paint, 18 hrs labor at £55/hr, 20% markup for client Oliver.",
      },
      {
        label: "Patio + Decking",
        prompt:
          "4x5 m 100 mm concrete slab base plus a 4x3 m timber garden deck, 15% markup.",
      },
      {
        label: "Loft + Bedroom",
        prompt:
          "4x4 m bedroom repaint (2.4 m walls, 2 coats) plus 4x5 m attic insulation, 12 hrs labor at £50/hr.",
      },
    ],
    eu: [
      {
        label: "3×2.5 m Bad + Angebot",
        prompt:
          "Bathroom 3x2.5 m (2.5 m ceiling, 1 door, no windows): porcelain floor tile, GKBI drywall, bath paint, 18 hrs labor at €60/hr, 20% markup for client Lukas.",
      },
      {
        label: "Betonplatte + Terrasse",
        prompt:
          "Pour a 4x5 m concrete terrace slab (120 mm thick) and build an adjoining 5x3.5 m larch timber deck. Add 15% markup.",
      },
      {
        label: "Wohnzimmer Ausbau",
        prompt:
          "4x5 m living room with 2.6 m ceiling, 1 door and 2 windows: drywall walls & ceiling, 2-coat paint, and click laminate flooring, 20 hrs labor.",
      },
    ],
  };

  let promptText = $state<string>(AI_TAKEOFF_EXAMPLES.us[0]!);
  let activePrompt = $state<string>("");
  let activeIsFollowUp = $state(false);
  let followUpText = $state<string>("");
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let preservePromptOnNextMarketSwitch = $state(false);
  let addedMessage = $state<string | null>(null);
  let customPrices = $state<Record<string, number>>({});
  let showDetails = $state(false);
  let streamState = $state<StreamThinkingState>({
    isLive: false,
    stageStatuses: {},
    stageLabels: {},
    parsedItems: [],
    computedTasks: [],
  });

  function switchToEuMetric() {
    preservePromptOnNextMarketSwitch = true;
    regionStore.applyRegionPreset("eu");
  }

  function resetStreamState() {
    streamState = {
      isLive: false,
      stageStatuses: {},
      stageLabels: {},
      parsedItems: [],
      computedTasks: [],
    };
  }

  function handleStreamEvent(evt: AgentStreamEvent) {
    if (evt.type === "stage") {
      streamState = {
        ...streamState,
        isLive: true,
        stageStatuses: { ...streamState.stageStatuses, [evt.id]: evt.status },
        stageLabels: { ...streamState.stageLabels, [evt.id]: evt.label },
      };
    } else if (evt.type === "parsed") {
      if (streamState.parsedItems.some((p) => p.key === evt.key)) return;
      streamState = {
        ...streamState,
        isLive: true,
        parsedItems: [...streamState.parsedItems, { key: evt.key, label: evt.label }],
      };
    } else if (evt.type === "task") {
      streamState = {
        ...streamState,
        isLive: true,
        computedTasks: [...streamState.computedTasks, { room: evt.room, title: evt.title, headline: evt.headline }],
      };
    }
  }

  // Pro Preview Estimating Agent State
  let agentReady = $state(false);
  let agentLoading = $state(false);
  let agentError = $state<string | null>(null);
  let agentPlan = $state<AgentEstimatePlan | null>(null);
  let agentHistory = $state<Array<{ role: "user" | "assistant"; content: string }>>([]);
  let freeQuota = $state<{ remaining: number; limit: number } | null>(null);
  let matchedPrices = $state(0);
  let agentExecution = $state.raw<AgentExecutionResult | null>(null);

  const missingPrices = $derived(
    agentExecution?.combinedItems.filter((i) => i.purchaseCount > 0 && !i.priceEntered).length ?? 0,
  );
  const pricedCount = $derived(
    (agentExecution?.combinedItems.length ?? 0) - missingPrices,
  );
  const pricingPct = $derived(
    agentExecution && agentExecution.combinedItems.length > 0
      ? Math.round((pricedCount / agentExecution.combinedItems.length) * 100)
      : 0,
  );
  const hasAnyPricing = $derived(
    Boolean(
      agentExecution &&
        (pricedCount > 0 || agentExecution.quote.laborTotal > 0),
    ),
  );

  function setAgentPrice(id: string, field: HTMLInputElement) {
    if (!agentExecution) return;
    const value = readPrice(field);
    const tasks = agentExecution.tasks.map((t) => ({
      ...t,
      items: t.items.map((i) =>
        i.id === id ? { ...i, priceEntered: value != null, unitPrice: value ?? 0 } : i,
      ),
    }));
    agentExecution = repriceAgentEstimate({ ...agentExecution, tasks }, () => undefined);
  }

  let creatingProject = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const examples = $derived(AI_TAKEOFF_EXAMPLES[market]);
  const presets = $derived(AGENT_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);
  const unitBadge = $derived(
    unitSystem === "metric"
      ? `${market.toUpperCase()} · metric (m / mm)`
      : `${market.toUpperCase()} · imperial (ft / in)`,
  );
  const promptLooksMetric = $derived(
    unitSystem !== "metric" && /\b\d+(?:[.,]\d+)?\s*(?:mm|cm|m|м|мм|см)\b/i.test(promptText),
  );

  const offlineResult = $derived(parseProjectBrief(promptText, market, unitSystem));

  function pluralize(count: number, one: string, many = `${one}s`): string {
    return `${count} ${count === 1 ? one : many}`;
  }

  function cleanSubMetric(raw: string): string {
    return raw.replace(/\balt\b/gi, "").replace(/\s*·\s*·\s*/g, " · ").replace(/\s{2,}/g, " ").trim();
  }

  function getTaskRectPreview(task: AgentCalcTask | undefined): {
    wMm: number;
    hMm: number;
    depthLabel?: string;
    boxW: number;
    boxH: number;
  } | null {
    if (!task) return null;
    const rec = task as Record<string, unknown>;
    const w =
      typeof rec.lengthMm === "number"
        ? rec.lengthMm
        : typeof rec.roomLengthMm === "number"
          ? rec.roomLengthMm
          : typeof rec.deckLengthMm === "number"
            ? rec.deckLengthMm
            : typeof rec.patioLengthMm === "number"
              ? rec.patioLengthMm
              : typeof rec.areaLengthMm === "number"
                ? rec.areaLengthMm
                : typeof rec.buildingLengthMm === "number"
                  ? rec.buildingLengthMm
                  : typeof rec.wallLengthMm === "number"
                    ? rec.wallLengthMm
                    : 0;
    const h =
      typeof rec.widthMm === "number"
        ? rec.widthMm
        : typeof rec.roomWidthMm === "number"
          ? rec.roomWidthMm
          : typeof rec.deckWidthMm === "number"
            ? rec.deckWidthMm
            : typeof rec.patioWidthMm === "number"
              ? rec.patioWidthMm
              : typeof rec.areaWidthMm === "number"
                ? rec.areaWidthMm
                : typeof rec.buildingWidthMm === "number"
                  ? rec.buildingWidthMm
                  : typeof rec.wallHeightMm === "number"
                    ? rec.wallHeightMm
                    : 0;
    if (w <= 0 || h <= 0) return null;
    const maxW = 104;
    const maxH = 62;
    const scale = Math.min(maxW / Math.max(w, 1), maxH / Math.max(h, 1));
    const boxW = Math.max(36, Math.round(w * scale));
    const boxH = Math.max(24, Math.round(h * scale));
    const depth =
      typeof rec.thicknessMm === "number"
        ? `Depth ${formatMm(rec.thicknessMm, unitSystem)}`
        : typeof rec.ceilingHeightMm === "number"
          ? `Ceiling ${formatMm(rec.ceilingHeightMm, unitSystem)}`
          : typeof rec.wallHeightMm === "number" && typeof rec.roomWidthMm === "number"
            ? `Walls ${formatMm(rec.wallHeightMm, unitSystem)}`
            : undefined;
    return { wMm: w, hMm: h, depthLabel: depth, boxW, boxH };
  }

  function quickRefinesFor(exec: AgentExecutionResult): string[] {
    const tools = new Set(exec.tasks.map((t) => t.tool));
    const out: string[] = [];
    if (tools.has("concrete")) {
      out.push("Switch to ready-mix concrete");
      out.push("Add rebar and gravel sub-base");
    }
    if (tools.has("tile") || tools.has("drywall") || tools.has("room_bundle")) {
      out.push("Add 12 hours labor and 15% markup");
    }
    if (out.length < 3) out.push("Add 15% material markup");
    if (out.length < 3) out.push("Add 8% sales tax");
    return out.slice(0, 3);
  }

  function formatDimLabel(key: string): string {
    return key
      .slice(0, -2)
      .replace(/[A-Z]/g, (c) => " " + c.toLowerCase())
      .replace(/^./, (c) => c.toUpperCase());
  }

  function resetEstimate() {
    agentPlan = null;
    agentExecution = null;
    agentHistory = [];
    agentError = null;
    followUpText = "";
    addedMessage = null;
    showDetails = false;
  }

  const pricing = $derived(priceSummary(offlineResult.combinedMaterials, customPrices, currencySymbol));

  async function runAgent(userPrompt: string, isFollowUp = false) {
    const clean = userPrompt.trim();
    if (!clean || agentLoading) return;
    const requestMarket = market;
    const requestUnits = unitSystem;
    const brief = promptText;
    const stale = () => market !== requestMarket || unitSystem !== requestUnits || brief !== promptText;
    activePrompt = clean;
    activeIsFollowUp = isFollowUp;
    resetStreamState();
    agentLoading = true;
    agentError = null;
    await tick();
    const estimateEl = document.getElementById("estimate");
    if (estimateEl && (estimateEl.getBoundingClientRect().top < 0 || estimateEl.getBoundingClientRect().top > innerHeight / 2)) {
      estimateEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    try {
      const res = await runEstimatingAgentWithAi({
        prompt: clean,
        marketStandard: market,
        unitSystem,
        history: isFollowUp ? agentHistory : [],
        onProgress: handleStreamEvent,
      });
      freeQuota = res.freeQuota;
      const prices = res.execution ? await listPriceBookEntries(requestMarket) : [];
      if (stale()) return;
      let matched = 0;
      agentExecution = res.execution
        ? repriceAgentEstimate(res.execution, (item) => {
            const key = normalizeMaterialKey(item.name);
            if (isFollowUp) {
              const previous = agentExecution?.combinedItems.find(
                (i) =>
                  i.id === item.id &&
                  i.name === item.name &&
                  i.room === item.room &&
                  i.packSizeLabel === item.packSizeLabel &&
                  unitKey(i.purchaseUnitLabel) === unitKey(item.purchaseUnitLabel),
              );
              if (previous) return previous.priceEntered ? previous.unitPrice : undefined;
            }
            const entry = prices.find(
              (p) =>
                p.normalizedName === key &&
                p.currencyCode === regionStore.config.currency &&
                unitKey(p.unitLabel) === unitKey(item.purchaseUnitLabel) &&
                Number.isFinite(p.unitPrice) &&
                p.unitPrice >= 0,
            );
            if (entry) matched++;
            return entry?.unitPrice;
          })
        : null;
      matchedPrices = matched;
      agentPlan = res.plan;
      const assistantSummary = JSON.stringify({
        projectName: res.plan.projectName,
        clientName: res.plan.clientName,
        clarifyingQuestions: res.plan.clarifyingQuestions,
        tasks: res.plan.tasks,
        quoteTerms: res.plan.quoteTerms,
      });
      agentHistory = isFollowUp
        ? [...agentHistory, { role: "user", content: clean }, { role: "assistant", content: assistantSummary }]
        : [
            { role: "user", content: clean },
            { role: "assistant", content: assistantSummary },
          ];
      if (isFollowUp) followUpText = "";
      await tick();
      const result = document.getElementById("estimate");
      if (result && (result.getBoundingClientRect().top < 0 || result.getBoundingClientRect().top > innerHeight / 2)) {
        result.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (err) {
      if (err instanceof AgentQuotaError) freeQuota = { remaining: 0, limit: 3 };
      if (stale()) return;
      agentError = err instanceof Error ? err.message : "Could not reach the estimating service.";
      if (isFollowUp) {
        await tick();
        document.getElementById("agent-error")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    } finally {
      agentLoading = false;
    }
  }

  async function handleCreateProjectAndOpenQuote() {
    if (!agentPlan || !agentExecution || creatingProject) return;
    creatingProject = true;
    try {
      const qt = agentExecution.quote.input;
      const { project, persisted } = await createProjectWithQuoteAndItems({
        name: agentPlan.projectName || "AI Agent Remodel Quote",
        marketStandard: market,
        quoteSettings: {
          companyName: "",
          clientName: agentPlan.clientName || "",
          quoteNumber: `Q-${String(Date.now()).slice(-4)}`,
          validDays: 30,
          markupPercent: qt.markupPercent,
          laborHours: qt.laborHours,
          laborRate: qt.laborRate,
          laborFlatFee: qt.laborFlatFee,
          taxPercent: qt.taxPercent,
          taxLabor: qt.taxLabor,
          notes:
            agentPlan.quoteTerms?.notes?.trim() ||
            agentPlan.summary ||
            "Multi-trade material takeoff and labor estimate generated with Rookberry SI calculators.",
        },
        items: agentExecution.combinedItems.map((i) => ({
          sourceTool: (i.sourceTool as BomSourceTool) || "ai-takeoff",
          room: i.room,
          name: i.name,
          category: i.category,
          purchaseCount: i.purchaseCount,
          purchaseUnitLabel: i.purchaseUnitLabel,
          packSizeLabel: i.packSizeLabel,
          exactLabel: i.exactLabel,
          unitPrice: i.unitPrice,
          priceEntered: i.priceEntered === true,
        })),
      });
      if (!persisted) throw new Error("Storage unavailable");
      window.location.href = `/projects?tab=quote&project=${encodeURIComponent(project.id)}`;
    } catch {
      agentError = "Could not save this estimate. Check browser storage and try again.";
    } finally {
      creatingProject = false;
    }
  }

  async function handleExportPdf() {
    await downloadAiTakeoffPdf({
      result: offlineResult,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      customPrices,
    });
  }

  async function handleAddCombinedToProject() {
    const sourceItems = agentExecution ? agentExecution.combinedItems : offlineResult.combinedMaterials;
    if (sourceItems.length === 0) return;
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "ai-takeoff",
      sourceItems.map((item) => ({
        room: "room" in item ? item.room : undefined,
        name: item.name,
        category: item.category,
        purchaseCount: item.purchaseCount,
        purchaseUnitLabel: item.purchaseUnitLabel,
        packSizeLabel: item.packSizeLabel,
        exactLabel: "exactLabel" in item ? item.exactLabel : item.exactQtyLabel,
        unitPrice: "unitPrice" in item ? item.unitPrice : customPrices[item.id] ?? 0,
        priceEntered: "unitPrice" in item ? !!item.priceEntered : customPrices[item.id] != null,
      })),
      !agentExecution,
    );
    if (!persisted) {
      agentError = "Could not add items. Check browser storage and try again.";
      return;
    }
    regionStore.setBomCount(totalCount);
    addedMessage = `Added ${sourceItems.length} items`;
    setTimeout(() => (addedMessage = null), 2400);
  }

  onMount(() => {
    agentReady = true;
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }
    lastMarketSynced = regionStore.marketStandard;
    const briefParam = params.get("brief");
    promptText =
      briefParam && briefParam.trim().length > 0
        ? briefParam.trim()
        : AI_TAKEOFF_EXAMPLES[regionStore.marketStandard][0]!;
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (agentExecution && agentExecution.unitSystem !== unitSystem) resetEstimate();
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      if (preservePromptOnNextMarketSwitch) {
        preservePromptOnNextMarketSwitch = false;
      } else {
        promptText = AI_TAKEOFF_EXAMPLES[currentMarket][0]!;
      }
      customPrices = {};
      resetEstimate();
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />

  <!-- Right Control Rail: Compact Brief Composer -->
  <section id="dimensions" class="studio-controls space-y-4" aria-label="AI Estimating Agent brief input">
    <div class="space-y-1.5 border-b border-[var(--border-structural)] pb-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-brass)]">
          <Bot class="h-3.5 w-3.5" />
          Estimating Agent
        </span>
        <a
          href="/pro"
          class="font-mono-num text-[11px] font-semibold text-[var(--accent-blueprint)] hover:underline"
          title="Each request, including a follow-up, uses a run. Resets at midnight UTC."
        >
          {freeQuota ? `${freeQuota.remaining}/${freeQuota.limit} runs left today` : "3 free runs/day"}
        </a>
      </div>
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Describe your project</h2>
      <p class="text-xs leading-relaxed text-[var(--text-secondary)]">
        Write dimensions and trades in plain language. Your Price Book stays local in this browser.
      </p>
    </div>

    <div class="space-y-2">
      <div class="flex items-center justify-between text-xs">
        <span class="font-medium text-[var(--text-secondary)]">Quick templates</span>
        <span class="font-mono-num text-[11px] text-[var(--text-secondary)]">{unitBadge}</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        {#each presets as preset (preset.label)}
          <button
            type="button"
            disabled={!agentReady || agentLoading}
            onclick={() => {
              resetEstimate();
              promptText = preset.prompt;
            }}
            class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-blueprint)] hover:bg-[var(--accent-blueprint-soft)]/50 disabled:opacity-50"
          >
            {preset.label}
          </button>
        {/each}
        {#each examples.slice(0, 1) as example (example)}
          <button
            type="button"
            disabled={!agentReady || agentLoading}
            onclick={() => {
              resetEstimate();
              promptText = example;
            }}
            class="w-full rounded-lg border border-dashed border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-left text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-blueprint)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            {example}
          </button>
        {/each}
      </div>
    </div>

    <label class="flex flex-col gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
      <span>Project scope, dimensions, markup &amp; labor</span>
      <textarea
        rows={4}
        disabled={!agentReady || agentLoading}
        maxlength="3000"
        oninput={resetEstimate}
        bind:value={promptText}
        placeholder="e.g. 8x10 bathroom with tile, greenboard, paint + 12x16 backyard deck, 24 hrs labor at $85/hr, 20% markup..."
        class="field-input w-full resize-y px-3 py-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
      ></textarea>
      <div class="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
        <span>Include units (ft/in or m/mm) and openings</span>
        <span class="font-mono-num">{promptText.length}/3000</span>
      </div>
    </label>

    {#if promptLooksMetric}
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--accent-blueprint)]/30 bg-[var(--accent-blueprint-soft)]/45 px-3 py-2 text-[11px] leading-relaxed text-[var(--text-primary)]" transition:slide={{ duration: 160 }}>
        <span>
          Your brief uses metric units, while units are set to <strong>{unitBadge}</strong>.
        </span>
        <button
          type="button"
          onclick={switchToEuMetric}
          class="inline-flex min-h-[36px] shrink-0 items-center rounded-full border border-[var(--accent-blueprint)]/60 bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-bold text-[var(--accent-blueprint)] transition-colors hover:bg-[var(--accent-blueprint)] hover:text-[var(--accent-blueprint-fg)]"
        >
          Switch to EU metric
        </button>
      </div>
    {/if}

    <button
      type="button"
      disabled={!agentReady || agentLoading || !promptText.trim()}
      onclick={() => void runAgent(promptText, false)}
      class="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-blueprint)] px-4 py-2.5 text-xs font-bold text-[var(--accent-blueprint-fg)] shadow-sm transition-all hover:opacity-95 disabled:opacity-55"
    >
      {#if !agentReady}
        Loading estimator…
      {:else if agentLoading}
        <Loader2 class="h-4 w-4 animate-spin" />
        Working on estimate…
      {:else}
        <Sparkles class="h-4 w-4" />
        {agentPlan ? "Re-run estimate" : "Assemble estimate"}
      {/if}
    </button>

    {#if agentError}
      <div
        id="agent-error"
        role="alert"
        class="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
        transition:slide={{ duration: 160 }}
      >
        <Info class="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{agentError}</span>
      </div>
    {/if}

    {#if agentHistory.length > 2}
      <div class="space-y-1.5 border-t border-[var(--border-structural)] pt-3 text-xs">
        <span class="font-medium text-[var(--text-secondary)]">Conversation steps</span>
        <ul class="space-y-1">
          {#each agentHistory.filter((h) => h.role === "user") as msg, i (i)}
            <li class="truncate rounded-md bg-[var(--bg-subtle)]/70 px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
              <span class="font-mono-num mr-1.5 font-semibold text-[var(--text-primary)]">{i + 1}.</span>{msg.content}
            </li>
          {/each}
        </ul>
      </div>
    {:else if !agentPlan && !agentLoading}
      <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/65 p-3 text-xs">
        <div class="mb-1.5 font-semibold text-[var(--text-primary)]">Instant local preview</div>
        <div class="font-mono-num flex flex-wrap gap-1.5 text-[11px] text-[var(--text-secondary)]">
          <span class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5">
            L×W {formatMm(offlineResult.parsed.lengthMm, unitSystem)} × {formatMm(offlineResult.parsed.widthMm, unitSystem)}
          </span>
          <span class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5">
            H {formatMm(offlineResult.parsed.heightMm, unitSystem)}
          </span>
          <span class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5">
            Run {formatLinear(offlineResult.parsed.runDistanceMm / 1000, unitSystem)}
          </span>
        </div>
      </div>
    {/if}
  </section>

  <!-- Left Main Canvas: Live Working Pipeline OR Clean Structured Estimate -->
  <section id="estimate" class="studio-output scroll-mt-20 space-y-5 [overflow-wrap:anywhere]" aria-label="Multi-trade takeoff estimate">
    {#if agentLoading}
      <AgentThinkingPanel prompt={activePrompt || promptText} isFollowUp={activeIsFollowUp} {streamState} />
    {:else if agentPlan}
      <!-- Clean AI Agent Result View -->
      <div class="surface-card space-y-5 p-5 sm:p-6" in:fly={{ y: 10, duration: 240 }}>
        <!-- Header -->
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-structural)] pb-4">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              {#if agentExecution}
                <span class="inline-flex items-center gap-1 rounded-full bg-[var(--status-reusable-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-reusable)]">
                  <Check class="h-3 w-3" />
                  Takeoff ready
                </span>
                <span class="text-[var(--text-secondary)]">
                  {pluralize(agentExecution.tasks.length, "trade")} · {pluralize(agentExecution.combinedItems.length, "material line")}
                </span>
              {:else}
                <span class="rounded-full bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-brass)]">
                  Needs clarification
                </span>
              {/if}
              {#if agentPlan.clientName}
                <span class="text-[var(--text-secondary)]">for <strong class="text-[var(--text-primary)]">{agentPlan.clientName}</strong></span>
              {/if}
            </div>
            <h3 class="text-xl font-bold tracking-tight text-[var(--text-primary)]">{agentPlan.projectName}</h3>
            {#if agentPlan.summary}
              <p class="text-xs leading-relaxed text-[var(--text-secondary)]">{agentPlan.summary}</p>
            {/if}
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              onclick={() => (showDetails = !showDetails)}
              class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-expanded={showDetails}
            >
              Details
              <ChevronDown class="h-3.5 w-3.5 transition-transform {showDetails ? 'rotate-180' : ''}" />
            </button>
            <button
              type="button"
              disabled={agentLoading}
              onclick={resetEstimate}
              class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw class="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>

        {#if showDetails}
          <div
            class="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/65 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]"
            transition:slide={{ duration: 180 }}
          >
            <span>Engine: <strong class="text-[var(--text-primary)]">Rookberry AI + SI core</strong></span>
            <span>Units: <strong class="font-mono-num text-[var(--text-primary)]">{unitBadge}</strong></span>
            <span>Price Book matches: <strong class="font-mono-num text-[var(--text-primary)]">{matchedPrices}/{agentExecution?.combinedItems.length ?? 0}</strong></span>
            <span>Quantities computed by deterministic SI calculators (not by the LLM).</span>
          </div>
        {/if}

        {#if agentExecution}
          {@const terms = agentExecution.quote.input}

          <!-- Task cards with proportional blueprint mini-diagrams -->
          <div class="grid grid-cols-1 gap-3 {agentExecution.tasks.length > 1 ? 'md:grid-cols-2' : ''}">
            {#each agentExecution.tasks as t, idx (idx)}
              {@const taskPlan = agentPlan.tasks[idx]}
              {@const preview = getTaskRectPreview(taskPlan)}
              {@const dimensions = Object.entries(taskPlan ?? {}).filter(([key, value]) => key.endsWith("Mm") && typeof value === "number" && !key.startsWith("tile"))}
              <a
                href={t.prefillHref || undefined}
                class="group flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-4 transition-colors hover:border-[var(--accent-blueprint)] sm:flex-row sm:items-center"
              >
                <div class="min-w-0 flex-1 space-y-1.5">
                  <div class="flex items-center gap-2">
                    <span class="rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-blueprint)]">
                      {t.room}
                    </span>
                    <span class="text-xs font-medium text-[var(--text-secondary)]">{t.title}</span>
                  </div>
                  <div class="font-mono-num text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {t.headline}
                  </div>
                  <div class="text-xs text-[var(--text-secondary)]">{cleanSubMetric(t.subMetric)}</div>
                  {#if dimensions.length > 0}
                    <div class="flex flex-wrap gap-1.5 pt-1">
                      {#each dimensions as [name, value]}
                        <span class="font-mono-num rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                          {formatDimLabel(name)}: <strong class="text-[var(--text-primary)]">{formatMm(Number(value), unitSystem)}</strong>
                        </span>
                      {/each}
                    </div>
                  {/if}
                </div>

                <div class="flex shrink-0 items-center gap-3">
                  {#if preview}
                    <div class="flex flex-col items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2">
                      <svg
                        width={preview.boxW + 12}
                        height={preview.boxH + 12}
                        viewBox={`0 0 ${preview.boxW + 12} ${preview.boxH + 12}`}
                        role="img"
                        aria-label={`${t.room} proportional footprint`}
                        class="text-[var(--accent-blueprint)]"
                      >
                        <rect
                          x="6"
                          y="6"
                          width={preview.boxW}
                          height={preview.boxH}
                          rx="3"
                          fill="var(--accent-blueprint-soft)"
                          stroke="currentColor"
                          stroke-width="1.75"
                        />
                        <line
                          x1="6"
                          y1={preview.boxH + 10}
                          x2={preview.boxW + 6}
                          y2={preview.boxH + 10}
                          stroke="currentColor"
                          stroke-opacity="0.45"
                          stroke-width="1"
                        />
                      </svg>
                      {#if preview.depthLabel}
                        <span class="font-mono-num text-[10px] text-[var(--text-secondary)]">{preview.depthLabel}</span>
                      {/if}
                    </div>
                  {/if}
                  {#if t.prefillHref}
                    <ArrowUpRight class="h-4 w-4 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-blueprint)]" />
                  {/if}
                </div>
              </a>
            {/each}
          </div>

          <!-- Adaptive Pricing Summary (no ugly blank dashes when completely unpriced!) -->
          <div class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="font-semibold text-[var(--text-primary)]">
                {#if missingPrices === 0}
                  All {pluralize(agentExecution.combinedItems.length, "item")} priced
                {:else if pricedCount === 0}
                  Pricing readiness · Enter supplier prices below
                {:else}
                  Pricing draft · {pricedCount} of {agentExecution.combinedItems.length} items priced
                {/if}
              </div>
              <span class="font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
                {pricingPct}% priced
              </span>
            </div>

            <div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-structural)]/65">
              <div
                class="h-full rounded-full transition-all duration-300 {missingPrices === 0
                  ? 'bg-[var(--status-reusable)]'
                  : 'bg-[var(--accent-blueprint)]'}"
                style={`width: ${pricingPct}%;`}
              ></div>
            </div>

            {#if hasAnyPricing}
              <div class="grid grid-cols-2 gap-3 pt-1 xl:grid-cols-4" transition:slide={{ duration: 180 }}>
                <div>
                  <div class="text-[11px] text-[var(--text-secondary)]">Priced materials</div>
                  <div class="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {pricedCount === 0 ? `${currencySymbol}0.00` : `${currencySymbol}${agentExecution.quote.rawMaterialCost.toFixed(2)}`}
                  </div>
                </div>
                <div>
                  <div class="text-[11px] text-[var(--text-secondary)]">Materials + {terms.markupPercent}% markup</div>
                  <div class="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {currencySymbol}{agentExecution.quote.clientMaterialTotal.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div class="text-[11px] text-[var(--text-secondary)]">
                    Labor ({terms.laborHours}h × {currencySymbol}{terms.laborRate}{terms.laborFlatFee ? ` + ${currencySymbol}${terms.laborFlatFee}` : ""})
                  </div>
                  <div class="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {currencySymbol}{agentExecution.quote.laborTotal.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div class="text-[11px] font-semibold text-[var(--accent-brass)]">
                    {missingPrices ? "Draft subtotal" : "Total"} incl. {terms.taxPercent}% {agentExecution.taxLabel}
                  </div>
                  <div class="font-mono-num text-lg font-extrabold text-[var(--accent-brass)]">
                    {currencySymbol}{agentExecution.quote.grandTotal.toFixed(2)}
                  </div>
                </div>
              </div>
            {:else}
              <p class="text-xs text-[var(--text-secondary)]">
                Quantities are locked from SI formulas. Add your local unit prices in the shopping list below to unlock the client total (markup {terms.markupPercent}%, {agentExecution.taxLabel} {terms.taxPercent}%).
              </p>
            {/if}
          </div>

          <!-- Primary Actions -->
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={agentLoading || creatingProject || agentExecution.combinedItems.length === 0}
              onclick={() => void handleCreateProjectAndOpenQuote()}
              class="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--accent-blueprint)] px-5 py-2 text-xs font-bold text-[var(--accent-blueprint-fg)] shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              <FolderPlus class="h-4 w-4" />
              {creatingProject ? "Saving Project…" : "Create Project & Quote"}
            </button>
            <button
              type="button"
              disabled={agentLoading || creatingProject}
              onclick={handleAddCombinedToProject}
              class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-blueprint)]"
            >
              {#if addedMessage}
                <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
                {addedMessage}
              {:else}
                Add to Current BOM
              {/if}
            </button>
          </div>
        {:else}
          <div role="status" class="space-y-2 rounded-xl border border-[var(--accent-blueprint)]/30 bg-[var(--accent-blueprint-soft)]/35 p-4 text-sm">
            <strong class="text-[var(--text-primary)]">A few details needed before calculating</strong>
            <ul class="list-disc space-y-1 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {#each agentPlan.clarifyingQuestions as question}
                <li>{question}</li>
              {/each}
            </ul>
          </div>
        {/if}

        <!-- Multi-Turn Follow-up Bar + Quick Refines -->
        <div class="space-y-2 border-t border-[var(--border-structural)] pt-4">
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void runAgent(followUpText, true);
            }}
            class="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              bind:value={followUpText}
              disabled={agentLoading}
              maxlength="3000"
              aria-label="Reply to the estimating agent"
              placeholder={agentExecution ? "Refine scope, e.g. switch to ready-mix or add 15% markup…" : "Answer the questions above…"}
              class="field-input min-w-0 basis-52 flex-1 px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={agentLoading || !followUpText.trim()}
              class="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-brass)] transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              <Send class="h-3.5 w-3.5" />
              {agentExecution ? "Refine" : "Continue"}
            </button>
          </form>

          {#if agentExecution && (!freeQuota || freeQuota.remaining > 0)}
            <div class="flex flex-wrap gap-1.5">
              {#each quickRefinesFor(agentExecution) as chip (chip)}
                <button
                  type="button"
                  disabled={agentLoading}
                  onclick={() => {
                    followUpText = chip;
                    void runAgent(chip, true);
                  }}
                  class="rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-blueprint)] hover:text-[var(--text-primary)] disabled:opacity-45"
                >
                  + {chip}
                </button>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <!-- Structured Material Shopping Table -->
      {#if agentExecution}
        <div class="surface-card space-y-3 p-5 sm:p-6" in:fade={{ duration: 220 }}>
          <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-structural)] pb-3">
            <h3 class="text-sm font-semibold text-[var(--text-primary)]">
              Material shopping list ({pluralize(agentExecution.combinedItems.length, "line")})
            </h3>
            <span class="font-mono-num text-xs font-semibold text-[var(--text-secondary)]">
              {pricedCount === 0
                ? "Add unit prices"
                : `Materials base: ${currencySymbol}${agentExecution.quote.rawMaterialCost.toFixed(2)}`}
            </span>
          </div>

          <div class="space-y-2">
            {#each agentExecution.combinedItems as item (item.id)}
              {@const unitPrice = item.unitPrice}
              <div
                class="flex flex-col justify-between gap-3 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-3 transition-colors sm:flex-row sm:items-center {item.priceEntered
                  ? 'border-l-[3px] border-l-[var(--status-reusable)]'
                  : ''}"
              >
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent-blueprint)]">
                      {item.purchaseCount} {item.purchaseUnitLabel}
                    </span>
                    <span class="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      {item.room}
                    </span>
                    <span class="text-sm font-semibold text-[var(--text-primary)]">{item.name}</span>
                  </div>
                  <p class="text-xs text-[var(--text-secondary)]">
                    {item.packSizeLabel} · Exact needed: <span class="font-mono-num">{item.exactLabel}</span>
                  </p>
                </div>

                <div class="flex items-center justify-end gap-3 self-end sm:self-center">
                  <label class="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <span class="font-mono-num">{currencySymbol}</span>
                    <input
                      type="number"
                      inputmode="decimal"
                      min="0"
                      max="1000000"
                      step="0.01"
                      placeholder="0.00"
                      class="field-input font-mono-num w-24 px-2.5 py-1.5 text-right text-xs text-[var(--text-primary)]"
                      aria-label={`Unit price for ${item.name} in ${item.room}`}
                      value={item.priceEntered ? item.unitPrice : ""}
                      oninput={(e) => setAgentPrice(item.id, e.currentTarget)}
                    />
                  </label>
                  <span class="font-mono-num w-20 text-right text-xs font-semibold text-[var(--text-primary)]">
                    {item.priceEntered
                      ? lineAmount(currencySymbol, item.purchaseCount, unitPrice)
                      : "Pending"}
                  </span>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    {:else}
      <!-- Instant Offline Brief Parser Output -->
      <div class="surface-card space-y-4 p-5 sm:p-6">
        <div class="studio-total">
          <div>
            <div class="text-xs font-medium text-[var(--text-secondary)]">
              Instant offline estimate ({pluralize(offlineResult.modules.length, "trade")} detected)
            </div>
            <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
              {pricing.label}
            </div>
            <div class="mt-1 text-xs text-[var(--text-secondary)]">
              {pluralize(offlineResult.combinedMaterials.length, "material line")} · Run the Estimating Agent for multi-room parsing and custom quote terms
            </div>
          </div>

          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              onclick={handleAddCombinedToProject}
              class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
            >
              {#if addedMessage}
                <Check class="h-3.5 w-3.5" />
                {addedMessage}
              {:else}
                <FolderPlus class="h-3.5 w-3.5" />
                Add Combined BOM
              {/if}
            </button>
            <button
              type="button"
              onclick={handleExportPdf}
              class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              <FileDown class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              PDF
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 {offlineResult.modules.length > 1 ? 'sm:grid-cols-2' : ''}">
          {#each offlineResult.modules as mod (mod.toolId)}
            <a
              href={mod.deepLinkHref}
              class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-3.5 transition-colors hover:border-[var(--accent-blueprint)]"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-blueprint)]">
                  {mod.badge}
                </span>
                <ArrowUpRight class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
              </div>
              <div class="mt-2 text-sm font-bold text-[var(--text-primary)]">{mod.title}</div>
              <div class="font-mono-num mt-0.5 text-lg font-bold text-[var(--accent-brass)]">{mod.headlineMetric}</div>
              <div class="mt-0.5 text-xs text-[var(--text-secondary)]">{mod.summary}</div>
            </a>
          {/each}
        </div>
      </div>

      <div class="surface-card space-y-3 p-5 sm:p-6">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">Combined shopping list</h3>
          <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
            {pricing.label}
          </span>
        </div>

        <div class="divide-y divide-[var(--border-structural)]">
          {#each offlineResult.combinedMaterials as item (item.id)}
            {@const unitPrice = customPrices[item.id]}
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
                    min="0"
                    max="1000000"
                    step="0.01"
                    inputmode="decimal"
                    placeholder="Price"
                    aria-label={`Unit price for ${item.name}`}
                    value={unitPrice ?? ""}
                    oninput={(e) => (customPrices = editPrice(customPrices, item.id, e.currentTarget))}
                    class="field-input font-mono-num w-24 px-2.5 py-1.5 text-right text-xs text-[var(--text-primary)]"
                  />
                </label>
                <span class="font-mono-num w-16 text-right text-xs font-semibold text-[var(--text-primary)]">
                  {lineAmount(currencySymbol, item.purchaseCount, unitPrice)}
                </span>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  </section>
</div>
