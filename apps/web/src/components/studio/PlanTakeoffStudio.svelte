<script lang="ts">
  import { onMount } from "svelte";
  import {
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Download,
    FolderPlus,
    Layers,
    Loader2,
    MapPin,
    Minus,
    Pentagon,
    Plus,
    RotateCcw,
    Ruler,
    Scale,
    Trash2,
    Upload,
    Wand2,
  } from "@lucide/svelte";
  import {
    buildOccupancyMaskFromRgba,
    computePlanTakeoff,
    detectRoomsFromOccupancyMask,
    formatArea,
    formatLinear,
    PLAN_BLUEPRINT_PRESETS,
    PLAN_TRADE_CATALOG,
    REGION_PRESETS,
    type MarketStandard,
    type PlanPointPx,
    type PlanScaleCalibration,
    type PlanTrace,
    type PlanTraceKind,
    type PlanTradeId,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject } from "../../lib/db";
  import { trackFunnelEvent } from "../../lib/analytics";
  import {
    createSampleBlueprintCanvas,
    loadBlueprintFromFile,
    renderPdfPageToBlueprint,
    type LoadedBlueprint,
  } from "../../lib/blueprint-loader";
  import { detectPlanWithAi } from "../../lib/ai-client";
  import { downloadAnnotatedPlanPdf } from "../../lib/pdf-export";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";

  type DrawMode = "calibrate" | "area" | "length" | "count";

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(REGION_PRESETS[market].currencySymbol);

  let blueprint = $state<LoadedBlueprint | null>(null);
  let loadError = $state<string | null>(null);
  let loadingFile = $state(false);
  let lastMarketSynced = $state<MarketStandard | null>(null);

  let calibration = $state<PlanScaleCalibration>({
    ...PLAN_BLUEPRINT_PRESETS.us.calibration,
  });
  let wallHeightMm = $state(PLAN_BLUEPRINT_PRESETS.us.wallHeightMm);
  let slabThicknessMm = $state(PLAN_BLUEPRINT_PRESETS.us.slabThicknessMm);
  let traces = $state<PlanTrace[]>([...PLAN_BLUEPRINT_PRESETS.us.traces]);

  let mode = $state<DrawMode>("area");
  let draftPoints = $state<PlanPointPx[]>([]);
  let hoverPt = $state<PlanPointPx | null>(null);
  let calPendingP1 = $state<PlanPointPx | null>(null);

  let activeTrade = $state<PlanTradeId>("flooring");
  let activeLabel = $state("Room Floor / Area");
  let activeRoom = $state("Main Room");
  let activeWastePct = $state(10);
  let activeIsDeduction = $state(false);
  let zoom = $state(1);

  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let fileInputEl = $state<HTMLInputElement | null>(null);
  let addedMessage = $state<string | null>(null);
  let pdfBusy = $state(false);
  let aiBusy = $state(false);
  let aiStatus = $state<string | null>(null);

  async function handleAutoDetectPlan() {
    if (!blueprint || aiBusy) return;
    aiBusy = true;
    loadError = null;
    aiStatus = null;

    const cvW = 320;
    const cvH = Math.max(120, Math.round((blueprint.height / Math.max(1, blueprint.width)) * cvW));
    let cvRooms: ReturnType<typeof detectRoomsFromOccupancyMask> = [];
    try {
      const tmp = document.createElement("canvas");
      tmp.width = cvW;
      tmp.height = cvH;
      const tCtx = tmp.getContext("2d");
      if (tCtx) {
        tCtx.drawImage(blueprint.canvas, 0, 0, cvW, cvH);
        const imgData = tCtx.getImageData(0, 0, cvW, cvH);
        const mask = buildOccupancyMaskFromRgba(imgData.data, cvW, cvH, 175);
        cvRooms = detectRoomsFromOccupancyMask(mask, cvW, cvH);
      }

      const sendCanvas = document.createElement("canvas");
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(blueprint.width, blueprint.height));
      sendCanvas.width = Math.max(1, Math.round(blueprint.width * scale));
      sendCanvas.height = Math.max(1, Math.round(blueprint.height * scale));
      const sCtx = sendCanvas.getContext("2d");
      if (!sCtx) throw new Error("Canvas context unavailable.");
      sCtx.fillStyle = "#ffffff";
      sCtx.fillRect(0, 0, sendCanvas.width, sendCanvas.height);
      sCtx.drawImage(blueprint.canvas, 0, 0, sendCanvas.width, sendCanvas.height);
      const imageDataUrl = sendCanvas.toDataURL("image/jpeg", 0.86);

      const res = await detectPlanWithAi({
        imageDataUrl,
        canvasWidth: blueprint.width,
        canvasHeight: blueprint.height,
        marketStandard: market,
        candidateRooms: cvRooms.length >= 2 ? cvRooms.map((r) => ({ id: r.id, bounds: r.normalizedBounds })) : [],
      });

      if (res.calibration) {
        calibration = res.calibration;
      }
      if (res.traces.length > 0) {
        traces = res.traces;
        draftPoints = [];
      } else if (cvRooms.length > 0) {
        traces = cvRooms.map((r, i) => ({
          id: `cv-area-${Date.now()}-${i}`,
          label: r.labelHint,
          room: r.labelHint,
          kind: "area",
          trade: "flooring",
          wastePercent: 10,
          closed: true,
          points: r.polygon.map((pt) => ({
            x: Math.round((pt.x / 1000) * blueprint!.width),
            y: Math.round((pt.y / 1000) * blueprint!.height),
          })),
        }));
      }
      aiStatus = `${res.summary} (${res.provider})`;
    } catch {
      if (cvRooms.length > 0) {
        traces = cvRooms.map((r, i) => ({
          id: `cv-area-${Date.now()}-${i}`,
          label: r.labelHint,
          room: r.labelHint,
          kind: "area",
          trade: "flooring",
          wastePercent: 10,
          closed: true,
          points: r.polygon.map((pt) => ({
            x: Math.round((pt.x / 1000) * blueprint!.width),
            y: Math.round((pt.y / 1000) * blueprint!.height),
          })),
        }));
        aiStatus = `Local CV detected ${cvRooms.length} enclosed zone(s) (offline fallback).`;
      } else {
        loadError = "Auto-detect could not read enclosed rooms on this image.";
      }
    } finally {
      aiBusy = false;
    }
  }

  function tradeColor(tradeId: PlanTradeId): string {
    return PLAN_TRADE_CATALOG.find((t) => t.id === tradeId)?.color ?? "#d96b27";
  }

  function tradeLabel(tradeId: PlanTradeId): string {
    return PLAN_TRADE_CATALOG.find((t) => t.id === tradeId)?.label ?? tradeId;
  }

  const tradesForMode = $derived.by(() => {
    const kind: PlanTraceKind = mode === "length" ? "length" : mode === "count" ? "count" : "area";
    return PLAN_TRADE_CATALOG.filter((t) => t.kind === kind);
  });

  $effect(() => {
    const allowed = tradesForMode;
    if (allowed.length > 0 && !allowed.some((t) => t.id === activeTrade)) {
      activeTrade = allowed[0]!.id;
      activeWastePct = mode === "area" ? 10 : mode === "length" ? 8 : 0;
    }
  });

  const result = $derived(
    computePlanTakeoff({
      marketStandard: market,
      unitSystem,
      calibration,
      wallHeightMm,
      slabThicknessMm,
      traces,
    }),
  );

  function loadSamplePreset(m: MarketStandard) {
    const preset = PLAN_BLUEPRINT_PRESETS[m];
    blueprint = createSampleBlueprintCanvas(m);
    calibration = {
      p1: { ...preset.calibration.p1 },
      p2: { ...preset.calibration.p2 },
      realLengthMm: preset.calibration.realLengthMm,
    };
    wallHeightMm = preset.wallHeightMm;
    slabThicknessMm = preset.slabThicknessMm;
    traces = preset.traces.map((t) => ({ ...t, points: t.points.map((p) => ({ ...p })) }));
    draftPoints = [];
    calPendingP1 = null;
    loadError = null;
    zoom = 1;
  }

  async function handleFileSelect(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    loadingFile = true;
    loadError = null;
    try {
      const loaded = await loadBlueprintFromFile(file, 1);
      blueprint = loaded;
      // Default calibration bar spanning middle 60% horizontally unless user re-calibrates
      calibration = {
        p1: { x: Math.round(loaded.width * 0.2), y: Math.round(loaded.height * 0.85) },
        p2: { x: Math.round(loaded.width * 0.8), y: Math.round(loaded.height * 0.85) },
        realLengthMm: market === "us" ? 7315 : 7000,
      };
      traces = [];
      draftPoints = [];
      calPendingP1 = null;
      mode = "calibrate";
      zoom = 1;
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Could not load plan file.";
    } finally {
      loadingFile = false;
    }
  }

  async function switchPdfPage(delta: number) {
    if (!blueprint?.pdfData) return;
    const target = Math.max(1, Math.min(blueprint.pageCount, blueprint.currentPage + delta));
    if (target === blueprint.currentPage) return;
    loadingFile = true;
    try {
      blueprint = await renderPdfPageToBlueprint(blueprint.pdfData, blueprint.sourceName, target);
      draftPoints = [];
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Failed to switch PDF page.";
    } finally {
      loadingFile = false;
    }
  }

  function eventToCanvasPoint(ev: MouseEvent): PlanPointPx | null {
    if (!canvasEl || !blueprint) return null;
    const rect = canvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scaleX = blueprint.width / rect.width;
    const scaleY = blueprint.height / rect.height;
    return {
      x: Math.max(0, Math.min(blueprint.width, (ev.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(blueprint.height, (ev.clientY - rect.top) * scaleY)),
    };
  }

  function commitDraft() {
    if (mode === "area" && draftPoints.length >= 3) {
      traces = [
        ...traces,
        {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: activeLabel.trim() || tradeLabel(activeTrade),
          room: activeRoom.trim() || "Main Room",
          kind: "area",
          trade: activeTrade,
          isDeduction: activeIsDeduction,
          wastePercent: activeWastePct,
          points: [...draftPoints],
          closed: true,
        },
      ];
      draftPoints = [];
      activeIsDeduction = false;
    } else if (mode === "length" && draftPoints.length >= 2) {
      traces = [
        ...traces,
        {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: activeLabel.trim() || tradeLabel(activeTrade),
          room: activeRoom.trim() || "Main Room",
          kind: "length",
          trade: activeTrade,
          wastePercent: activeWastePct,
          points: [...draftPoints],
          closed: false,
        },
      ];
      draftPoints = [];
    } else if (mode === "count" && draftPoints.length >= 1) {
      traces = [
        ...traces,
        {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: activeLabel.trim() || tradeLabel(activeTrade),
          room: activeRoom.trim() || "Main Room",
          kind: "count",
          trade: activeTrade,
          points: [...draftPoints],
        },
      ];
      draftPoints = [];
    }
  }

  function handleCanvasClick(ev: MouseEvent) {
    const pt = eventToCanvasPoint(ev);
    if (!pt) return;

    if (mode === "calibrate") {
      if (!calPendingP1) {
        calPendingP1 = pt;
      } else {
        calibration = {
          ...calibration,
          p1: calPendingP1,
          p2: pt,
        };
        calPendingP1 = null;
      }
      return;
    }

    if (mode === "count") {
      // Append marker directly to an active matching trace or accumulate in draftPoints
      draftPoints = [...draftPoints, pt];
      return;
    }

    // For Area: clicking near first point closes polygon when >= 3 vertices exist
    if (mode === "area" && draftPoints.length >= 3) {
      const first = draftPoints[0]!;
      if (Math.hypot(pt.x - first.x, pt.y - first.y) < 14) {
        commitDraft();
        return;
      }
    }

    draftPoints = [...draftPoints, pt];
  }

  function handleCanvasDoubleClick(ev: MouseEvent) {
    ev.preventDefault();
    if (mode === "area" || mode === "length" || mode === "count") {
      commitDraft();
    }
  }

  function handleCanvasMove(ev: MouseEvent) {
    hoverPt = eventToCanvasPoint(ev);
  }

  function undoDraftPoint() {
    if (calPendingP1) {
      calPendingP1 = null;
      return;
    }
    if (draftPoints.length > 0) {
      draftPoints = draftPoints.slice(0, -1);
      return;
    }
    if (traces.length > 0) {
      traces = traces.slice(0, -1);
    }
  }

  function removeTrace(id: string) {
    traces = traces.filter((t) => t.id !== id);
  }

  function toggleTraceDeduction(id: string) {
    traces = traces.map((t) => (t.id === id ? { ...t, isDeduction: !t.isDeduction } : t));
  }

  function redrawCanvas() {
    if (!canvasEl || !blueprint) return;
    if (canvasEl.width !== blueprint.width || canvasEl.height !== blueprint.height) {
      canvasEl.width = blueprint.width;
      canvasEl.height = blueprint.height;
    }
    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    ctx.drawImage(blueprint.canvas, 0, 0);

    // Draw saved traces
    for (const tr of traces) {
      const color = tr.isDeduction ? "#dc2626" : tradeColor(tr.trade);
      if (tr.kind === "area" && tr.points.length >= 3) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(tr.points[0]!.x, tr.points[0]!.y);
        for (let i = 1; i < tr.points.length; i += 1) {
          ctx.lineTo(tr.points[i]!.x, tr.points[i]!.y);
        }
        ctx.closePath();
        ctx.fillStyle = tr.isDeduction ? "rgba(220,38,38,0.18)" : `${color}2b`;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = color;
        if (tr.isDeduction) ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.restore();

        const cx = tr.points.reduce((s, p) => s + p.x, 0) / tr.points.length;
        const cy = tr.points.reduce((s, p) => s + p.y, 0) / tr.points.length;
        const measured = result.measuredTraces.find((m) => m.id === tr.id);
        drawBadgeLabel(ctx, `${tr.label} (${measured?.displayValue ?? ""})`, cx, cy, color);
      } else if (tr.kind === "length" && tr.points.length >= 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(tr.points[0]!.x, tr.points[0]!.y);
        for (let i = 1; i < tr.points.length; i += 1) {
          ctx.lineTo(tr.points[i]!.x, tr.points[i]!.y);
        }
        if (tr.closed) ctx.closePath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        for (const pt of tr.points) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      } else if (tr.kind === "count") {
        ctx.save();
        tr.points.forEach((pt, idx) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.font = "700 10px 'IBM Plex Mono', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(idx + 1), pt.x, pt.y + 0.5);
        });
        ctx.restore();
      }
    }

    // Draw Calibration segment
    ctx.save();
    const calA = calPendingP1 ?? calibration.p1;
    const calB = calPendingP1 ? (hoverPt ?? calPendingP1) : calibration.p2;
    ctx.beginPath();
    ctx.moveTo(calA.x, calA.y);
    ctx.lineTo(calB.x, calB.y);
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const pt of [calA, calB]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ea580c";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
    ctx.restore();

    // Draw active draft trace
    if (draftPoints.length > 0) {
      const color = activeIsDeduction ? "#dc2626" : tradeColor(activeTrade);
      ctx.save();
      if (mode === "count") {
        draftPoints.forEach((pt, idx) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.font = "700 10px 'IBM Plex Mono', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(idx + 1), pt.x, pt.y + 0.5);
        });
      } else {
        ctx.beginPath();
        ctx.moveTo(draftPoints[0]!.x, draftPoints[0]!.y);
        for (let i = 1; i < draftPoints.length; i += 1) {
          ctx.lineTo(draftPoints[i]!.x, draftPoints[i]!.y);
        }
        if (hoverPt) ctx.lineTo(hoverPt.x, hoverPt.y);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const pt of draftPoints) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  function drawBadgeLabel(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    cy: number,
    color: string,
  ) {
    ctx.save();
    ctx.font = "600 11px 'IBM Plex Mono', monospace";
    const w = Math.min(260, ctx.measureText(text).width + 14);
    const h = 20;
    ctx.fillStyle = "rgba(18, 20, 23, 0.86)";
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text.slice(0, 36), cx, cy + 0.5);
    ctx.restore();
  }

  $effect(() => {
    void blueprint;
    void traces;
    void draftPoints;
    void hoverPt;
    void calibration;
    void calPendingP1;
    void mode;
    void result;
    redrawCanvas();
  });

  async function handleAddToProject() {
    if (result.materials.length === 0) return;
    const { totalCount, persisted } = await addItemsToActiveProject(
      market,
      "plan-takeoff",
      result.materials.map((m) => ({
        name: m.name,
        room: m.room,
        category: m.subtitle,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        exactLabel: m.exactQtyLabel,
        unitPrice: m.defaultUnitPrice,
      })),
    );
    if (persisted) {
      regionStore.setBomCount(totalCount);
      trackFunnelEvent("bom_added", { tool: "plan-takeoff", market });
      addedMessage = `Added ${result.materials.length} items to Project BOM`;
    } else {
      addedMessage = "Browser storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2600);
  }

  async function handleExportPdf() {
    if (!canvasEl || pdfBusy) return;
    pdfBusy = true;
    try {
      redrawCanvas();
      const dataUrl = canvasEl.toDataURL("image/png");
      await downloadAnnotatedPlanPdf({
        planTitle: blueprint?.sourceName || "Architectural Blueprint Takeoff",
        annotatedImageDataUrl: dataUrl,
        mmPerPx: result.mmPerPx,
        summaryLine: `Net Area: ${formatArea(result.netAreaM2, unitSystem)} · Linear: ${formatLinear(result.totalLinearM, unitSystem)} · ${result.totalCounts} pins`,
        materials: result.materials,
        currencySymbol,
        paperFormat: REGION_PRESETS[market].paperFormat,
      });
      trackFunnelEvent("quote_exported", { tool: "plan-takeoff", market, format: "annotated_pdf" });
    } finally {
      pdfBusy = false;
    }
  }

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }
    lastMarketSynced = regionStore.marketStandard;
    loadSamplePreset(regionStore.marketStandard);
    trackFunnelEvent("tool_open", { tool: "plan-takeoff", market: regionStore.marketStandard });
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      if (!blueprint?.pdfData && blueprint?.sourceName.startsWith("Sample_")) {
        loadSamplePreset(currentMarket);
      }
    }
  });
