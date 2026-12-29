<script lang="ts">
  import { copyShareStateUrl } from "../../lib/share-url";
  import StudioLinks from "./StudioLinks.svelte";
  import { onMount } from "svelte";
  import {
    AlertTriangle,
    Camera,
    Check,
    ClipboardPaste,
    Code2,
    ExternalLink,
    FileDown,
    FileSpreadsheet,
    FolderPlus,
    History,
    Loader2,
    Plus,
    RotateCcw,
    RotateCw,
    Save,
    Share2,
    Tag,
    Trash2,
    Wand2,
    X,
  } from "@lucide/svelte";
  import {
    calculatePanelCutLayout,
    wallPanelList, panelGridYield, offcutYield, MM_PER_INCH, MM_PER_FOOT,
    comparePanelGrainRotation,
    computeWorkshopQuoteDiff,
    computeWorkshopSheetQuote,
    decodeShareState,
    formatArea,
    formatLinear,
    formatMm,
    generatePanelCutDxf,
    getUiStrings,
    PANEL_CUT_STARTERS,
    PANEL_STOCK_PRESETS,
    parseCutListTable,
    type EdgeBandingPreset,
    type MarketStandard,
    type PanelCutPartInput,
    type PanelCutResult,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { addItemsToActiveProject, getDb, type StoredCutRevision } from "../../lib/db";
  import { trackFunnelEvent } from "../../lib/analytics";
  import {
    downloadPanelCutPdf,
    downloadPanelLabelsPdf,
    downloadWorkshopClientQuotePdf,
  } from "../../lib/pdf-export";
  import { runPanelCutAsync } from "../../lib/cut-runner";
  import { getRetailerLinks } from "../../lib/retailers";
  import {
    compressImageToDataUrl,
    extractCutListWithAi,
    type AiExtractedPart,
  } from "../../lib/ai-client";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import EmbedModal from "./EmbedModal.svelte";
  import StickyEstimateBar from "./StickyEstimateBar.svelte";

  type SheetPartRow = PanelCutPartInput & { edgeBanding?: EdgeBandingPreset };

  interface SharePayload {
    v: 1;
    market: MarketStandard;
    stockPresetId: string;
    stockWidthMm: number;
    stockHeightMm: number;
    kerfMm: number;
    edgeTrimMm: number;
    minReusableOffcutMm: number;
    allowRotation: boolean;
    parts: SheetPartRow[];
    sheetUnitPrice?: number;
    edgeBandingRatePerM?: number;
    setupFee?: number;
    minimumOrder?: number;
    taxPercent?: number;
  }

  let { embed = false }: { embed?: boolean } = $props();

  let stockPresetId = $state("us-ply-4x8");
  let stockWidthMm = $state(1219.2);
  let stockHeightMm = $state(2438.4);
  let kerfMm = $state(3.175);
  let edgeTrimMm = $state(0);
  let minReusableOffcutMm = $state(304.8);
  let allowRotation = $state(true);
  let customUnitPrice = $state<number | null>(null);
  let parts = $state<SheetPartRow[]>(
    PANEL_CUT_STARTERS.us[0]!.parts.map((p) => ({ ...p, edgeBanding: "none" as EdgeBandingPreset })),
  );

  let checkedPieceIds = $state<Set<string>>(new Set());
  let hoveredPieceId = $state<string | null>(null);
  let hoveredPanel = $state<{ label: string; dims: string } | null>(null);
  let pasteOpen = $state(false);
  let pasteText = $state("");
  let aiScanOpen = $state(false);
  let aiScanText = $state("");
  let aiScanImagePreview = $state<string | null>(null);
  let aiScanLoading = $state(false);
  let aiScanError = $state<string | null>(null);
  let aiScanNotes = $state<string | null>(null);
  let aiExtractedParts = $state<AiExtractedPart[]>([]);

  async function handleAiPhotoSelected(ev: Event) {
    const inputEl = ev.currentTarget as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;
    aiScanError = null;
    try {
      aiScanImagePreview = await compressImageToDataUrl(file, 1400, 0.82);
    } catch (err) {
      aiScanError = err instanceof Error ? err.message : "Could not read photo.";
    } finally {
      inputEl.value = "";
    }
  }

  async function runAiCutListExtract() {
    if (aiScanLoading) return;
    if (!aiScanImagePreview && !aiScanText.trim()) return;
    aiScanLoading = true;
    aiScanError = null;
    aiScanNotes = null;
    aiExtractedParts = [];
    try {
      const res = await extractCutListWithAi({
        text: aiScanText.trim() || undefined,
        imageDataUrl: aiScanImagePreview || undefined,
        marketStandard: market,
        unitSystem,
      });
      aiExtractedParts = res.parts;
      aiScanNotes = res.notes;
      trackFunnelEvent("sample_loaded", {
        tool: aiScanImagePreview ? "sheet-cut-ai-vision" : "sheet-cut-ai-text",
        market,
      });
    } catch (err) {
      aiScanError = err instanceof Error ? err.message : "Extraction failed.";
    } finally {
      aiScanLoading = false;
    }
  }

  function applyAiExtractedParts(mode: "append" | "replace") {
    if (aiExtractedParts.length === 0) return;
    const now = Date.now();
    const mapped: SheetPartRow[] = aiExtractedParts.map((p, idx) => ({
      id: `ai-${now}-${idx}`,
      label: p.label,
      widthMm: p.widthMm,
      heightMm: p.heightMm,
      quantity: p.quantity,
      canRotate: p.canRotate,
      edgeBanding: p.edgeBanding,
    }));
    parts = mode === "replace" ? mapped : [...parts, ...mapped];
    checkedPieceIds = new Set();
    aiExtractedParts = [];
    aiScanImagePreview = null;
    aiScanText = "";
    aiScanNotes = null;
    aiScanOpen = false;
  }
  let edgeBandingRatePerM = $state(0);
  let workshopSetupFee = $state(0);
  let workshopMinOrder = $state(0);
  let workshopTaxPercent = $state(0);
  let revisions = $state<StoredCutRevision[]>([]);
  let activeRevisionId = $state<string | null>(null);
  let revisionMessage = $state<string | null>(null);
  let embedModalOpen = $state(false);
  let shareCopied = $state(false);
  let addedMessage = $state<string | null>(null);
  let lastMarketSynced = $state<MarketStandard | null>(null);
  let hydratedFromShare = $state(false);
  let isOptimizing = $state(false);
  let computeSeq = 0;

  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  const currencySymbol = $derived(regionStore.config.currencySymbol);
  const presetsForMarket = $derived(PANEL_STOCK_PRESETS[market]);
  const startersForMarket = $derived(PANEL_CUT_STARTERS[market]);

  const activeStockPreset = $derived(
    presetsForMarket.find((p) => p.id === stockPresetId) ?? presetsForMarket[0]!,
  );
  const effectiveUnitPrice = $derived(customUnitPrice ?? 0);

  let result = $state<PanelCutResult>(
    calculatePanelCutLayout({
      stockWidthMm: 1219.2,
      stockHeightMm: 2438.4,
      kerfMm: 3.175,
      edgeTrimMm: 0,
      minReusableOffcutMm: 304.8,
      allowRotation: true,
      parts: PANEL_CUT_STARTERS.us[0]!.parts.map((p) => ({ ...p })),
    }),
  );

  $effect(() => {
    const inputSnapshot = {
      stockWidthMm,
      stockHeightMm,
      kerfMm,
      edgeTrimMm,
      minReusableOffcutMm,
      allowRotation,
      parts: parts.map((p) => ({
        id: p.id,
        label: p.label,
        widthMm: p.widthMm,
        heightMm: p.heightMm,
        quantity: p.quantity,
        canRotate: p.canRotate,
      })),
    };
    const seq = ++computeSeq;
    isOptimizing = true;
    runPanelCutAsync(inputSnapshot)
      .then((next) => {
        if (seq === computeSeq) {
          result = next;
          isOptimizing = false;
        }
      })
      .catch(() => {
        if (seq === computeSeq) {
          result = calculatePanelCutLayout(inputSnapshot);
          isOptimizing = false;
        }
      });
  });

  const parsedPaste = $derived(
    pasteText.trim() ? parseCutListTable(pasteText, unitSystem) : { rows: [], errors: [] },
  );

  const grainComparison = $derived(
    comparePanelGrainRotation({
      stockWidthMm,
      stockHeightMm,
      kerfMm,
      edgeTrimMm,
      minReusableOffcutMm,
      allowRotation,
      parts,
    }),
  );

  const incomplete = $derived(result.unplacedParts.length > 0 || !result.totalPieces);

  const workshopQuote = $derived(
    computeWorkshopSheetQuote({
      sheetsCount: result.totalSheets,
      sheetUnitPrice: effectiveUnitPrice,
      parts: parts.map((p) => ({
        id: p.id,
        label: p.label,
        widthMm: p.widthMm,
        heightMm: p.heightMm,
        quantity: p.quantity,
        edgeBanding: p.edgeBanding ?? "none",
      })),
      edgeBandingRatePerM,
      setupFee: workshopSetupFee,
      minimumOrder: workshopMinOrder,
      taxPercent: workshopTaxPercent,
    }),
  );

  const activeRevision = $derived(
    revisions.find((r) => r.id === activeRevisionId) ?? revisions[0] ?? null,
  );

  const revisionDiff = $derived(
    activeRevision
      ? computeWorkshopQuoteDiff(activeRevision.snapshotSummary, workshopQuote)
      : null,
  );

  function fmtSigned(val: number, decimals = 0, prefix = ""): string {
    const sign = val > 0 ? "+" : val < 0 ? "-" : "";
    return `${sign}${prefix}${Math.abs(val).toFixed(decimals)}`;
  }

  async function saveRevision() {
    const db = getDb();
    const nextNum = (revisions[0]?.revNumber ?? 0) + 1;
    const rev: StoredCutRevision = {
      id: `rev-${Date.now()}-${nextNum}`,
      revNumber: nextNum,
      label: `Rev #${nextNum}`,
      createdAt: Date.now(),
      stockPresetId,
      stockWidthMm,
      stockHeightMm,
      kerfMm,
      edgeTrimMm,
      minReusableOffcutMm,
      allowRotation,
      sheetUnitPrice: effectiveUnitPrice,
      edgeBandingRatePerM,
      setupFee: workshopSetupFee,
      minimumOrder: workshopMinOrder,
      taxPercent: workshopTaxPercent,
      parts: parts.map((p) => ({
        id: p.id,
        label: p.label,
        widthMm: p.widthMm,
        heightMm: p.heightMm,
        quantity: p.quantity,
        canRotate: p.canRotate,
        edgeBanding: p.edgeBanding ?? "none",
      })),
      snapshotSummary: {
        sheetsCount: workshopQuote.sheetsCount,
        edgeBandingMeters: workshopQuote.edgeBandingMeters,
        grandTotal: workshopQuote.grandTotal,
        minimumApplied: workshopQuote.minimumApplied,
      },
    };
    if (db) {
      await db.cutRevisions.put(rev);
    }
    revisions = [rev, ...revisions].slice(0, 12);
    activeRevisionId = rev.id;
    revisionMessage = `Saved ${rev.label}`;
    trackFunnelEvent("revision_saved", { tool: "sheet-cut", market });
    setTimeout(() => (revisionMessage = null), 2200);
  }

  function loadRevision(rev: StoredCutRevision) {
    stockPresetId = rev.stockPresetId;
    stockWidthMm = rev.stockWidthMm;
    stockHeightMm = rev.stockHeightMm;
    kerfMm = rev.kerfMm;
    edgeTrimMm = rev.edgeTrimMm;
    minReusableOffcutMm = rev.minReusableOffcutMm;
    allowRotation = rev.allowRotation;
    customUnitPrice = rev.sheetUnitPrice;
    edgeBandingRatePerM = rev.edgeBandingRatePerM;
    workshopSetupFee = rev.setupFee;
    workshopMinOrder = rev.minimumOrder;
    workshopTaxPercent = rev.taxPercent;
    parts = rev.parts.map((p) => ({ ...p }));
    activeRevisionId = rev.id;
  }

  const retailers = $derived(
    getRetailerLinks(
      market,
      market === "us"
        ? stockPresetId === "us-osb-4x8" ? "4x8 OSB sheet"
          : stockPresetId === "us-mdf-49x97" ? "49x97 MDF panel"
          : activeStockPreset.label
        : market === "uk"
          ? "18mm plywood sheet 2440x1220"
          : "Multiplex Platte 2500x1250",
    ),
  );

  let wallWidth = $state(10 * MM_PER_FOOT);
  let wallHeight = $state(8 * MM_PER_FOOT);
  let wallMaterial = $state<"OSB" | "Plywood">("OSB");
  const wallParts = $derived(wallPanelList(wallWidth, wallHeight, wallMaterial));
  const wallCount = $derived(wallParts.reduce((sum, p) => sum + p.quantity, 0));

  function replaceProject(stockId: string, rows: SheetPartRow[]) {
    selectStockPreset(stockId);
    edgeTrimMm = 0;
    allowRotation = false;
    customUnitPrice = null;
    parts = rows.map(row => ({ ...row, edgeBanding: row.edgeBanding ?? "none" }));
    checkedPieceIds = new Set();
  }

  function shelves(width: number, mdf: boolean) {
    replaceProject(mdf ? "us-mdf-49x97" : "us-ply-4x8", [{
      id: "shelf", label: mdf ? "MDF shelf" : "Plywood shelf",
      widthMm: width * MM_PER_INCH, heightMm: 30 * MM_PER_INCH,
      quantity: 12, canRotate: true, edgeBanding: "two_long",
    }]);
  }

  let extraWidth = $state(12 * MM_PER_INCH);
  let extraLength = $state(30 * MM_PER_INCH);
  let rotateExtra = $state(false);
  const extraFits = $derived(offcutYield(result, extraWidth, extraLength, rotateExtra));
  const bestOffcut = $derived(result.reusableOffcuts.reduce<(typeof result.reusableOffcuts)[number] | undefined>(
    (best, r) => !best || r.widthMm * r.heightMm > best.widthMm * best.heightMm ? r : best, undefined));

  function loadStarter(starterId: string) {
    const starter = startersForMarket.find((s) => s.id === starterId) ?? startersForMarket[0];
    if (!starter) return;
    const preset =
      presetsForMarket.find((p) => p.id === starter.stockPresetId) ?? presetsForMarket[0]!;
    stockPresetId = preset.id;
    stockWidthMm = preset.widthMm;
    stockHeightMm = preset.heightMm;
    kerfMm = preset.kerfMm;
    minReusableOffcutMm = preset.minReusableOffcutMm;
    allowRotation = starter.allowRotation;
    customUnitPrice = null;
    parts = starter.parts.map((p) => ({ ...p, edgeBanding: "none" as EdgeBandingPreset }));
    checkedPieceIds = new Set();
  }

  function applyPastedRows(mode: "append" | "replace") {
    if (parsedPaste.rows.length === 0) return;
    const now = Date.now();
    const mapped: SheetPartRow[] = parsedPaste.rows.map((r, i) => ({
      id: `paste-${now}-${i}`,
      label: r.label,
      widthMm: r.widthMm,
      heightMm: r.heightMm,
      quantity: r.quantity,
      canRotate: true,
      edgeBanding: r.edgeBanding,
    }));
    parts = mode === "replace" ? mapped : [...parts, ...mapped];
    pasteText = "";
    pasteOpen = false;
  }

  function selectStockPreset(id: string) {
    stockPresetId = id;
    const preset = presetsForMarket.find((p) => p.id === id);
    if (preset) {
      stockWidthMm = preset.widthMm;
      stockHeightMm = preset.heightMm;
      kerfMm = preset.kerfMm;
      minReusableOffcutMm = preset.minReusableOffcutMm;
      customUnitPrice = null;
    }
  }

  function addPart() {
    const idx = parts.length + 1;
    parts = [
      ...parts,
      {
        id: `panel-${Date.now()}-${idx}`,
        label: `Panel ${idx}`,
        widthMm: unitSystem === "metric" ? 450 : 457.2,
        heightMm: unitSystem === "metric" ? 800 : 762,
        quantity: 2,
        canRotate: true,
        edgeBanding: "none",
      },
    ];
  }

  function removePart(id: string) {
    if (parts.length <= 1) return;
    parts = parts.filter((p) => p.id !== id);
  }

  async function togglePieceCheck(pieceId: string) {
    const next = new Set(checkedPieceIds);
    if (next.has(pieceId)) next.delete(pieceId);
    else next.add(pieceId);
    checkedPieceIds = next;

    const db = getDb();
    if (db) {
      await db.cutProgress.put({
        id: "sheet-cut-active",
        checkedIds: [...next],
        updatedAt: Date.now(),
      });
    }
  }

  async function copyShareUrl() {
    const payload: SharePayload = {
      v: 1,
      market,
      stockPresetId,
      stockWidthMm,
      stockHeightMm,
      kerfMm,
      edgeTrimMm,
      minReusableOffcutMm,
      allowRotation,
      parts,
      sheetUnitPrice: customUnitPrice ?? undefined,
      edgeBandingRatePerM,
      setupFee: workshopSetupFee,
      minimumOrder: workshopMinOrder,
      taxPercent: workshopTaxPercent,
    };
    await copyShareStateUrl(payload);
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2200);
  }

  async function handleExportPdf() {
    if (incomplete) return;
    trackFunnelEvent("quote_exported", { tool: "sheet-cut", market, format: "shop-pdf" });
    await downloadPanelCutPdf({
      result,
      stockLabel: activeStockPreset.label,
      unitSystem,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      unitPrice: effectiveUnitPrice,
    });
  }

  async function handleExportClientQuotePdf() {
    if (incomplete || customUnitPrice == null) return;
    trackFunnelEvent("quote_exported", { tool: "sheet-cut", market, format: "client-quote-pdf" });
    await downloadWorkshopClientQuotePdf({
      stockLabel: activeStockPreset.label,
      unitSystem,
      paperFormat: regionStore.config.paperFormat,
      currencySymbol,
      quote: workshopQuote,
      parts: parts.map((p) => ({
        id: p.id,
        label: p.label,
        widthMm: p.widthMm,
        heightMm: p.heightMm,
        quantity: p.quantity,
        edgeBanding: p.edgeBanding ?? "none",
      })),
    });
  }

  async function handleExportLabelsPdf() {
    if (incomplete) return;
    trackFunnelEvent("quote_exported", { tool: "sheet-cut", market, format: "part-labels-pdf" });
    const edgeByPart: Record<string, "none" | "two_long" | "all_four"> = {};
    for (const p of parts) {
      edgeByPart[p.id] = p.edgeBanding ?? "none";
    }
    await downloadPanelLabelsPdf({
      result,
      stockLabel: activeStockPreset.label,
      unitSystem,
      paperFormat: regionStore.config.paperFormat,
      edgeBandingByPartId: edgeByPart,
    });
  }

  function handleExportDxf() {
    if (incomplete) return;
    const units = unitSystem === "metric" ? "mm" : "in";
    const dxfContent = generatePanelCutDxf(result, {
      units,
      includeOffcuts: true,
      includeLabels: true,
    });
    const blob = new Blob([dxfContent], { type: "application/dxf;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rookberry-cut-map-${units}.dxf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    trackFunnelEvent("quote_exported", { tool: "sheet-cut", market, format: `dxf-${units}` });
  }

  async function handleAddToProject() {
    if (incomplete) return;
    const items = [
      {
        name: activeStockPreset.label,
        category: "Sheet Goods & Plywood",
        purchaseCount: result.totalSheets,
        purchaseUnitLabel: result.totalSheets === 1 ? "sheet" : "sheets",
        packSizeLabel: `${formatMm(stockWidthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(stockHeightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
        exactLabel: `${formatArea(result.usedAreaM2, unitSystem)} net (${result.totalPieces} panels)`,
        unitPrice: effectiveUnitPrice,
        priceEntered: customUnitPrice != null,
      },
    ];
    if (workshopQuote.edgeBandingMeters > 0) {
      items.push({
        name: "Edge Banding Tape",
        category: "Sheet Goods & Plywood",
        purchaseCount: Math.ceil(workshopQuote.edgeBandingMeters),
        purchaseUnitLabel: "m",
        packSizeLabel: "Linear run",
        exactLabel: `${formatLinear(workshopQuote.edgeBandingMeters, unitSystem)} banded`,
        unitPrice: edgeBandingRatePerM,
        priceEntered: edgeBandingRatePerM > 0,
      });
    }
    const { totalCount, persisted } = await addItemsToActiveProject(market, "sheet-cut", items);
    if (persisted) {
      regionStore.setBomCount(totalCount);
      addedMessage = "Added to Project BOM";
    } else {
      addedMessage = "Browser storage blocked";
    }
    setTimeout(() => (addedMessage = null), 2400);
  }

  onMount(async () => {
    const params = new URLSearchParams(window.location.search);
    const regionParam = params.get("region") as MarketStandard | null;
    if (!regionStore.initialized || regionParam) {
      regionStore.initFromEnvironment(regionParam);
    }

    const shareParam = params.get("s");
    if (shareParam) {
      const decoded = decodeShareState<SharePayload>(shareParam);
      if (decoded && decoded.v === 1 && Array.isArray(decoded.parts) && decoded.parts.length > 0) {
        hydratedFromShare = true;
        regionStore.applyRegionPreset(decoded.market, false);
        stockPresetId = decoded.stockPresetId;
        stockWidthMm = decoded.stockWidthMm;
        stockHeightMm = decoded.stockHeightMm;
        kerfMm = decoded.kerfMm;
        edgeTrimMm = decoded.edgeTrimMm;
        minReusableOffcutMm = decoded.minReusableOffcutMm;
        allowRotation = decoded.allowRotation;
        parts = decoded.parts.map((p) => ({ ...p, edgeBanding: p.edgeBanding ?? "none" }));
        if (typeof decoded.sheetUnitPrice === "number") customUnitPrice = decoded.sheetUnitPrice;
        if (typeof decoded.edgeBandingRatePerM === "number") edgeBandingRatePerM = decoded.edgeBandingRatePerM;
        if (typeof decoded.setupFee === "number") workshopSetupFee = decoded.setupFee;
        if (typeof decoded.minimumOrder === "number") workshopMinOrder = decoded.minimumOrder;
        if (typeof decoded.taxPercent === "number") workshopTaxPercent = decoded.taxPercent;
        lastMarketSynced = decoded.market;
        trackFunnelEvent("sample_loaded", { tool: "sheet-cut", market: decoded.market });
      }
    }

    if (!hydratedFromShare) {
      lastMarketSynced = regionStore.marketStandard;
      loadStarter(PANEL_CUT_STARTERS[regionStore.marketStandard][0]!.id);
    }

    trackFunnelEvent("tool_open", { tool: "sheet-cut", market: regionStore.marketStandard });

    const db = getDb();
    if (db) {
      const saved = await db.cutProgress.get("sheet-cut-active");
      if (saved?.checkedIds) {
        checkedPieceIds = new Set(saved.checkedIds);
      }
      try {
        const storedRevs = await db.cutRevisions.orderBy("createdAt").reverse().limit(12).toArray();
        revisions = storedRevs;
        if (storedRevs[0]) activeRevisionId = storedRevs[0].id;
      } catch {
        // Ignore if table not yet available
      }
    }
  });

  $effect(() => {
    const currentMarket = regionStore.marketStandard;
    if (lastMarketSynced !== null && currentMarket !== lastMarketSynced) {
      lastMarketSynced = currentMarket;
      loadStarter(PANEL_CUT_STARTERS[currentMarket][0]!.id);
    }
  });

  const PANEL_PALETTE = [
    "fill-[var(--accent-blueprint-soft)] stroke-[var(--accent-blueprint)]",
    "fill-[var(--accent-brass-soft)] stroke-[var(--accent-brass)]",
    "fill-[#e3ece6] stroke-[#2b6b4b] dark:fill-[#182720] dark:stroke-[#52b788]",
    "fill-[#ede5dc] stroke-[#7c5838] dark:fill-[#292119] dark:stroke-[#d4a373]",
    "fill-[#e6e7e9] stroke-[#4b5563] dark:fill-[#22252a] dark:stroke-[#9ca3af]",
  ];

  function colorForPart(partId: string): string {
    const idx = Math.max(0, parts.findIndex((p) => p.id === partId));
    return PANEL_PALETTE[idx % PANEL_PALETTE.length]!;
  }
</script>

<div class="studio-workbench">
  <StudioLinks />
  <section id="dimensions" class="studio-controls space-y-5" aria-label="2D sheet cut inputs">
    <div class="border-b border-[var(--border-structural)] pb-3">
      <h2 class="text-base font-semibold text-[var(--text-primary)]">Stock Sheet &amp; Panel Cuts</h2>
      <p class="text-xs text-[var(--text-secondary)]">
        Enter panel dimensions as <span class="font-mono-num">23-1/2"</span>, <span class="font-mono-num">2' 6"</span>, or <span class="font-mono-num">580mm</span>.
      </p>
    </div>

    <!-- Starters -->
    <div class="space-y-1.5">
      <span class="block text-xs font-medium text-[var(--text-secondary)]">Starter Woodworking Projects</span>
      <div class="flex flex-wrap gap-1.5">
        {#each startersForMarket as starter (starter.id)}
          <button
            type="button"
            onclick={() => loadStarter(starter.id)}
            class="rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {starter.label}
          </button>
        {/each}
        {#if !embed}
          <a
            href="/tools/cabinet-box-generator"
            class="inline-flex items-center rounded-md border border-[var(--accent-brass)]/50 bg-[var(--accent-brass-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-brass)] hover:opacity-90"
          >
            Cabinet Box Generator →
          </a>
        {/if}
      </div>
    </div>

    {#if market === "us"}
      <details class="space-y-3 rounded-xl border border-[var(--border-structural)] p-3 text-xs">
        <summary class="cursor-pointer text-sm font-bold">OSB walls &amp; plywood shelf cut lists</summary>
        <p>Loading a project replaces your list and stock settings. The examples use a 1/8″ kerf and no edge trim.</p>
        <fieldset class="space-y-2">
          <legend class="font-bold">One wall · vertical 4×8 sheets</legend>
          <div class="mt-2 flex gap-2">
            {#each ["OSB", "Plywood"] as material}
              <button type="button" class="cut-choice" aria-pressed={wallMaterial === material}
                onclick={() => wallMaterial = material === "OSB" ? "OSB" : "Plywood"}>{material}</button>
            {/each}
          </div>
          <div class="grid grid-cols-2 gap-2">
            <SmartDimensionInput label="Wall width" bind:valueMm={wallWidth} {unitSystem}
              defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={300} maxMm={30000} />
            <SmartDimensionInput label="Wall height" bind:valueMm={wallHeight} {unitSystem}
              defaultBareUnit={unitSystem === "metric" ? "m" : "ft"} minMm={300} maxMm={8 * MM_PER_FOOT} />
          </div>
          <p>Blank panels only. Excludes openings, joint gaps and framing adjustments.</p>
          <button type="button" class="cut-choice" disabled={!wallCount}
            onclick={() => replaceProject(wallMaterial === "OSB" ? "us-osb-4x8" : "us-ply-4x8", wallParts)}>
            Load {wallCount} {wallMaterial} {wallCount === 1 ? "panel" : "panels"}
          </button>
        </fieldset>
        <fieldset>
          <legend class="font-bold">12 shelves · 30″ long · two long edges banded</legend>
          <div class="mt-2 flex flex-wrap gap-2">
            <button type="button" class="cut-choice" onclick={() => shelves(12, false)}>12″ plywood</button>
            <button type="button" class="cut-choice" onclick={() => shelves(11.875, false)}>11⅞″ plywood</button>
            <button type="button" class="cut-choice" onclick={() => shelves(12, true)}>12″ MDF</button>
          </div>
          <p class="mt-2">Compare 48×96″ plywood with 49×97″ MDF. Only reduce shelf depth if your design allows it.</p>
        </fieldset>
      </details>
    {/if}

    <section aria-label="Sheet yield" class="space-y-2 text-xs" aria-live="polite">
      <h3 class="text-sm font-bold">Sheet yield &amp; reusable cuts</h3>
      {#if isOptimizing}
        <p>Updating layout…</p>
      {:else if incomplete}
        <p>Resolve unplaced parts before ordering sheets.</p>
      {:else}
        <strong>{result.totalPieces} parts · {result.totalSheets} {result.totalSheets === 1 ? "sheet" : "sheets"} · {result.wastePercent}% waste</strong>
        <p>Per sheet if cut alone in a uniform grid, including kerf and trim</p>
        {#each result.input.parts.filter(p => p.quantity > 0) as part}
          {@const grid = panelGridYield(result.input, part)}
          <p class="break-words">{part.label} · {grid.across} across × {grid.down} down = {grid.count}{grid.rotated ? " (rotated)" : ""}</p>
        {/each}
        {#if bestOffcut}
          <p>Largest reusable offcut · Sheet {bestOffcut.sheetIndex} · {formatMm(bestOffcut.widthMm, unitSystem)} × {formatMm(bestOffcut.heightMm, unitSystem)}</p>
          <details class="space-y-2">
            <summary class="cursor-pointer font-semibold">Can I cut extra parts from the offcuts?</summary>
            <div class="grid grid-cols-2 gap-2">
              <SmartDimensionInput label="Extra width" bind:valueMm={extraWidth} {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={1} maxMm={10000} />
              <SmartDimensionInput label="Extra length" bind:valueMm={extraLength} {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={1} maxMm={10000} />
            </div>
            <label class="flex items-center gap-2"><input type="checkbox" bind:checked={rotateExtra} /> Allow rotation for extra parts</label>
            <strong class="block">{extraFits.reduce((n, fit) => n + fit.count, 0)} extra pieces · preview only</strong>
            <p>Uses reusable rectangles and the current blade kerf. Your cut list stays unchanged.</p>
            <ul class="max-h-32 overflow-auto">
              {#each extraFits as fit}
                <li>{fit.id} · {fit.across} × {fit.down} = {fit.count}{fit.rotated ? " rotated" : ""}</li>
              {/each}
            </ul>
          </details>
        {:else}
          <p>No offcut meets your reuse threshold.</p>
        {/if}
        {#if workshopQuote.edgeBandingMeters > 0}
          <p>Edge banding · {formatLinear(workshopQuote.edgeBandingMeters, unitSystem)}</p>
        {/if}
      {/if}
    </section>

    <!-- Stock Sheet Config -->
    <div class="space-y-3 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-3.5">
      <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
        Standard Sheet Size
        <select
          value={stockPresetId}
          onchange={(e) => selectStockPreset((e.currentTarget as HTMLSelectElement).value)}
          class="field-input px-2.5 py-2 text-sm text-[var(--text-primary)]"
        >
          {#each presetsForMarket as preset (preset.id)}
            <option value={preset.id}>{preset.label}</option>
          {/each}
        </select>
      </label>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SmartDimensionInput
          label="Sheet Width"
          bind:valueMm={stockWidthMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={200}
          maxMm={6000}
        />
        <SmartDimensionInput
          label="Sheet Length"
          bind:valueMm={stockHeightMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={200}
          maxMm={6000}
        />
      </div>

      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <SmartDimensionInput
          label="Saw Kerf"
          bind:valueMm={kerfMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={0}
          maxMm={20}
        />
        <SmartDimensionInput
          label="Edge Trim"
          bind:valueMm={edgeTrimMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={0}
          maxMm={100}
        />
        <SmartDimensionInput
          label="Min Offcut"
          bind:valueMm={minReusableOffcutMm}
          {unitSystem}
          defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
          style="inches-only"
          metricUnit="mm"
          minMm={25}
          maxMm={1500}
        />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
          <input type="checkbox" bind:checked={allowRotation} class="accent-[var(--accent-blueprint)]" />
          Allow 90° part rotation (ignore wood grain)
        </label>

        {#if grainComparison.sheetsSaved > 0 || Math.abs(grainComparison.lockedWastePercent - grainComparison.freeWastePercent) >= 1}
          <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
            {grainComparison.sheetsSaved > 0
              ? `Rotation saves ${grainComparison.sheetsSaved} sheet${grainComparison.sheetsSaved > 1 ? "s" : ""} (${grainComparison.freeWastePercent}% vs ${grainComparison.lockedWastePercent}% waste)`
              : `Free rotation: ${grainComparison.freeWastePercent}% waste vs ${grainComparison.lockedWastePercent}% grain-locked`}
          </span>
        {/if}

        <label class="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <span>Sheet Price ({currencySymbol})</span>
          <input
            type="number"
            min={0}
            step="0.01" placeholder="Price"
            value={customUnitPrice ?? ""}
            oninput={(e) => {
              const v = e.currentTarget.valueAsNumber;
              customUnitPrice = Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
            }}
            class="field-input font-mono-num w-20 px-2 py-1 text-right text-xs text-[var(--text-primary)]"
          />
        </label>
      </div>
    </div>

    <!-- Parts Table -->
    <div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-medium text-[var(--text-secondary)]">
          Required Panels ({parts.length} types, {result.totalPieces} placed)
        </span>
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onclick={() => {
              aiScanOpen = !aiScanOpen;
              if (aiScanOpen) pasteOpen = false;
            }}
            aria-expanded={aiScanOpen}
            class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
          >
            <Camera class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Photo / Notes
          </button>
          <button
            type="button"
            onclick={() => {
              pasteOpen = !pasteOpen;
              if (pasteOpen) aiScanOpen = false;
            }}
            aria-expanded={pasteOpen}
            class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            <ClipboardPaste class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Paste CSV
          </button>
          <button
            type="button"
            onclick={addPart}
            class="inline-flex items-center gap-1 rounded-full bg-[var(--accent-blueprint)] px-3 py-1 text-xs font-semibold text-[var(--accent-blueprint-fg)] hover:bg-[var(--accent-blueprint-hover)]"
          >
            <Plus class="h-3.5 w-3.5" />
            Add panel
          </button>
        </div>
      </div>

      {#if aiScanOpen}
        <div class="space-y-3 rounded-xl border border-[var(--accent-brass)]/50 bg-[var(--bg-subtle)]/80 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <span class="block text-xs font-semibold text-[var(--text-primary)]">
                Scan Sketch Photo or Messy Client Notes
              </span>
              <span class="text-[11px] text-[var(--text-secondary)]">
                Upload a photo of a handwritten cut list or paste an email — verify every dimension before nesting.
              </span>
            </div>
            <button
              type="button"
              onclick={() => (aiScanOpen = false)}
              aria-label="Close photo and notes scanner"
              class="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--field)] hover:text-[var(--text-primary)]"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <label class="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--field)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]">
              <Camera class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              {aiScanImagePreview ? "Change photo" : "Upload / take photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onchange={handleAiPhotoSelected}
                class="sr-only"
              />
            </label>
            {#if aiScanImagePreview}
              <button
                type="button"
                onclick={() => (aiScanImagePreview = null)}
                class="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Remove photo
              </button>
            {/if}
          </div>

          {#if aiScanImagePreview}
            <img
              src={aiScanImagePreview}
              alt="Uploaded cut list sketch preview"
              class="max-h-36 rounded-lg border border-[var(--border-structural)] object-contain bg-[var(--bg-surface)]"
            />
          {/if}

          <textarea
            rows={3}
            bind:value={aiScanText}
            placeholder={unitSystem === "metric"
              ? "Optional notes or paste email: e.g. 2 sides 580x720mm, 3 shelves 864x580mm (2 long edges banded)"
              : "Optional notes or paste email: e.g. 2 cabinet sides 23-1/2 x 30 in, 3 shelves 34 x 11-1/4 in"}
            class="field-input w-full resize-none px-2.5 py-2 text-xs text-[var(--text-primary)]"
          ></textarea>

          <button
            type="button"
            onclick={runAiCutListExtract}
            disabled={aiScanLoading || (!aiScanImagePreview && !aiScanText.trim())}
            class="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-blueprint)] px-3 py-2 text-xs font-bold text-[var(--accent-blueprint-fg)] transition hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-50"
          >
            {#if aiScanLoading}
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              {aiScanImagePreview ? "Reading photo with Vision AI…" : "Extracting cut list…"}
            {:else}
              <Wand2 class="h-3.5 w-3.5" />
              Extract Panels to Preview
            {/if}
          </button>

          {#if aiScanError}
            <p class="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300">
              {aiScanError}
            </p>
          {/if}

          {#if aiScanNotes}
            <p class="text-[11px] text-[var(--text-secondary)]">{aiScanNotes}</p>
          {/if}

          {#if aiExtractedParts.length > 0}
            <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
              <div class="flex items-center justify-between text-[11px] font-semibold text-[var(--text-primary)]">
                <span>Extracted Preview ({aiExtractedParts.length} lines)</span>
                <span class="text-[var(--text-secondary)]">Check before applying</span>
              </div>
              <div class="max-h-40 space-y-1 overflow-y-auto pr-1 text-xs">
                {#each aiExtractedParts as ep, i}
                  <div class="flex items-center justify-between gap-2 rounded bg-[var(--bg-subtle)] px-2 py-1">
                    <span class="truncate font-medium text-[var(--text-primary)]">{ep.label}</span>
                    <span class="font-mono-num shrink-0 text-[11px] text-[var(--text-secondary)]">
                      {formatMm(ep.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(ep.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} · qty {ep.quantity}
                    </span>
                  </div>
                {/each}
              </div>
              <div class="flex items-center justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  onclick={() => applyAiExtractedParts("append")}
                  class="rounded-full border border-[var(--border-structural)] bg-[var(--field)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
                >
                  Append Panels
                </button>
                <button
                  type="button"
                  onclick={() => applyAiExtractedParts("replace")}
                  class="rounded-full bg-[var(--accent-blueprint)] px-3 py-1 text-xs font-semibold text-[var(--accent-blueprint-fg)] hover:bg-[var(--accent-blueprint-hover)]"
                >
                  Replace List
                </button>
              </div>
            </div>
          {/if}
        </div>
      {/if}

      {#if pasteOpen}
        <div class="space-y-2 rounded-lg border border-[var(--accent-blueprint)] bg-[var(--bg-subtle)]/70 p-3">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold text-[var(--text-primary)]">Bulk Paste Cut List (Excel / Google Sheets / CSV)</span>
            <span class="font-mono-num text-[11px] text-[var(--text-secondary)]">
              Label, Width, Length, Qty[, Edge]
            </span>
          </div>
          <textarea
            rows={4}
            bind:value={pasteText}
            placeholder={unitSystem === "metric"
              ? "Side Panel, 580, 720, 2, 2 long\nTop Shelf, 864, 580, 3, 4 sides"
              : "Side Panel, 23-1/2\", 30\", 2, 2 long\nShelf, 34\", 11-1/4\", 3, 4 sides"}
            class="field-input font-mono-num w-full px-2.5 py-2 text-xs"
          ></textarea>
          {#if parsedPaste.errors.length > 0}
            <div class="rounded border border-[var(--status-waste)] bg-[var(--status-waste-soft)] px-2.5 py-1.5 text-[11px] text-[var(--status-waste)]">
              {#each parsedPaste.errors.slice(0, 4) as err}
                <div>Line {err.lineNumber}: {err.reason}</div>
              {/each}
            </div>
          {/if}
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-mono-num text-[11px] text-[var(--text-secondary)]">
              {parsedPaste.rows.length} valid {parsedPaste.rows.length === 1 ? "row" : "rows"} ready
            </span>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                disabled={parsedPaste.rows.length === 0}
                onclick={() => applyPastedRows("append")}
                class="rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)] disabled:opacity-40"
              >
                Append Rows
              </button>
              <button
                type="button"
                disabled={parsedPaste.rows.length === 0}
                onclick={() => applyPastedRows("replace")}
                class="rounded-full bg-[var(--accent-blueprint)] px-3 py-1 text-xs font-semibold text-[var(--accent-blueprint-fg)] hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-40"
              >
                Replace List
              </button>
            </div>
          </div>
        </div>
      {/if}

      <div class="space-y-2">
        {#each parts as part, index (part.id)}
          <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
            <div class="flex items-center gap-2">
              <input
                type="text"
                bind:value={part.label}
                aria-label={`Panel ${index + 1} label`}
                placeholder={`Panel ${index + 1}`}
                class="field-input flex-1 px-2.5 py-1 text-sm"
              />
              <input
                type="number"
                min={1}
                max={100}
                aria-label={`Panel ${index + 1} quantity`}
                bind:value={part.quantity}
                class="field-input font-mono-num w-16 px-2 py-1 text-center text-sm"
              />
              {#if allowRotation}
                <button
                  type="button"
                  title={part.canRotate !== false ? "Can rotate 90°" : "Grain locked (no rotation)"}
                  onclick={() => (part.canRotate = part.canRotate === false)}
                  class="inline-flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-medium {part.canRotate !== false
                    ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
                    : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}"
                >
                  <RotateCw class="h-3 w-3" />
                  {part.canRotate !== false ? "Rot" : "Grain"}
                </button>
              {/if}
              <button
                type="button"
                onclick={() => removePart(part.id)}
                disabled={parts.length <= 1}
                aria-label="Remove panel"
                class="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--status-waste-soft)] hover:text-[var(--status-waste)] disabled:opacity-30"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <SmartDimensionInput
                label="Width"
                bind:valueMm={part.widthMm}
                {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
                style="inches-only"
                metricUnit="mm"
                minMm={10}
                maxMm={10000}
                compact
              />
              <SmartDimensionInput
                label="Length"
                bind:valueMm={part.heightMm}
                {unitSystem}
                defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
                style="inches-only"
                metricUnit="mm"
                minMm={10}
                maxMm={10000}
                compact
              />
            </div>

            <div class="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[var(--text-secondary)]">
              <span>Edge banding</span>
              <select
                aria-label={`Panel ${index + 1} edge banding`}
                value={part.edgeBanding ?? "none"}
                onchange={(e) => {
                  part.edgeBanding = (e.currentTarget as HTMLSelectElement).value as EdgeBandingPreset;
                }}
                class="field-input px-2 py-0.5 text-[11px] text-[var(--text-primary)]"
              >
                <option value="none">No edge</option>
                <option value="two_long">2 long edges</option>
                <option value="all_four">All 4 sides</option>
              </select>
            </div>
          </div>
        {/each}
      </div>
    </div>
  </section>

  <section id="estimate" class="studio-output space-y-4" aria-label="2D sheet nesting layout">
    {#if result.unplacedParts.length > 0 || result.warnings.length > 0}
      <div class="flex items-start gap-2.5 rounded-xl border border-[var(--status-waste)] bg-[var(--status-waste-soft)] p-3.5 text-xs text-[var(--status-waste)]">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
        <div class="space-y-1">
          {#each result.warnings as w}
            <p class="font-semibold">{w}</p>
          {/each}
          {#each result.unplacedParts as u}
            <p>
              <strong>{u.label}</strong> ({formatMm(u.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(u.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}): {u.reason}
            </p>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Slim Telemetry Strip + Actions -->
    <div class="surface-card space-y-3 p-4">
      <div class="grid grid-cols-2 gap-3 border-b border-[var(--border-structural)] pb-3 sm:grid-cols-4">
        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Sheets Required</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--accent-brass)]">
            {result.totalSheets}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {customUnitPrice == null ? "Add sheet price" : currencySymbol + (result.totalSheets * effectiveUnitPrice).toFixed(2)}
          </div>
        </div>

        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Sheet Waste</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--text-primary)]">
            {result.wastePercent}%
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {formatArea(result.wasteAreaM2, unitSystem)} drop
          </div>
        </div>

        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Reusable Drops</div>
          <div class="font-mono-num mt-0.5 text-2xl font-bold text-[var(--status-reusable)]">
            {result.reusableOffcuts.length}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            ≥ {formatMm(minReusableOffcutMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
          </div>
        </div>

        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">Saw Travel</div>
          <div class="font-mono-num mt-0.5 text-xl font-bold text-[var(--text-primary)]">
            {formatLinear(result.totalCutLengthMm / 1000, unitSystem)}
          </div>
          <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {result.rotatedPieces} rotated 90°
          </div>
        </div>
      </div>

      <!-- Actions -->
      <div class="flex flex-wrap items-center justify-between gap-2 pb-0.5 text-[11px] text-[var(--text-secondary)]">
        <span class="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-0.5">
          Optimizer 2.0 · {result.strategyUsed}
        </span>
        {#if result.sheetsSavedVsBaseline > 0}
          <span class="font-mono-num font-semibold text-emerald-700 dark:text-emerald-300">
            Saves {result.sheetsSavedVsBaseline} sheet{result.sheetsSavedVsBaseline > 1 ? "s" : ""} vs baseline
          </span>
        {/if}
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={incomplete}
          onclick={handleAddToProject}
          class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
        >
          {#if addedMessage}
            <Check class="h-3.5 w-3.5" />
            {addedMessage}
          {:else}
            <FolderPlus class="h-3.5 w-3.5" />
            {getUiStrings(regionStore.uiLang).addToBom}
          {/if}
        </button>

        <button
          type="button"
          disabled={incomplete}
          onclick={handleExportPdf}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Shop Cut PDF ({regionStore.config.paperFormat === "letter" ? "Letter" : "A4"})
        </button>

        <button
          type="button"
          disabled={incomplete || customUnitPrice == null}
          onclick={handleExportClientQuotePdf}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          <FileSpreadsheet class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Client Quote PDF
        </button>

        <button
          type="button"
          disabled={incomplete}
          onclick={handleExportLabelsPdf}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          title="Printable 3x8 shop part labels with edge-banding diagrams"
        >
          <Tag class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Part Labels PDF
        </button>

        <button
          type="button"
          disabled={incomplete}
          onclick={handleExportDxf}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          title="AutoCAD R12 DXF for Fusion 360, VCarve, Easel, Carbide Create & CNC"
        >
          <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          CNC DXF ({unitSystem === "metric" ? "mm" : "in"})
        </button>

        <button
          type="button"
          onclick={copyShareUrl}
          class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          {#if shareCopied}
            <Check class="h-3.5 w-3.5 text-[var(--status-reusable)]" />
            Share Link Copied
          {:else}
            <Share2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Share Link
          {/if}
        </button>

        {#if !embed}
          <button
            type="button"
            onclick={() => (embedModalOpen = true)}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Code2 class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Embed
          </button>
        {/if}

        {#if checkedPieceIds.size > 0}
          <button
            type="button"
            onclick={async () => {
              checkedPieceIds = new Set();
              const db = getDb();
              if (db) await db.cutProgress.delete("sheet-cut-active");
            }}
            class="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            Reset ({checkedPieceIds.size})
          </button>
        {/if}
      </div>
      <!-- Workshop Quote & Edge Banding Bar -->
      <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-3">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold text-[var(--text-primary)]">Workshop Pricing &amp; Edge Banding</span>
            {#if workshopQuote.minimumApplied}
              <span class="rounded-full bg-[var(--accent-brass-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-brass)]">
                Min order applied
              </span>
            {/if}
            {#if isOptimizing}
              <span class="font-mono-num text-[10px] text-[var(--text-secondary)]">Optimizing…</span>
            {/if}
          </div>
          <div class="font-mono-num text-sm font-bold text-[var(--accent-brass)]">
            {incomplete ? "Incomplete layout" : customUnitPrice == null ? "Draft · add sheet price" : "Client total " + currencySymbol + workshopQuote.grandTotal.toFixed(2)}
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
            Edge Rate ({currencySymbol}/m)
            <input
              type="number"
              min={0}
              step="0.25"
              bind:value={edgeBandingRatePerM}
              class="field-input font-mono-num px-2 py-1 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
            Setup Fee ({currencySymbol})
            <input
              type="number"
              min={0}
              step="1"
              bind:value={workshopSetupFee}
              class="field-input font-mono-num px-2 py-1 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
            Min Order ({currencySymbol})
            <input
              type="number"
              min={0}
              step="5"
              bind:value={workshopMinOrder}
              class="field-input font-mono-num px-2 py-1 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
            Tax (%)
            <input
              type="number"
              min={0}
              max={50}
              step="0.5"
              bind:value={workshopTaxPercent}
              class="field-input font-mono-num px-2 py-1 text-xs text-[var(--text-primary)]"
            />
          </label>
        </div>
        <div class="font-mono-num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-secondary)]">
          <span>Sheets · {customUnitPrice == null ? "Unpriced" : currencySymbol + workshopQuote.sheetsCost.toFixed(2)}</span>
          <span>
            Edge Banding: {formatLinear(workshopQuote.edgeBandingMeters, unitSystem)} ({currencySymbol}{workshopQuote.edgeBandingCost.toFixed(2)})
          </span>
          {#if workshopQuote.setupFee > 0}
            <span>Setup: {currencySymbol}{workshopQuote.setupFee.toFixed(2)}</span>
          {/if}
          {#if workshopQuote.taxAmount > 0}
            <span>Tax: {currencySymbol}{workshopQuote.taxAmount.toFixed(2)}</span>
          {/if}
        </div>

        <!-- Revisions & Live "Was -> Now" Diff Bar (W2.3) -->
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-structural)] pt-2.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onclick={saveRevision}
              class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
            >
              {#if revisionMessage}
                <Check class="h-3 w-3 text-[var(--status-reusable)]" />
                {revisionMessage}
              {:else}
                <Save class="h-3 w-3 text-[var(--accent-brass)]" />
                Save Revision (#{(revisions[0]?.revNumber ?? 0) + 1})
              {/if}
            </button>

            {#each revisions.slice(0, 4) as rev (rev.id)}
              <button
                type="button"
                onclick={() => loadRevision(rev)}
                class="font-mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] {activeRevisionId === rev.id
                  ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] font-semibold text-[var(--accent-brass)]'
                  : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'}"
                title={`Restore ${rev.label} (${currencySymbol}${rev.snapshotSummary.grandTotal.toFixed(2)})`}
              >
                <History class="h-2.5 w-2.5" />
                {rev.label} · {currencySymbol}{rev.snapshotSummary.grandTotal.toFixed(0)}
              </button>
            {/each}
          </div>

          {#if activeRevision && revisionDiff?.hasChanges}
            <div class="font-mono-num flex flex-wrap items-center gap-2 rounded-lg border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)]">
              <span class="text-[var(--text-secondary)]">vs {activeRevision.label}:</span>
              {#if revisionDiff.sheetsDelta !== 0}
                <span>{fmtSigned(revisionDiff.sheetsDelta)} {Math.abs(revisionDiff.sheetsDelta) === 1 ? "sheet" : "sheets"}</span>
              {/if}
              {#if Math.abs(revisionDiff.edgeBandingMetersDelta) >= 0.01}
                <span>{fmtSigned(revisionDiff.edgeBandingMetersDelta, 1)} m edge</span>
              {/if}
              <span class="text-[var(--accent-brass)]">{fmtSigned(revisionDiff.grandTotalDelta, 2, currencySymbol)}</span>
            </div>
          {/if}
        </div>
      </div>
    </div>

    <!-- 2D Sheet Cut Maps -->
    <div class="studio-canvas space-y-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">
            Interactive 2D Guillotine Cutting Diagrams
          </h3>
          <p class="text-xs text-[var(--text-secondary)]">
            Click any nested panel to check it off as you rip and crosscut on your table saw or track saw.
          </p>
        </div>
        <div class="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
          {#if hoveredPanel}
            <span class="font-mono-num font-semibold text-[var(--accent-brass)]">
              {hoveredPanel.label}: {hoveredPanel.dims}
            </span>
          {:else}
            <span class="inline-flex items-center gap-1">
              <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)]"></span>
              Cut panel
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="inline-block h-2.5 w-2.5 rounded-xs border border-[var(--status-reusable)] bg-[var(--status-reusable-soft)]"></span>
              Reusable drop
            </span>
          {/if}
        </div>
      </div>

      <div class="space-y-4">
        {#each result.sheets as sheet (sheet.index)}
          <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3.5">
            <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-mono-num font-semibold text-[var(--text-primary)]">
                Sheet #{sheet.index} — {formatMm(result.input.stockWidthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(result.input.stockHeightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
              </span>
              <span class="font-mono-num text-[var(--text-secondary)]">
                {sheet.placements.length} pcs · Used {formatArea(sheet.usedAreaM2, unitSystem)} · Waste {sheet.wastePercent}%
              </span>
            </div>

            <!-- Rotate landscape view when sheetHeight > sheetWidth? Display actual orientation portrait/landscape cleanly -->
            <div class="mx-auto max-w-md">
              <svg
                viewBox={`0 0 ${result.input.stockWidthMm} ${result.input.stockHeightMm}`}
                class="max-h-[420px] w-full rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)]/40"
                role="img"
                aria-label={`2D cutting diagram for stock sheet ${sheet.index}`}
              >
                <!-- Edge trim border visual if > 0 -->
                {#if result.input.edgeTrimMm > 0}
                  <rect
                    x={result.input.edgeTrimMm}
                    y={result.input.edgeTrimMm}
                    width={result.usableWidthMm}
                    height={result.usableHeightMm}
                    fill="none"
                    stroke="var(--border-strong)"
                    stroke-width={Math.max(2, result.input.stockWidthMm * 0.003)}
                    stroke-dasharray="16 10"
                  />
                {/if}

                <!-- Reusable offcuts -->
                {#each sheet.offcuts as offcut (offcut.id)}
                  {#if offcut.reusable}
                    <rect
                      x={offcut.xMm}
                      y={offcut.yMm}
                      width={offcut.widthMm}
                      height={offcut.heightMm}
                      class="fill-[#dcfce7]/60 stroke-[#15803d] dark:fill-[#163b28]/45 dark:stroke-[#4ade80]"
                      stroke-width={Math.max(2, result.input.stockWidthMm * 0.0025)}
                      stroke-dasharray="18 10"
                    />
                    <text x={offcut.xMm + offcut.widthMm / 2} y={offcut.yMm + offcut.heightMm / 2}
                      text-anchor="middle" dominant-baseline="middle"
                      font-size={Math.min(offcut.widthMm / 7, offcut.heightMm / 3, result.input.stockWidthMm * 0.028)}
                      class="fill-[#166534] dark:fill-[#86efac]">{offcut.id}</text>
                  {/if}
                {/each}

                <!-- Placed panels -->
                {#each sheet.placements as piece (piece.pieceId)}
                  {@const isDone = checkedPieceIds.has(piece.pieceId)}
                  {@const isHovered = hoveredPieceId === piece.pieceId}
                  {@const isDimmed = hoveredPieceId !== null && hoveredPieceId !== piece.pieceId}
                  {@const showText = piece.widthMm >= result.input.stockWidthMm * 0.14 && piece.heightMm >= result.input.stockHeightMm * 0.06}
                  {@const pieceDims = `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`}
                  <g
                    role="button"
                    tabindex="0"
                    onmouseenter={() => {
                      hoveredPieceId = piece.pieceId;
                      hoveredPanel = { label: piece.label, dims: pieceDims };
                    }}
                    onmouseleave={() => {
                      hoveredPieceId = null;
                      hoveredPanel = null;
                    }}
                    onclick={() => togglePieceCheck(piece.pieceId)}
                    onkeydown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        togglePieceCheck(piece.pieceId);
                      }
                    }}
                    class="cursor-pointer transition-opacity {isDone ? 'opacity-40' : isDimmed ? 'opacity-65' : 'opacity-100'}"
                  >
                    <title>
                      {piece.label}: {formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}{piece.rotated ? " (Rotated 90°)" : ""}
                    </title>
                    <rect
                      x={piece.xMm}
                      y={piece.yMm}
                      width={piece.widthMm}
                      height={piece.heightMm}
                      stroke-width={isHovered ? Math.max(5, result.input.stockWidthMm * 0.008) : Math.max(2, result.input.stockWidthMm * 0.0035)}
                      class={isHovered ? `${colorForPart(piece.partId)} stroke-[var(--accent-brass)]` : colorForPart(piece.partId)}
                    />
                    {#if showText}
                      <text
                        x={piece.xMm + piece.widthMm / 2}
                        y={piece.yMm + piece.heightMm / 2 - result.input.stockHeightMm * 0.012}
                        text-anchor="middle"
                        font-size={Math.max(28, result.input.stockWidthMm * 0.032)}
                        class="fill-[var(--text-primary)] font-semibold"
                      >
                        {isDone ? "✓ " : ""}{piece.label.slice(0, 14)}{piece.rotated ? " ↻" : ""}
                      </text>
                      <text
                        x={piece.xMm + piece.widthMm / 2}
                        y={piece.yMm + piece.heightMm / 2 + result.input.stockHeightMm * 0.022}
                        text-anchor="middle"
                        font-size={Math.max(24, result.input.stockWidthMm * 0.026)}
                        class="fill-[var(--text-secondary)] font-mono-num"
                      >
                        {formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × {formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}
                      </text>
                    {/if}
                  </g>
                {/each}
              </svg>
            </div>

            <!-- Interactive Cut Chips -->
            <div class="mt-3 flex flex-wrap gap-1.5">
              {#each sheet.placements as piece (piece.pieceId)}
                {@const isDone = checkedPieceIds.has(piece.pieceId)}
                {@const isHovered = hoveredPieceId === piece.pieceId}
                {@const chipDims = `${formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })} × ${formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}`}
                <button
                  type="button"
                  onmouseenter={() => {
                    hoveredPieceId = piece.pieceId;
                    hoveredPanel = { label: piece.label, dims: chipDims };
                  }}
                  onmouseleave={() => {
                    hoveredPieceId = null;
                    hoveredPanel = null;
                  }}
                  onclick={() => togglePieceCheck(piece.pieceId)}
                  class="font-mono-num inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors {isDone
                    ? 'border-[var(--status-reusable)] bg-[var(--status-reusable-soft)] text-[var(--status-reusable)] line-through'
                    : isHovered
                      ? 'border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]'}"
                >
                  <span>{isDone ? "✓" : "○"}</span>
                  <span>{piece.label}</span>
                  <strong>{formatMm(piece.widthMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}×{formatMm(piece.heightMm, unitSystem, { style: "inches-only", metricUnit: "mm" })}</strong>
                  {#if piece.rotated}
                    <span class="text-[var(--accent-blueprint)]">↻</span>
                  {/if}
                </button>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    </div>

    <!-- Purchase Scenarios + Math Proof + Retailers -->
    <div class="surface-card space-y-4 p-4 sm:p-5">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {#each result.scenarios as sc (sc.id)}
          <div class="rounded-lg border p-3 {sc.id === 'recommended' ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)]/50' : 'border-[var(--border-structural)] bg-[var(--bg-subtle)]/40'}">
            <div class="text-xs font-semibold text-[var(--text-primary)]">{sc.label}</div>
            <div class="font-mono-num mt-1 text-lg font-bold text-[var(--text-primary)]">
              {sc.sheets} {sc.sheets === 1 ? "sheet" : "sheets"}
            </div>
            <p class="mt-0.5 text-[11px] text-[var(--text-secondary)]">{sc.wasteNote}</p>
          </div>
        {/each}
      </div>

      <div class="border-t border-[var(--border-structural)] pt-3">
        <h3 class="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Math Proof</h3>
        <ul class="font-mono-num mt-1.5 space-y-1 text-[11px] text-[var(--text-secondary)]">
          {#each result.mathProof as line}
            <li>• {line}</li>
          {/each}
        </ul>
      </div>

      <div class="flex flex-wrap items-center gap-2 border-t border-[var(--border-structural)] pt-3 text-xs">
        <span class="text-[var(--text-secondary)]">Check local sheet prices:</span>
        {#each retailers as shop}
          <a
            href={shop.url}
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 rounded-md border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            {shop.name}
            <ExternalLink class="h-3 w-3 text-[var(--text-secondary)]" />
          </a>
        {/each}
      </div>
    </div>
  </section>
  <StickyEstimateBar
    headline={`${result.totalSheets} ${result.totalSheets === 1 ? "sheet" : "sheets"}`}
    sublabel={`${incomplete ? "Incomplete layout" : customUnitPrice == null ? "Unpriced" : currencySymbol + workshopQuote.grandTotal.toFixed(2)} · ${result.wastePercent}% waste`}
    onAdd={incomplete ? undefined : handleAddToProject}
    {addedMessage}
    {embed}
  />
</div>

<EmbedModal
  bind:open={embedModalOpen}
  embedPath="/embed/sheet-cut-optimizer"
  title="2D Plywood & Sheet Cut Optimizer"
  marketStandard={market}
  theme={regionStore.theme}
/>
<style>
  .cut-choice {
    border: 1px solid var(--border-structural);
    padding: 0.6rem;
    border-radius: 0.5rem;
    font-weight: 600;
  }
  .cut-choice:hover, .cut-choice[aria-pressed="true"] {
    background: var(--accent-blueprint);
    color: var(--accent-blueprint-fg);
  }
</style>
