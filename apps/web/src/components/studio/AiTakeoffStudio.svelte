<script lang="ts">
  import { lineAmount, unitKey, readPrice, priceSummary, editPrice } from "../../lib/pricing";
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount, tick } from "svelte";
  import {
    ArrowUpRight,
    Bot,
    Check,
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
    type AgentExecutionResult,
    formatLinear,
    formatMm,
    parseProjectBrief,
    type AgentEstimatePlan,
    type MarketStandard,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { AgentQuotaError, runEstimatingAgentWithAi } from "../../lib/ai-client";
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
        label: "8×10 Bath Remodel + Client Quote",
        prompt:
          "Bathroom 8x10 ft with 8 ft ceiling (1 door, 1 window): floor tile, moisture drywall, paint, 20 hrs labor at $85/hr, 20% markup for client Jordan.",
      },
      {
        label: "Multi-Room Basement + Concrete Patio",
        prompt:
          "Finish a 12x16 ft basement bedroom (8 ft ceiling, 1 door, no windows, drywall, insulation, paint, flooring) plus pour a 12x16 ft 4-inch concrete patio slab outside. Add 15% markup.",
      },
      {
        label: "Cedar Deck + Fence Package",
        prompt:
          "Build a 12x16 ft backyard deck plus 60 ft long, 6 ft high wood privacy fence with 1 gate, 24 hours labor at $80/hr and 15% material markup.",
      },
    ],
    uk: [
      {
        label: "2.5×3.0 m Bath Refurb + Quote",
        prompt:
          "Bathroom 2.5x3.0 m (2.4 m ceiling, 1 door, no windows): porcelain tile, drywall, bathroom paint, 18 hrs labor at £55/hr, 20% markup for client Oliver.",
      },
      {
        label: "4×5 m Garden Patio + Decking",
        prompt:
          "4x5 m 100 mm concrete slab base plus a 4x3 m timber garden deck, 15% markup.",
      },
      {
        label: "Loft Insulation + Bedroom Paint",
        prompt:
          "4x4 m bedroom repaint (2.4 m walls, 2 coats) plus 4x5 m attic insulation, 12 hrs labor at £50/hr.",
      },
    ],
    eu: [
      {
        label: "3×2.5 m Bad + Fliesen + Angebot",
        prompt:
          "Bathroom 3x2.5 m (2.5 m ceiling, 1 door, no windows): porcelain floor tile, GKBI drywall, bath paint, 18 hrs labor at €60/hr, 20% markup for client Lukas.",
      },
      {
        label: "4×5 m Betonplatte + Terrasse",
        prompt:
          "Pour a 4x5 m concrete terrace slab (120 mm thick) and build an adjoining 5x3.5 m larch timber deck. Add 15% markup.",
      },
      {
        label: "4×5 m Wohnzimmer Ausbau",
        prompt:
          "4x5 m living room with 2.6 m ceiling, 1 door and 2 windows: drywall walls & ceiling, 2-coat paint, and click laminate flooring, 20 hrs labor.",
      },
    ],
  };

  let promptText = $state<string>(AI_TAKEOFF_EXAMPLES.us[0]!);
  let followUpText = $state<string>("");
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let addedMessage = $state<string | null>(null);
  let customPrices = $state<Record<string, number>>({});

  // Pro Preview Estimating Agent State
  let agentReady = $state(false);
  let agentLoading = $state(false);
  let agentError = $state<string | null>(null);
  let agentProvider = $state<string | null>(null);
  let agentPlan = $state<AgentEstimatePlan | null>(null);
  let agentHistory = $state<Array<{ role: "user" | "assistant"; content: string }>>([]);
  let freeQuota = $state<{ remaining: number; limit: number } | null>(null);
  let matchedPrices = $state(0);
  let agentExecution = $state.raw<AgentExecutionResult | null>(null);
  const missingPrices = $derived(agentExecution?.combinedItems.filter(i => i.purchaseCount > 0 && !i.priceEntered).length ?? 0);
  function setAgentPrice(id: string, field: HTMLInputElement) {
    if (!agentExecution) return;
    const value = readPrice(field);
    const tasks = agentExecution.tasks.map(t => ({
      ...t, items: t.items.map(i => i.id === id ? { ...i, priceEntered: value != null, unitPrice: value ?? 0 } : i),
    }));
    agentExecution = repriceAgentEstimate({ ...agentExecution, tasks }, () => undefined);
  }
  let creatingProject = $state(false);

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const examples = $derived(AI_TAKEOFF_EXAMPLES[market]);
  const presets = $derived(AGENT_PRESETS[market]);
  const currencySymbol = $derived(regionStore.config.currencySymbol);

  const offlineResult = $derived(parseProjectBrief(promptText, market, unitSystem));

  function resetEstimate() {
    agentPlan = null;
    agentExecution = null;
    agentHistory = [];
    agentError = null;
    followUpText = "";
    addedMessage = null;
  }

  const pricing = $derived(priceSummary(offlineResult.combinedMaterials, customPrices, currencySymbol));

  async function runAgent(userPrompt: string, isFollowUp = false) {
    const clean = userPrompt.trim();
    if (!clean || agentLoading) return;
    const requestMarket = market;
    const requestUnits = unitSystem;
    const brief = promptText;
    const stale = () => market !== requestMarket || unitSystem !== requestUnits || brief !== promptText;
    agentLoading = true;
    agentError = null;
    try {
      const res = await runEstimatingAgentWithAi({
        prompt: clean,
        marketStandard: market,
        unitSystem,
        history: isFollowUp ? agentHistory : [],
      });
      freeQuota = res.freeQuota;
      const prices = res.execution ? await listPriceBookEntries(requestMarket) : [];
      if (stale()) return;
      let matched = 0;
      agentExecution = res.execution ? repriceAgentEstimate(res.execution, item => {
        const key = normalizeMaterialKey(item.name);
        if (isFollowUp) {
          const previous = agentExecution?.combinedItems.find(i => i.id === item.id && i.name === item.name &&
            i.room === item.room && i.packSizeLabel === item.packSizeLabel && unitKey(i.purchaseUnitLabel) === unitKey(item.purchaseUnitLabel));
          if (previous) return previous.priceEntered ? previous.unitPrice : undefined;
        }
        const entry = prices.find(p => p.normalizedName === key && p.currencyCode === regionStore.config.currency &&
          unitKey(p.unitLabel) === unitKey(item.purchaseUnitLabel) && Number.isFinite(p.unitPrice) && p.unitPrice >= 0);
        if (entry) matched++;
        return entry?.unitPrice;
      }) : null;
      matchedPrices = matched;
      agentPlan = res.plan;
      agentProvider = res.provider;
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
        result.scrollIntoView({ block: "start" });
      }
    } catch (err) {
      if (err instanceof AgentQuotaError) freeQuota = { remaining: 0, limit: 3 };
      if (stale()) return;
      agentError = err instanceof Error ? err.message : "Could not reach the estimating service.";
      if (isFollowUp) {
        await tick();
        document.getElementById("agent-error")?.scrollIntoView({ block: "center" });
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
          notes: agentPlan.quoteTerms?.notes?.trim() ||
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
      promptText = AI_TAKEOFF_EXAMPLES[currentMarket][0]!;
      customPrices = {};
      resetEstimate();
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-4" aria-label="AI Estimating Agent brief input">
    <div class="space-y-1.5 border-b border-[var(--border-structural)] pb-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="inline-flex items-center gap-1 rounded-full bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-brass)]">
          <Bot class="h-3 w-3" />
          AI Estimating Agent
        </span>
        <a
          href="/pro"
          class="font-mono-num text-[11px] font-semibold text-[var(--accent-blueprint)] hover:underline"
          title="Each request, including a follow-up, uses a run. Resets at midnight UTC."
        >
          Pro Preview · {freeQuota ? `${freeQuota.remaining}/${freeQuota.limit} left today` : "3 free runs/day"}
        </a>
      </div>
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Describe a Multi-Trade Job</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        The online agent sends your brief and replies to an AI provider. Your Price Book stays on this device.
        Each follow-up uses one run.
      </p>
    </div>

    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">One-Click Job Briefs</span>
      <div class="flex flex-col gap-1.5">
        {#each presets as preset (preset.label)}
          <button
            type="button"
            disabled={!agentReady || agentLoading}
            onclick={() => { resetEstimate(); promptText = preset.prompt; }}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
          >
            <span class="font-semibold">{preset.label}</span>
          </button>
        {/each}
        {#each examples.slice(0, 2) as example (example)}
          <button
            type="button"
            disabled={!agentReady || agentLoading}
            onclick={() => { resetEstimate(); promptText = example; }}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-left text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent-blueprint)]"
          >
            {example}
          </button>
        {/each}
      </div>
    </div>

    <label class="flex flex-col gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
      Project Scope, Dimensions, Markup &amp; Labor
      <textarea
        rows={5}
        disabled={!agentReady || agentLoading}
        maxlength="3000"
        oninput={resetEstimate}
        bind:value={promptText}
        placeholder="e.g. 8x10 bathroom with tile, greenboard, paint + 12x16 backyard deck, 24 hrs labor at $85/hr, 20% markup..."
        class="field-input w-full px-3 py-2 text-sm text-[var(--text-primary)]"
      ></textarea>
    </label>

    <button
      type="button"
      disabled={!agentReady || agentLoading || !promptText.trim()}
      onclick={() => void runAgent(promptText, false)}
      class="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-blueprint)] px-4 py-2.5 text-xs font-bold text-[var(--accent-blueprint-fg)] shadow-sm transition-opacity hover:opacity-95 disabled:opacity-55"
    >
      {#if !agentReady}
        Loading estimator…
      {:else if agentLoading}
        <Loader2 class="h-4 w-4 animate-spin" />
        Assembling Multi-Trade Estimate…
      {:else}
        <Sparkles class="h-4 w-4" />
        Assemble Multi-Trade Estimate (AI Agent)
      {/if}
    </button>

    {#if agentError}
      <div id="agent-error" role="alert" class="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
        <Info class="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{agentError}</span>
      </div>
    {/if}

    {#if !agentPlan}
      <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3 text-xs">
        <div class="mb-1.5 font-semibold text-[var(--text-primary)]">Offline Parser Snapshot (SI Core)</div>
        <div class="font-mono-num flex flex-wrap gap-2 text-[11px] text-[var(--text-secondary)]">
          <span class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5">
            L×W: {formatMm(offlineResult.parsed.lengthMm, unitSystem)} × {formatMm(offlineResult.parsed.widthMm, unitSystem)}
          </span>
          <span class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5">
            H: {formatMm(offlineResult.parsed.heightMm, unitSystem)}
          </span>
          <span class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5">
            Run: {formatLinear(offlineResult.parsed.runDistanceMm / 1000, unitSystem)}
          </span>
        </div>
      </div>
    {/if}
  </section>

  <section id="estimate" class="studio-output scroll-mt-20 space-y-4 [overflow-wrap:anywhere]" aria-label="Multi-trade takeoff estimate">
    {#if agentPlan}
      <!-- AI Agent Result Card -->
      <div class="surface-card space-y-4 border-l-4 border-l-[var(--accent-brass)] p-4 sm:p-5">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-structural)] pb-3">
          <div>
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="font-mono-num rounded bg-[var(--accent-brass-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-brass)]">
                {agentProvider ?? "AI"}
              </span>
              <span class="text-[var(--text-secondary)]">
                {#if agentExecution}
                  {agentExecution.tasks.length} tasks · {agentExecution.combinedItems.length} items
                {:else}
                  More details needed
                {/if}
              </span>
            </div>
            <h3 class="mt-1.5 text-lg font-bold text-[var(--text-primary)]">{agentPlan.projectName}</h3>
            <p class="mt-0.5 text-xs text-[var(--text-secondary)]">{agentPlan.summary}</p>
          </div>
          <button
            type="button"
            disabled={agentLoading}
            onclick={resetEstimate}
            class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw class="h-3 w-3" />
            Reset
          </button>
        </div>

        {#if agentExecution}
          {@const terms = agentExecution.quote.input}
          <p class="text-xs text-[var(--text-secondary)]">
            {#if agentPlan.clientName}For <strong>{agentPlan.clientName}</strong> · {/if}
            {matchedPrices} of {agentExecution.combinedItems.length} lines initially matched your Price Book.
            {#if missingPrices}
              <strong>Draft · {missingPrices} unpriced.</strong> Enter prices below. Only priced items count toward the subtotal.
            {:else}
              All material prices entered. Review labor and tax before sharing.
            {/if}
            {#if agentExecution.tasks.filter(t => t.tool === "tile").length > 1}
              Tile and supplies are rounded up separately for each surface.
            {/if}
          </p>
          <div class="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/70 p-3.5 [overflow-wrap:anywhere] xl:grid-cols-4">
            <div>
              <div class="text-[11px] text-[var(--text-secondary)]">{missingPrices ? "Priced materials" : "Raw materials"}</div>
              <div class="font-mono-num text-base font-bold text-[var(--text-primary)]">
                {missingPrices === agentExecution.combinedItems.length ? "—" : currencySymbol + agentExecution.quote.rawMaterialCost.toFixed(2)}
              </div>
            </div>
            <div>
              <div class="text-[11px] text-[var(--text-secondary)]">Materials + {terms.markupPercent}%</div>
              <div class="font-mono-num text-base font-bold text-[var(--text-primary)]">
                {missingPrices === agentExecution.combinedItems.length ? "—" : currencySymbol + agentExecution.quote.clientMaterialTotal.toFixed(2)}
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
                {missingPrices ? "Subtotal" : "Total"} incl. {terms.taxPercent}% {agentExecution.taxLabel}
              </div>
              <div class="font-mono-num text-lg font-extrabold text-[var(--accent-brass)]">
                {missingPrices && !agentExecution.quote.grandTotal ? "—" : currencySymbol + agentExecution.quote.grandTotal.toFixed(2)}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={agentLoading || creatingProject || agentExecution.combinedItems.length === 0}
              onclick={() => void handleCreateProjectAndOpenQuote()}
              class="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--accent-blueprint)] px-5 py-2 text-xs font-bold text-[var(--accent-blueprint-fg)] shadow-sm hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-50"
            >
              <FolderPlus class="h-4 w-4" />
              {creatingProject ? "Saving Project…" : "Create Project & Open Client Quote →"}
            </button>
            <button
              type="button"
              disabled={agentLoading || creatingProject}
              onclick={handleAddCombinedToProject}
              class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              {#if addedMessage}
                <Check class="h-3.5 w-3.5 text-[var(--status-safe)]" />
                {addedMessage}
              {:else}
                Add to Current BOM
              {/if}
            </button>
          </div>

        {:else}
          <div role="status" class="space-y-2 rounded-lg border border-[var(--border-structural)] p-3 text-sm">
            <strong>Before we calculate</strong>
            {#each agentPlan.clarifyingQuestions as question}
              <p>{question}</p>
            {/each}
          </div>
        {/if}

        <!-- Multi-Turn Follow-up Refinement Bar -->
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
            placeholder={agentExecution ? "Change scope or rates…" : "Answer the questions above…"}
            class="field-input min-w-0 basis-52 flex-1 px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            disabled={agentLoading || !followUpText.trim()}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-brass)] disabled:opacity-45"
          >
            <Send class="h-3.5 w-3.5" />
            {agentExecution ? "Refine" : "Continue"}
          </button>
        </form>

        {#if agentExecution}
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {#each agentExecution.tasks as t, idx (idx)}
              {@const dimensions = Object.entries(agentPlan.tasks[idx] ?? {}).filter(([key, value]) => key.endsWith("Mm") && typeof value === "number" && !key.startsWith("tile"))}
              <a
                href={t.prefillHref || undefined}
                class="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/45 p-3.5 transition-colors hover:border-[var(--accent-blueprint)]"
              >
                <div class="flex items-center justify-between gap-2 text-[11px]">
                  <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 font-semibold text-[var(--accent-blueprint)]">
                    {t.room}
                  </span>
                  {#if t.prefillHref}<ArrowUpRight class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />{/if}
                </div>
                <div class="mt-1.5 text-sm font-bold text-[var(--text-primary)]">{t.title}</div>
                <div class="font-mono-num mt-0.5 text-lg font-bold text-[var(--accent-brass)]">{t.headline}</div>
                <div class="mt-0.5 text-xs text-[var(--text-secondary)]">{t.subMetric}</div>
                {#if dimensions.length}
                  <div class="mt-1.5 flex flex-wrap gap-x-2 text-[11px] text-[var(--text-secondary)]">
                    {#each dimensions as [name, value]}
                      <span>{name.slice(0, -2).replace(/[A-Z]/g, c => " " + c.toLowerCase())} {formatMm(Number(value), unitSystem)}</span>
                    {/each}
                  </div>
                {/if}
              </a>
            {/each}
          </div>
        {/if}
      </div>

      {#if agentExecution}
        <div class="surface-card space-y-3 p-4 sm:p-5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold text-[var(--text-primary)]">
              Itemized Agent Material List ({agentExecution.combinedItems.length} Lines)
            </h3>
            <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              Base {missingPrices === agentExecution.combinedItems.length ? "—" : currencySymbol + agentExecution.quote.rawMaterialCost.toFixed(2)}
            </span>
          </div>
          <div class="divide-y divide-[var(--border-structural)]">
            {#each agentExecution.combinedItems as item (item.id)}
              {@const unitPrice = item.unitPrice}
              <div class="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-baseline gap-2">
                    <span class="font-mono-num rounded bg-[var(--accent-blueprint-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent-blueprint)]">
                      {item.purchaseCount} {item.purchaseUnitLabel}
                    </span>
                    <span class="font-mono-num text-[11px] font-semibold text-[var(--accent-brass)]">{item.room}</span>
                    <span class="text-sm font-semibold text-[var(--text-primary)]">{item.name}</span>
                  </div>
                  <p class="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {item.packSizeLabel} · Exact: <span class="font-mono-num">{item.exactLabel}</span>
                  </p>
                </div>
                <span class="font-mono-num text-xs font-semibold text-[var(--text-primary)]">
                  {currencySymbol}
                  <input type="number" inputmode="decimal" min="0" max="1000000" step="0.01" placeholder="Price"
                    class="field-input w-24 px-2 py-1 text-right" aria-label={`Unit price for ${item.name} in ${item.room}`}
                    value={item.priceEntered ? item.unitPrice : ""} oninput={(e) => setAgentPrice(item.id, e.currentTarget)} />
                  · {lineAmount(currencySymbol, item.purchaseCount, item.priceEntered ? unitPrice : undefined)}
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    {:else}
      <!-- Instant Offline Brief Parser Output -->
      <div class="surface-card space-y-4 p-4 sm:p-5">
        <div class="studio-total">
          <div>
            <div class="text-xs font-medium text-[var(--text-secondary)]">
              Instant Offline Takeoff ({offlineResult.modules.length} Trades Detected)
            </div>
            <div class="font-mono-num mt-0.5 text-3xl font-bold text-[var(--accent-brass)]">
              {pricing.label}
            </div>
            <div class="font-mono-num mt-1 text-xs text-[var(--text-secondary)]">
              {offlineResult.combinedMaterials.length} combined material lines · Or run AI Agent above for custom multi-room &amp; labor quotes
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

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

      <div class="surface-card space-y-3 p-4 sm:p-5">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">Combined Multi-Trade Shopping List</h3>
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
                  <input type="number" min="0" max="1000000" step="0.01" inputmode="decimal" placeholder="Price"
                  aria-label={`Unit price for ${item.name}`}
                  value={unitPrice ?? ""}
                  oninput={(e) => customPrices = editPrice(customPrices, item.id, e.currentTarget)}
                    class="field-input font-mono-num w-20 px-2 py-1 text-right text-xs"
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