</script>

<div class="studio-workbench">
  <StudioLinks />

  <section id="dimensions" class="studio-inputs space-y-4" aria-label="Blueprint calibration and trace tools">
    <!-- Source Upload / Sample Bar -->
    <div class="surface-card space-y-3 p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-[var(--text-primary)]">1. Blueprint Source &amp; Calibration</h2>
          <p class="text-[11px] text-[var(--text-secondary)]">
            {blueprint ? `${blueprint.sourceName} (${blueprint.width}×${blueprint.height} px)` : "Loading sample floorplan..."}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <input
            bind:this={fileInputEl}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
            onchange={handleFileSelect}
            class="sr-only"
          />
          <button
            type="button"
            disabled={loadingFile}
            onclick={() => fileInputEl?.click()}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-50"
          >
            <Upload class="h-3.5 w-3.5" />
            {loadingFile ? "Loading PDF..." : "Upload PDF / Image"}
          </button>
          <button
            type="button"
            disabled={aiBusy || !blueprint}
            onclick={() => void handleAutoDetectPlan()}
            class="inline-flex items-center gap-1 rounded-full border border-[var(--accent-brass)]/50 bg-[var(--accent-brass-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-brass)] hover:border-[var(--accent-brass)] disabled:opacity-50"
          >
            {#if aiBusy}
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              Analyzing Plan…
            {:else}
              <Wand2 class="h-3.5 w-3.5" />
              Auto-Detect Plan (AI)
            {/if}
          </button>
          <button
            type="button"
            onclick={() => loadSamplePreset(market)}
            class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
          >
            <RotateCcw class="h-3 w-3" />
            Sample Plan
          </button>
        </div>
      </div>

      {#if blueprint && blueprint.pageCount > 1}
        <div class="flex items-center justify-between rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs">
          <span class="font-mono-num text-[var(--text-secondary)]">
            PDF Page {blueprint.currentPage} of {blueprint.pageCount}
          </span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              disabled={blueprint.currentPage <= 1 || loadingFile}
              onclick={() => void switchPdfPage(-1)}
              class="rounded border border-[var(--border-structural)] p-1 disabled:opacity-40"
              aria-label="Previous PDF page"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={blueprint.currentPage >= blueprint.pageCount || loadingFile}
              onclick={() => void switchPdfPage(1)}
              class="rounded border border-[var(--border-structural)] p-1 disabled:opacity-40"
              aria-label="Next PDF page"
            >
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      {/if}

      {#if loadError}
        <p class="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">{loadError}</p>
      {/if}
      {#if aiStatus}
        <p class="font-mono-num rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">{aiStatus}</p>
      {/if}

      <div class="grid grid-cols-1 gap-3">
        <SmartDimensionInput
          label="Calibration Span Length"
          bind:valueMm={calibration.realLengthMm}
          {unitSystem}
          minMm={100}
          maxMm={200000}
        />
        <SmartDimensionInput
          label="Wall Height (for wall runs)"
          bind:valueMm={wallHeightMm}
          {unitSystem}
          minMm={1200}
          maxMm={6000}
        />
        <SmartDimensionInput
          label="Slab Depth"
          bind:valueMm={slabThicknessMm}
          {unitSystem}
          style="inches-only"
          metricUnit="mm"
          minMm={50}
          maxMm={500}
        />
      </div>
    </div>

    <!-- Interactive Canvas -->
    <div class="surface-card space-y-2.5 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Blueprint takeoff drawing mode">
          <button
            type="button"
            onclick={() => { mode = "calibrate"; draftPoints = []; calPendingP1 = null; }}
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors {mode === 'calibrate' ? 'bg-[var(--accent-brass)] text-white' : 'border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-primary)]'}"
          >
            <Scale class="h-3.5 w-3.5" />
            Calibrate
          </button>
          <button
            type="button"
            onclick={() => { mode = "area"; draftPoints = []; calPendingP1 = null; }}
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors {mode === 'area' ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)]' : 'border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-primary)]'}"
          >
            <Pentagon class="h-3.5 w-3.5" />
            Area
          </button>
          <button
            type="button"
            onclick={() => { mode = "length"; draftPoints = []; calPendingP1 = null; }}
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors {mode === 'length' ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)]' : 'border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-primary)]'}"
          >
            <Ruler class="h-3.5 w-3.5" />
            Length
          </button>
          <button
            type="button"
            onclick={() => { mode = "count"; draftPoints = []; calPendingP1 = null; }}
            class="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors {mode === 'count' ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)]' : 'border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-primary)]'}"
          >
            <MapPin class="h-3.5 w-3.5" />
            Count Pins
          </button>
        </div>

        <div class="flex items-center gap-1.5">
          {#if draftPoints.length > 0}
            <button
              type="button"
              onclick={commitDraft}
              class="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 class="h-3.5 w-3.5" />
              Finish ({draftPoints.length})
            </button>
          {/if}
          <button
            type="button"
            onclick={undoDraftPoint}
            class="rounded-full border border-[var(--border-structural)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Undo
          </button>
          <button
            type="button"
            onclick={() => (zoom = Math.max(0.75, Number((zoom - 0.25).toFixed(2))))}
            aria-label="Zoom out"
            class="rounded-full border border-[var(--border-structural)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Minus class="h-3 w-3" />
          </button>
          <span class="font-mono-num text-[11px] text-[var(--text-secondary)]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onclick={() => (zoom = Math.min(2.5, Number((zoom + 0.25).toFixed(2))))}
            aria-label="Zoom in"
            class="rounded-full border border-[var(--border-structural)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Plus class="h-3 w-3" />
          </button>
        </div>
      </div>

      <!-- Active trace settings bar -->
      {#if mode !== "calibrate"}
        <div class="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/60 p-2.5 sm:grid-cols-4">
          <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
            Trade
            <select bind:value={activeTrade} class="field-input px-2 py-1 text-xs text-[var(--text-primary)]">
              {#each tradesForMode as tr (tr.id)}
                <option value={tr.id}>{tr.label}</option>
              {/each}
            </select>
          </label>
          <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
            Trace Label
            <input type="text" bind:value={activeLabel} class="field-input px-2 py-1 text-xs text-[var(--text-primary)]" />
          </label>
          <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
            Room / Zone
            <input type="text" bind:value={activeRoom} class="field-input px-2 py-1 text-xs text-[var(--text-primary)]" />
          </label>
          <div class="flex items-end justify-between gap-2">
            {#if mode === "area"}
              <label class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap pb-1 text-[11px] text-[var(--text-primary)]">
                <input type="checkbox" bind:checked={activeIsDeduction} class="accent-red-600" />
                Deduction
              </label>
            {/if}
            <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
              Waste %
              <input type="number" min={0} max={40} bind:value={activeWastePct} class="field-input font-mono-num w-16 px-2 py-1 text-right text-xs text-[var(--text-primary)]" />
            </label>
          </div>
        </div>
      {:else}
        <p class="rounded-lg bg-[var(--accent-brass-soft)]/50 px-3 py-1.5 text-xs text-[var(--text-primary)]">
          {calPendingP1
            ? "Click the second endpoint of your known dimension on the plan."
            : "Click two endpoints along any known wall, doorway, or scale bar, then set Calibration Span Length above."}
        </p>
      {/if}

      <div class="overflow-auto rounded-lg border border-[var(--border-structural)] bg-[#f4f1ea]">
        <canvas
          bind:this={canvasEl}
          onclick={handleCanvasClick}
          ondblclick={handleCanvasDoubleClick}
          onmousemove={handleCanvasMove}
          style={`width: ${Math.round(zoom * 100)}%; max-width: none; cursor: crosshair; display: block;`}
        ></canvas>
      </div>
      <p class="text-[11px] text-[var(--text-secondary)]">
        Tip: Click corners to trace polygons or wall lengths; double-click or click <strong>Finish</strong> to commit a trace. Scale: <span class="font-mono-num font-semibold text-[var(--text-primary)]">{result.mmPerPx.toFixed(2)} mm/px</span>.
      </p>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="Measured traces and BOM output">
    <!-- KPI Strip + Primary Actions -->
    <div class="surface-card space-y-3 p-4">
      <div class="grid grid-cols-2 gap-3 border-b border-[var(--border-structural)] pb-3 sm:grid-cols-4">
        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Net Traced Area</div>
          <div class="font-mono-num mt-0.5 text-xl font-bold text-[var(--accent-brass)]">
            {formatArea(result.netAreaM2, unitSystem)}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {result.measuredTraces.filter((t) => t.kind === "area").length} polygon(s)
          </div>
        </div>
        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Linear Runs</div>
          <div class="font-mono-num mt-0.5 text-xl font-bold text-[var(--text-primary)]">
            {formatLinear(result.totalLinearM, unitSystem)}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {result.measuredTraces.filter((t) => t.kind === "length").length} run(s)
          </div>
        </div>
        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Counted Pins</div>
          <div class="font-mono-num mt-0.5 text-xl font-bold text-[var(--text-primary)]">
            {result.totalCounts}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">lights / doors / posts</div>
        </div>
        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">BOM Lines</div>
          <div class="font-mono-num mt-0.5 text-xl font-bold text-[var(--text-primary)]">
            {result.materials.length}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {REGION_PRESETS[market].currencyCode} ({market.toUpperCase()})
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={result.materials.length === 0}
          onclick={() => void handleAddToProject()}
          class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-45"
        >
          {#if addedMessage}
            <Check class="h-3.5 w-3.5" />
            {addedMessage}
          {:else}
            <FolderPlus class="h-3.5 w-3.5" />
            Add All to Project BOM
          {/if}
        </button>
        <button
          type="button"
          disabled={pdfBusy}
          onclick={() => void handleExportPdf()}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-brass)] disabled:opacity-45"
        >
          <Download class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          {pdfBusy ? "Exporting..." : "Annotated Blueprint PDF"}
        </button>
      </div>
    </div>

    <!-- Measured Traces List -->
    <div class="surface-card space-y-2.5 p-4">
      <div class="flex items-center justify-between">
        <h2 class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          <Layers class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Measured Plan Traces ({traces.length})
        </h2>
        {#if traces.length > 0}
          <button
            type="button"
            onclick={() => { traces = []; draftPoints = []; }}
            class="text-[11px] text-[var(--text-secondary)] hover:text-red-600"
          >
            Clear All
          </button>
        {/if}
      </div>

      {#if traces.length === 0}
        <p class="text-xs text-[var(--text-secondary)]">
          No traces yet. Pick Area, Length, or Count Pins and click points on the floorplan.
        </p>
      {:else}
        <div class="divide-y divide-[var(--border-structural)]">
          {#each traces as tr (tr.id)}
            {@const m = result.measuredTraces.find((x) => x.id === tr.id)}
            <div class="flex items-center justify-between gap-2 py-2 text-xs">
              <div class="flex min-w-0 items-center gap-2">
                <span
                  class="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={`background-color: ${tr.isDeduction ? "#dc2626" : tradeColor(tr.trade)};`}
                ></span>
                <div class="min-w-0">
                  <div class="truncate font-semibold text-[var(--text-primary)]">{tr.label}</div>
                  <div class="text-[11px] text-[var(--text-secondary)]">
                    {tr.room} · {tradeLabel(tr.trade)}
                  </div>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                {#if tr.kind === "area"}
                  <button
                    type="button"
                    onclick={() => toggleTraceDeduction(tr.id)}
                    class="rounded border px-1.5 py-0.5 text-[10px] {tr.isDeduction ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300' : 'border-[var(--border-structural)] text-[var(--text-secondary)]'}"
                  >
                    {tr.isDeduction ? "Deduct" : "+Add"}
                  </button>
                {/if}
                <span class="font-mono-num font-semibold text-[var(--text-primary)]">
                  {m?.displayValue ?? "—"}
                </span>
                <button
                  type="button"
                  onclick={() => removeTrace(tr.id)}
                  aria-label={`Delete trace ${tr.label}`}
                  class="p-1 text-[var(--text-secondary)] hover:text-red-600"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Material Purchase List -->
    {#if result.materials.length > 0}
      <div class="surface-card overflow-hidden">
        <div class="border-b border-[var(--border-structural)] px-4 py-2.5">
          <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Store-Ready Material Takeoff ({result.materials.length} items)
          </h2>
        </div>
        <div class="divide-y divide-[var(--border-structural)]">
          {#each result.materials as item (item.id)}
            <div class="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
              <div class="min-w-0">
                <div class="font-semibold text-[var(--text-primary)]">{item.name}</div>
                <div class="text-[11px] text-[var(--text-secondary)]">
                  {item.room ?? "Main Plan"} · Net {item.exactQtyLabel} · {item.packSizeLabel}
                </div>
              </div>
              <div class="shrink-0 text-right">
                <div class="font-mono-num text-sm font-bold text-[var(--accent-brass)]">
                  {item.purchaseCount} {item.purchaseUnitLabel}
                </div>
                <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
                  Est. {currencySymbol}{(item.purchaseCount * item.defaultUnitPrice).toFixed(0)}
                </div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Math Proof -->
    <div class="surface-card space-y-2 p-4">
      <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Scale &amp; Geometry Math Proof</h2>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {#each result.mathProof as step (step.step)}
          <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-2.5 text-xs">
            <div class="font-semibold text-[var(--text-primary)]">{step.step}</div>
            <div class="font-mono-num mt-0.5 text-[11px] text-[var(--text-secondary)]">{step.formula}</div>
            <div class="font-mono-num mt-1 font-bold text-[var(--accent-blueprint)]">{step.result}</div>
          </div>
        {/each}
      </div>
    </div>
  </section>
</div>
