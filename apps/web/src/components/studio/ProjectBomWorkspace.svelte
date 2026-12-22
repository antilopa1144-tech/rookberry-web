<script lang="ts">
  import { readPrice, unitKey } from "../../lib/pricing";
  import { onMount } from "svelte";
  import {
    Briefcase,
    Check,
    CheckCircle2,
    Copy,
    Download,
    ExternalLink,
    FileDown,
    FileSpreadsheet,
    FolderPlus,
    History,
    ImagePlus,
    Link2,
    Loader2,
    Plus,
    Receipt,
    RefreshCw,
    Save,
    ShieldCheck,
    ShoppingCart,
    Smartphone,
    Trash2,
    Upload,
    Wand2,
  } from "@lucide/svelte";
  import {
    computeProjectQuote,
    createQuoteRevisionSnapshot,
    DEFAULT_QUOTE_TAX,
    diffQuoteRevisions,
    estimateLaborFromBom,
    formatMinorMoney,
    REGION_PRESETS,
    type LaborBenchmarkResult,
    type MarketStandard,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { trackFunnelEvent } from "../../lib/analytics";
  import {
    deletePriceBookEntry,
    ensureActiveProject,
    exportPriceBookCsv,
    exportWorkspaceBackupJson,
    getDb,
    getProjectPhotos,
    getStoredActiveProjectId,
    importPriceBookCsv,
    importWorkspaceBackupJson,
    listPriceBookEntries,
    savePriceBookEntry,
    normalizeMaterialKey,
    setActiveProjectId,
    type StoredBomItem,
    type StoredPriceBookEntry,
    type StoredProject,
    type StoredProjectPhoto,
    type StoredQuoteRevision,
    type StoredQuoteSettings,
  } from "../../lib/db";
  import AssembliesBar from "./AssembliesBar.svelte";
  import JobsitePhotoMarkup from "./JobsitePhotoMarkup.svelte";
  import {
    compressImageToDataUrl,
    compressLogoToPngDataUrl,
    draftQuoteScopeWithAi,
    runBomSanityCheckWithAi,
    scanSupplierPricesWithAi,
    type AiSanitySuggestion,
    type AiScannedPriceItem,
  } from "../../lib/ai-client";
  import { downloadClientQuotePdf, downloadProjectBomPdf } from "../../lib/pdf-export";
  import { getTurnstileToken } from "../../lib/turnstile";

  function defaultQuoteSettings(market: MarketStandard): StoredQuoteSettings {
    const tax = DEFAULT_QUOTE_TAX[market];
    return {
      companyName: "",
      clientName: "",
      quoteNumber: "Q-1001",
      validDays: 30,
      markupPercent: 0,
      laborHours: 0,
      laborRate: 0,
      laborFlatFee: 0,
      taxPercent: 0,
      taxLabor: tax.taxLabor,
      notes: "",
    };
  }

  let projects = $state<StoredProject[]>([]);
  let activeProjectId = $state<string>("");
  let items = $state<StoredBomItem[]>([]);
  let newProjectName = $state("");
  let activeTab = $state<"bom" | "quote">("bom");
  let backupStatus = $state<string | null>(null);
  let backupFileInput = $state<HTMLInputElement | null>(null);

  let quoteSettings = $state<StoredQuoteSettings>(defaultQuoteSettings("us"));
  let lastQuoteProjectId = $state<string>("");
  let quoteRevisions = $state<StoredQuoteRevision[]>([]);
  let projectPhotos = $state<StoredProjectPhoto[]>([]);
  let priceBookCount = $state(0);
  let priceBookEntries = $state<StoredPriceBookEntry[]>([]);
  let priceBookOpen = $state(false);
  let priceBookCsvInput = $state<HTMLInputElement | null>(null);

  // Hosted Live Client Quote (/q/:id) & Cross-Device Sync Code state
  let publishingQuote = $state(false);
  let quotePublishError = $state<string | null>(null);
  let publishedLinkCopied = $state(false);
  let publishedApproval = $state<{
    status: "pending" | "approved";
    signerName?: string;
    approvedAt?: string;
    viewCount?: number;
    firstViewedAt?: string;
    changeOrders?: Array<{ id: string; title: string; amount: number; status: "pending" | "approved" }>;
    clientComments?: Array<{ id: string; author: string; text: string; createdAt: string }>;
  } | null>(null);

  let coTitleInput = $state("");
  let coAmountInput = $state(150);
  let coBusy = $state(false);
  let webhookTestBusy = $state(false);
  let webhookTestMsg = $state<string | null>(null);

  let cloudEmail = $state("");
  let cloudPasscode = $state("");
  let cloudBusy = $state(false);
  let cloudStatus = $state<string | null>(null);

  let syncOpen = $state(false);
  let syncBusy = $state(false);
  let syncCodeGenerated = $state<string | null>(null);
  let syncCodeInput = $state("");
  let syncMessage = $state<string | null>(null);

  // AI Pre-Order Sanity Check & AI Scope Drafter state
  let sanityLoading = $state(false);
  let sanitySummary = $state<string | null>(null);
  let sanitySuggestions = $state<AiSanitySuggestion[]>([]);
  let sanityError = $state<string | null>(null);
  let addedSuggestionNames = $state<Set<string>>(new Set());

  let scopeDrafting = $state(false);
  let scopeError = $state<string | null>(null);
  let logoError = $state<string | null>(null);
  let laborBenchmark = $state<LaborBenchmarkResult | null>(null);

  function applyAutoLaborEstimate() {
    if (items.length === 0) return;
    const res = estimateLaborFromBom(
      items.map((i) => ({
        sourceTool: i.sourceTool,
        name: i.name,
        purchaseCount: i.purchaseCount,
        purchaseUnitLabel: i.purchaseUnitLabel,
      })),
      projectMarket,
    );
    laborBenchmark = res;
    quoteSettings.laborHours = res.recommendedHours;
    void persistQuoteSettings();
    backupStatus = `Estimated ${res.recommendedHours} hrs (${res.crewDays} crew-day) across ${res.breakdown.length} trade(s)`;
    setTimeout(() => (backupStatus = null), 2800);
  }

  // AI Receipt / Supplier Price List Scanner state
  let priceScanOpen = $state(false);
  let priceScanText = $state("");
  let priceScanLoading = $state(false);
  let priceScanError = $state<string | null>(null);
  let priceScanNotes = $state<string | null>(null);
  let priceScanSupplier = $state<string | null>(null);
  let priceScanItems = $state<Array<AiScannedPriceItem & { selected: boolean }>>([]);

  async function handlePriceScanPhoto(ev: Event) {
    const inputEl = ev.currentTarget as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = "";
    if (!file || priceScanLoading) return;
    priceScanLoading = true;
    priceScanError = null;
    priceScanNotes = null;
    try {
      const imageDataUrl = await compressImageToDataUrl(file, 1400, 0.82);
      const res = await scanSupplierPricesWithAi({
        imageDataUrl,
        text: priceScanText.trim() || undefined,
        marketStandard: projectMarket,
        currencySymbol,
      });
      priceScanSupplier = res.supplier ?? null;
      priceScanNotes = res.notes;
      priceScanItems = res.items.map((it) => ({ ...it, selected: false }));
    } catch (err) {
      priceScanError = err instanceof Error ? err.message : "Could not scan receipt photo.";
    } finally {
      priceScanLoading = false;
    }
  }

  async function handlePriceScanText() {
    if (!priceScanText.trim() || priceScanLoading) return;
    priceScanLoading = true;
    priceScanError = null;
    priceScanNotes = null;
    try {
      const res = await scanSupplierPricesWithAi({
        text: priceScanText.trim(),
        marketStandard: projectMarket,
        currencySymbol,
      });
      priceScanSupplier = res.supplier ?? null;
      priceScanNotes = res.notes;
      priceScanItems = res.items.map((it) => ({ ...it, selected: false }));
    } catch (err) {
      priceScanError = err instanceof Error ? err.message : "Could not extract prices from text.";
    } finally {
      priceScanLoading = false;
    }
  }

  async function applyScannedPrices(alsoAddUnmatchedToBom: boolean) {
    const db = getDb();
    if (!db || !activeProjectId) return;
    const selected = priceScanItems.filter((it) => it.selected && it.unitPrice > 0);
    if (selected.length === 0) return;

    const now = Date.now();
    let updatedBomCount = 0;
    let addedBomCount = 0;

    for (const scanned of selected) {
      await savePriceBookEntry({
        marketStandard: projectMarket,
        name: scanned.name,
        unitPrice: scanned.unitPrice,
        unitLabel: scanned.unitLabel,
      });

      let matched = false;
      for (const bomItem of items) {
        if (normalizeMaterialKey(bomItem.name) === normalizeMaterialKey(scanned.name) &&
            unitKey(bomItem.purchaseUnitLabel) === unitKey(scanned.unitLabel) &&
            (!bomItem.currencyCode || bomItem.currencyCode === currencyCode)) {
          await db.bomItems.update(bomItem.id, {
            unitPrice: scanned.unitPrice,
            priceUpdatedAt: now, priceEntered: true,
          });
          updatedBomCount += 1;
          matched = true;
        }
      }

      if (!matched && alsoAddUnmatchedToBom) {
        await db.bomItems.put({
          id: `scan-${now}-${Math.random().toString(36).slice(2, 6)}`,
          projectId: activeProjectId,
          sourceTool: "custom",
          room: customRoom.trim() || undefined,
          name: scanned.name,
          category: priceScanSupplier ? `Supplier: ${priceScanSupplier}` : "Scanned Receipt",
          purchaseCount: Math.max(1, scanned.quantity),
          purchaseUnitLabel: scanned.unitLabel || "pcs",
          packSizeLabel: priceScanSupplier ? `Scanned from ${priceScanSupplier}` : "Scanned price list",
          exactLabel: `${Math.max(1, scanned.quantity)} ${scanned.unitLabel || "pcs"}`,
          unitPrice: scanned.unitPrice,
          marketStandard: projectMarket,
          currencyCode,
          priceUpdatedAt: now, priceEntered: true,
          checked: false,
          createdAt: now,
        });
        addedBomCount += 1;
      }
    }

    await db.projects.update(activeProjectId, { updatedAt: now });
    priceScanItems = [];
    priceScanNotes = null;
    priceScanText = "";
    priceScanOpen = false;
    backupStatus = `Saved ${selected.length} prices to Price Book (${updatedBomCount} BOM updated${addedBomCount > 0 ? `, ${addedBomCount} added` : ""})`;
    setTimeout(() => (backupStatus = null), 3600);
    await refreshAll();
  }

  async function handleCompanyLogoUpload(ev: Event) {
    const inputEl = ev.currentTarget as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = "";
    if (!file) return;
    logoError = null;
    try {
      const dataUrl = await compressLogoToPngDataUrl(file, 260);
      quoteSettings.companyLogoDataUrl = dataUrl;
      await persistQuoteSettings();
      backupStatus = "Company logo saved to Client Quote PDF header";
      setTimeout(() => (backupStatus = null), 2400);
    } catch (err) {
      logoError = err instanceof Error ? err.message : "Could not load logo image.";
    }
  }

  async function removeCompanyLogo() {
    quoteSettings.companyLogoDataUrl = undefined;
    await persistQuoteSettings();
  }

  // Quick Custom Line Item inputs
  let customName = $state("");
  let customRoom = $state("");
  let customQty = $state(1);
  let customUnit = $state("pcs");
  let customPrice = $state<number | undefined>();
  let groupByRoom = $state(true);

  const activeProject = $derived(
    projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
  );
  const projectMarket = $derived(activeProject?.marketStandard ?? regionStore.marketStandard);
  const taxMeta = $derived(DEFAULT_QUOTE_TAX[projectMarket]);
  const currencyCode = $derived(REGION_PRESETS[projectMarket].currency);
  const currencySymbol = $derived(REGION_PRESETS[projectMarket].currencySymbol);
  const paperFormat = $derived(REGION_PRESETS[projectMarket].paperFormat);
  const mixedCurrencyItems = $derived(
    items.filter((i) => i.marketStandard && i.marketStandard !== projectMarket),
  );
  const unpricedItemsCount = $derived(
    items.filter((i) => !i.priceEntered && i.purchaseCount > 0).length,
  );
  const totalCost = $derived(
    items.reduce((sum, item) => sum + item.purchaseCount * (item.priceEntered ? item.unitPrice : 0), 0),
  );
  const checkedCount = $derived(items.filter((i) => i.checked).length);

  const bomRoomGroups = $derived.by(() => {
    const map = new Map<string, { room: string; items: StoredBomItem[]; subtotal: number }>();
    for (const item of items) {
      const room = item.room?.trim() || "General";
      let grp = map.get(room);
      if (!grp) {
        grp = { room, items: [], subtotal: 0 };
        map.set(room, grp);
      }
      grp.items.push(item);
      if (item.priceEntered) grp.subtotal += item.purchaseCount * item.unitPrice;
    }
    return Array.from(map.values());
  });

  const quote = $derived(
    computeProjectQuote({
      items: items.map((i) => ({
        id: i.id,
        room: i.room?.trim() || undefined,
        name: i.name,
        quantity: i.purchaseCount,
        unitLabel: i.purchaseUnitLabel,
        baseUnitPrice: i.priceEntered ? i.unitPrice : 0,
      })),
      markupPercent: quoteSettings.markupPercent,
      laborHours: quoteSettings.laborHours,
      laborRate: quoteSettings.laborRate,
      laborFlatFee: quoteSettings.laborFlatFee,
      taxPercent: quoteSettings.taxPercent,
      taxLabor: quoteSettings.taxLabor,
    }),
  );

  const liveVsLatestDiff = $derived.by(() => {
    if (quoteRevisions.length === 0) return null;
    const latest = quoteRevisions[0]!;
    const prevSnap = createQuoteRevisionSnapshot({
      id: latest.id,
      projectId: latest.projectId,
      revNumber: latest.revNumber,
      quoteNumber: latest.quoteNumber,
      marketStandard: latest.marketStandard,
      currencyCode: latest.currencyCode,
      createdAtIso: new Date(latest.createdAt).toISOString(),
      grandTotal: latest.grandTotal,
      lines: latest.lines,
    });
    const liveSnap = createQuoteRevisionSnapshot({
      id: "live",
      projectId: activeProjectId || "live",
      revNumber: latest.revNumber + 1,
      quoteNumber: quoteSettings.quoteNumber,
      marketStandard: projectMarket,
      currencyCode,
      grandTotal: quote.grandTotal,
      lines: quote.lines.map((l) => ({
        id: l.id,
        room: l.room,
        name: l.name,
        quantity: l.quantity,
        unitLabel: l.unitLabel,
        baseUnitPrice: l.baseUnitPrice,
        clientUnitPrice: l.clientUnitPrice,
        clientLineTotal: l.clientLineTotal,
      })),
    });
    return {
      againstRev: latest.revNumber,
      diff: diffQuoteRevisions(prevSnap, liveSnap),
    };
  });

  async function refreshAll() {
    const db = getDb();
    if (!db) return;

    let allProjects = await db.projects.orderBy("updatedAt").reverse().toArray();
    if (allProjects.length === 0) {
      const def = await ensureActiveProject(regionStore.marketStandard);
      allProjects = [def];
    }
    projects = allProjects;

    if (!activeProjectId || !allProjects.some((p) => p.id === activeProjectId)) {
      const storedId = getStoredActiveProjectId();
      const preferred = storedId ? allProjects.find((p) => p.id === storedId) : undefined;
      activeProjectId = preferred?.id ?? allProjects[0]!.id;
    }
    setActiveProjectId(activeProjectId);

    const current = allProjects.find((p) => p.id === activeProjectId);
    if (current && current.id !== lastQuoteProjectId) {
      lastQuoteProjectId = current.id;
      quoteSettings = current.quoteSettings
        ? { ...current.quoteSettings }
        : defaultQuoteSettings(current.marketStandard);
    }

    items = await db.bomItems.where("projectId").equals(activeProjectId).sortBy("createdAt");
    regionStore.setBomCount(items.length);

    try {
      const revs = await db.quoteRevisions
        .where("projectId")
        .equals(activeProjectId)
        .sortBy("revNumber");
      quoteRevisions = revs.reverse().slice(0, 8);
      priceBookEntries = await listPriceBookEntries(projectMarket);
      priceBookCount = priceBookEntries.length;
      projectPhotos = await getProjectPhotos(activeProjectId);
    } catch {
      quoteRevisions = [];
      priceBookEntries = [];
      projectPhotos = [];
    }
  }

  async function persistQuoteSettings() {
    const db = getDb();
    if (!db || !activeProjectId) return;
    await db.projects.update(activeProjectId, {
      quoteSettings: { ...quoteSettings },
      updatedAt: Date.now(),
    });
  }

  async function createProject() {
    const name = newProjectName.trim();
    if (!name) return;
    const db = getDb();
    if (!db) return;

    const proj: StoredProject = {
      id: `proj-${Date.now()}`,
      name,
      marketStandard: regionStore.marketStandard,
      quoteSettings: defaultQuoteSettings(regionStore.marketStandard),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.projects.put(proj);
    setActiveProjectId(proj.id);
    newProjectName = "";
    activeProjectId = proj.id;
    lastQuoteProjectId = "";
    await refreshAll();
  }

  async function addCustomItem() {
    const name = customName.trim();
    if (!name || !activeProjectId) return;
    const db = getDb();
    if (!db) return;

    const now = Date.now();
    const row: StoredBomItem = {
      id: `custom-${now}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: activeProjectId,
      sourceTool: "custom",
      room: customRoom.trim() || undefined,
      name,
      category: "Custom Line Item",
      purchaseCount: Math.max(1, Number(customQty) || 1),
      purchaseUnitLabel: customUnit.trim() || "pcs",
      packSizeLabel: "Custom item",
      exactLabel: `${Math.max(1, Number(customQty) || 1)} ${customUnit.trim() || "pcs"}`,
      unitPrice: Math.max(0, Number(customPrice) || 0),
      priceEntered: customPrice != null && customPrice >= 0,
      checked: false,
      createdAt: now,
    };
    await db.bomItems.put(row);
    await db.projects.update(activeProjectId, { updatedAt: now });
    customName = "";
    customQty = 1;
    customUnit = "pcs";
    customPrice = undefined;
    await refreshAll();
  }

  async function toggleItemChecked(item: StoredBomItem) {
    const db = getDb();
    if (!db) return;
    await db.bomItems.update(item.id, { checked: !item.checked });
    await refreshAll();
  }

  async function updateItemField(item: StoredBomItem, patch: Partial<StoredBomItem>) {
    const db = getDb();
    if (!db) return;
    await db.bomItems.update(item.id, patch);
    if (typeof patch.unitPrice === "number" && patch.priceEntered) {
      await savePriceBookEntry({
        marketStandard: projectMarket,
        name: item.name,
        unitPrice: patch.unitPrice,
        unitLabel: item.purchaseUnitLabel,
      });
      backupStatus = `Saved "${item.name}" (${currencySymbol}${patch.unitPrice.toFixed(2)}) to Price Book`;
      setTimeout(() => (backupStatus = null), 2400);
    }
    await refreshAll();
  }

  async function handleRunSanityCheck() {
    if (items.length === 0 || sanityLoading) return;
    sanityLoading = true;
    sanityError = null;
    sanitySummary = null;
    sanitySuggestions = [];
    addedSuggestionNames = new Set();
    try {
      const res = await runBomSanityCheckWithAi({
        projectName: activeProject?.name ?? "Remodel Project",
        marketStandard: projectMarket,
        items: items.map((i) => ({
          name: i.name,
          quantity: i.purchaseCount,
          unitLabel: i.purchaseUnitLabel,
          sourceTool: i.sourceTool,
        })),
      });
      sanitySummary = res.summary;
      sanitySuggestions = res.missingItems;
    } catch (err) {
      sanityError = err instanceof Error ? err.message : "Pre-order check failed.";
    } finally {
      sanityLoading = false;
    }
  }

  async function addSanitySuggestionToBom(s: AiSanitySuggestion) {
    const db = getDb();
    if (!db || !activeProjectId) return;
    const now = Date.now();
    const row: StoredBomItem = {
      id: `ai-check-${now}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: activeProjectId,
      sourceTool: "custom",
      name: s.suggestedName,
      category: "Jobsite Consumables",
      purchaseCount: Math.max(1, s.quantity),
      purchaseUnitLabel: s.unitLabel || "pcs",
      packSizeLabel: "Added from Pre-Order Check",
      exactLabel: `${Math.max(1, s.quantity)} ${s.unitLabel || "pcs"}`,
      unitPrice: 0,
      marketStandard: projectMarket,
      currencyCode,
      priceUpdatedAt: now,
      checked: false,
      createdAt: now,
    };
    await db.bomItems.put(row);
    await db.projects.update(activeProjectId, { updatedAt: now });
    const nextAdded = new Set(addedSuggestionNames);
    nextAdded.add(s.suggestedName);
    addedSuggestionNames = nextAdded;
    await refreshAll();
  }

  async function handleDraftQuoteScope() {
    if (scopeDrafting) return;
    scopeDrafting = true;
    scopeError = null;
    try {
      const res = await draftQuoteScopeWithAi({
        projectName: activeProject?.name ?? "Remodel Project",
        clientName: quoteSettings.clientName || undefined,
        marketStandard: projectMarket,
        currencySymbol,
        validDays: quoteSettings.validDays,
        laborTotal: quote.laborTotal,
        grandTotal: quote.grandTotal,
        lines: quote.lines.map((l) => ({
          name: l.name,
          quantity: l.quantity,
          unitLabel: l.unitLabel,
          total: l.clientLineTotal,
        })),
      });
      if (res.scope) {
        quoteSettings.notes = res.scope;
        await persistQuoteSettings();
      }
    } catch (err) {
      scopeError = err instanceof Error ? err.message : "Could not draft scope.";
    } finally {
      scopeDrafting = false;
    }
  }

  async function saveQuoteRevisionSnapshot() {
    const db = getDb();
    if (!db || !activeProjectId) return;
    const nextRevNum = (quoteRevisions[0]?.revNumber ?? 0) + 1;
    const rev: StoredQuoteRevision = {
      id: `qrev-${Date.now()}`,
      projectId: activeProjectId,
      revNumber: nextRevNum,
      quoteNumber: quoteSettings.quoteNumber.trim() || `Q-100${nextRevNum}`,
      createdAt: Date.now(),
      marketStandard: projectMarket,
      currencyCode,
      grandTotal: quote.grandTotal,
      itemCount: quote.lines.length,
      settings: { ...quoteSettings },
      lines: quote.lines.map((l) => ({
        room: l.room,
        name: l.name,
        quantity: l.quantity,
        unitLabel: l.unitLabel,
        clientUnitPrice: l.clientUnitPrice,
        clientLineTotal: l.clientLineTotal,
      })),
    };
    await db.quoteRevisions.put(rev);
    backupStatus = `Saved Quote Revision #${nextRevNum} (${currencySymbol}${rev.grandTotal.toFixed(2)})`;
    setTimeout(() => (backupStatus = null), 2600);
    await refreshAll();
  }

  async function restoreQuoteRevision(rev: StoredQuoteRevision) {
    quoteSettings = { ...rev.settings };
    await persistQuoteSettings();
    backupStatus = `Loaded settings from Rev #${rev.revNumber} (${rev.quoteNumber})`;
    setTimeout(() => (backupStatus = null), 2600);
  }

  async function removeItem(id: string) {
    const db = getDb();
    if (!db) return;
    await db.bomItems.delete(id);
    await refreshAll();
  }

  async function clearProjectItems() {
    const db = getDb();
    if (!db || !activeProjectId) return;
    await db.bomItems.where("projectId").equals(activeProjectId).delete();
    await refreshAll();
  }

  function exportCsv() {
    const header = ["Checked", "Room", "Category", "Item", "Qty", "Unit", "Pack Size", "Currency", "Unit Price", "Total"];
    const rows = items.map((i) => [
      i.checked ? "Yes" : "No",
      `"${(i.room?.trim() || "General").replace(/"/g, '""')}"`,
      i.category,
      `"${i.name.replace(/"/g, '""')}"`,
      i.purchaseCount,
      i.purchaseUnitLabel,
      `"${i.packSizeLabel.replace(/"/g, '""')}"`,
      i.currencyCode ?? currencyCode,
      i.priceEntered ? i.unitPrice.toFixed(2) : "",
      i.priceEntered ? (i.purchaseCount * i.unitPrice).toFixed(2) : "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rookberry-project-bom.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function exportPdf() {
    await downloadProjectBomPdf({
      projectName: activeProject?.name ?? "Project BOM",
      items,
      paperFormat,
      currencySymbol,
    });
  }

  async function exportClientQuotePdf() {
    trackFunnelEvent("quote_exported", { tool: "projects", market: projectMarket, format: "pdf" });
    await downloadClientQuotePdf({
      projectName: activeProject?.name ?? "Project Estimate",
      quote,
      settings: quoteSettings,
      taxLabel: taxMeta.label,
      paperFormat,
      currencySymbol,
      mode: "client_quote",
      shareUrl: quoteSettings.publishedQuoteUrl || undefined,
      qrUrl: quoteSettings.publishedQuoteUrl || undefined,
      whiteLabel: Boolean(quoteSettings.whiteLabelPdf),
      locale: regionStore.uiLang,
      photos: projectPhotos.map((p) => ({ caption: p.caption, dataUrl: p.dataUrl })),
    });
  }

  function exportQuickBooksCsv() {
    const today = new Date().toISOString().slice(0, 10);
    const header = ["Date", "Item", "Description", "Quantity", "Rate", "Amount", "Taxable"];
    const rows = quote.lines.map((l) => [
      today,
      `"${(l.room || "Material").replace(/"/g, '""')}"`,
      `"${l.name.replace(/"/g, '""')}"`,
      l.quantity,
      l.clientUnitPrice.toFixed(2),
      l.clientLineTotal.toFixed(2),
      quote.input.taxPercent > 0 ? "Y" : "N",
    ]);
    if (quote.laborTotal > 0) {
      rows.push([
        today,
        "Labor",
        `"Installation & Project Labor"`,
        1,
        quote.laborTotal.toFixed(2),
        quote.laborTotal.toFixed(2),
        quote.input.taxLabor && quote.input.taxPercent > 0 ? "Y" : "N",
      ]);
    }
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rookberry-quote-${(quoteSettings.quoteNumber || "export").replace(/[^a-z0-9-_]/gi, "_")}-accounting.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    backupStatus = "Accounting CSV exported for QuickBooks / Excel";
    setTimeout(() => (backupStatus = null), 2800);
  }

  async function publishLiveQuote() {
    if (unpricedItemsCount > 0 || publishingQuote || (quote.lines.length === 0 && quote.laborTotal === 0)) return;
    publishingQuote = true;
    quotePublishError = null;
    try {
      const res = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteNumber: quoteSettings.quoteNumber,
          projectName: activeProject?.name ?? "Project Estimate",
          companyName: quoteSettings.companyName || "Contractor Estimate",
          clientName: quoteSettings.clientName || "Valued Client",
          currencyCode,
          currencySymbol,
          taxLabel: taxMeta.label,
          taxPercent: quote.input.taxPercent,
          validDays: quoteSettings.validDays,
          notes: quoteSettings.notes,
          depositPercent: quoteSettings.depositPercent ?? 0,
          paymentLinkUrl: quoteSettings.paymentLinkUrl ?? "",
          paymentInstructions: quoteSettings.paymentInstructions ?? "",
          companyLicense: quoteSettings.companyLicense ?? "",
          companyPhone: quoteSettings.companyPhone ?? "",
          companyEmail: quoteSettings.companyEmail ?? "",
          notifyWebhookUrl: quoteSettings.notifyWebhookUrl ?? "",
          locale: regionStore.uiLang === "en" ? REGION_PRESETS[projectMarket].locale : regionStore.uiLang,
          lines: quote.lines.map((l) => ({
            room: l.room,
            name: l.name,
            quantity: l.quantity,
            unitLabel: l.unitLabel,
            clientUnitPrice: l.clientUnitPrice,
            clientLineTotal: l.clientLineTotal,
          })),
          laborTotal: quote.laborTotal,
          preTaxSubtotal: quote.preTaxSubtotal,
          taxAmount: quote.taxAmount,
          grandTotal: quote.grandTotal,
          photos: projectPhotos.map((p) => ({ caption: p.caption, dataUrl: p.dataUrl })),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; id?: string; editToken?: string; url?: string; error?: string };
      if (!res.ok || !data.ok || !data.id || !data.url) {
        quotePublishError = data.error ?? "Could not publish live client link.";
        return;
      }
      quoteSettings.publishedQuoteId = data.id;
      quoteSettings.publishedQuoteUrl = data.url;
      if (data.editToken) quoteSettings.publishedQuoteEditToken = data.editToken;
      publishedApproval = { status: "pending", viewCount: 0, changeOrders: [], clientComments: [] };
      await persistQuoteSettings();
      trackFunnelEvent("quote_published", { tool: "projects", market: projectMarket });
      backupStatus = `Live Client Quote published: ${data.url}`;
      setTimeout(() => (backupStatus = null), 3400);
    } catch {
      quotePublishError = "Network error publishing live quote link.";
    } finally {
      publishingQuote = false;
    }
  }

  async function refreshPublishedQuoteStatus() {
    const id = quoteSettings.publishedQuoteId;
    if (!id) return;
    try {
      const res = await fetch(`/api/quotes/${encodeURIComponent(id)}`);
      const data = (await res.json()) as {
        ok?: boolean;
        quote?: {
          status: "pending" | "approved";
          approval?: { signerName: string; approvedAt: string };
          viewCount?: number;
          firstViewedAt?: string;
          changeOrders?: Array<{ id: string; title: string; amount: number; status: "pending" | "approved" }>;
          clientComments?: Array<{ id: string; author: string; text: string; createdAt: string }>;
        };
      };
      if (res.ok && data.ok && data.quote) {
        publishedApproval = {
          status: data.quote.status,
          signerName: data.quote.approval?.signerName,
          approvedAt: data.quote.approval?.approvedAt,
          viewCount: data.quote.viewCount ?? 0,
          firstViewedAt: data.quote.firstViewedAt,
          changeOrders: data.quote.changeOrders ?? [],
          clientComments: data.quote.clientComments ?? [],
        };
      }
    } catch {
      // Ignore refresh blip
    }
  }

  async function addPublishedChangeOrder() {
    const id = quoteSettings.publishedQuoteId;
    const editToken = quoteSettings.publishedQuoteEditToken;
    const title = coTitleInput.trim();
    if (!id || !editToken || title.length < 2 || coBusy) return;
    coBusy = true;
    quotePublishError = null;
    try {
      const res = await fetch(`/api/quotes/${encodeURIComponent(id)}/change-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ editToken, title, amount: coAmountInput }),
      });
      const data = (await res.json()) as { ok?: boolean; changeOrders?: Array<{ id: string; title: string; amount: number; status: "pending" | "approved" }>; error?: string };
      if (!res.ok || !data.ok) {
        quotePublishError = data.error ?? "Failed to add change order.";
        return;
      }
      coTitleInput = "";
      if (publishedApproval) {
        publishedApproval = { ...publishedApproval, changeOrders: data.changeOrders ?? [] };
      } else {
        await refreshPublishedQuoteStatus();
      }
    } catch {
      quotePublishError = "Network error adding change order.";
    } finally {
      coBusy = false;
    }
  }

  async function testWebhookAlert() {
    const url = quoteSettings.notifyWebhookUrl?.trim();
    if (!url || webhookTestBusy) return;
    webhookTestBusy = true;
    webhookTestMsg = null;
    try {
      const turnstileToken = await getTurnstileToken("webhook_test");
      const res = await fetch("/api/quotes/test-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: url, turnstileToken }),
      });
      const data = (await res.json()) as { ok?: boolean; status?: number | null; error?: string };
      webhookTestMsg = data.ok ? "Test alert delivered!" : (data.error ?? `Webhook returned status ${data.status ?? "error"}`);
    } catch {
      webhookTestMsg = "Could not reach webhook endpoint.";
    } finally {
      webhookTestBusy = false;
    }
  }

  async function saveCloudWorkspace() {
    if (cloudBusy) return;
    cloudBusy = true;
    cloudStatus = null;
    try {
      const json = await exportWorkspaceBackupJson();
      if (!json) {
        cloudStatus = "Browser storage unavailable.";
        return;
      }
      const res = await fetch("/api/workspace/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cloudEmail, passcode: cloudPasscode, backupJson: json }),
      });
      const data = (await res.json()) as { ok?: boolean; updatedAt?: string; isNewAccount?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        cloudStatus = data.error ?? "Cloud save failed.";
        return;
      }
      cloudStatus = data.isNewAccount
        ? `Cloud workspace created & synced (${new Date(data.updatedAt!).toLocaleTimeString()})`
        : `Cloud workspace updated (${new Date(data.updatedAt!).toLocaleTimeString()})`;
    } catch {
      cloudStatus = "Network error saving cloud workspace.";
    } finally {
      cloudBusy = false;
    }
  }

  async function loadCloudWorkspace() {
    if (cloudBusy) return;
    cloudBusy = true;
    cloudStatus = null;
    try {
      const res = await fetch("/api/workspace/load", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cloudEmail, passcode: cloudPasscode }),
      });
      const data = (await res.json()) as { ok?: boolean; backupJson?: string; updatedAt?: string; error?: string };
      if (!res.ok || !data.ok || !data.backupJson) {
        cloudStatus = data.error ?? "Cloud load failed.";
        return;
      }
      const restored = await importWorkspaceBackupJson(data.backupJson);
      if (restored.ok) {
        await refreshAll();
        cloudStatus = `Restored ${restored.projectsRestored} project(s), ${restored.itemsRestored} item(s) from ${new Date(data.updatedAt!).toLocaleDateString()}.`;
      } else {
        cloudStatus = restored.error;
      }
    } catch {
      cloudStatus = "Network error loading cloud workspace.";
    } finally {
      cloudBusy = false;
    }
  }

  async function copyPublishedQuoteUrl() {
    if (!quoteSettings.publishedQuoteUrl) return;
    await navigator.clipboard.writeText(quoteSettings.publishedQuoteUrl);
    publishedLinkCopied = true;
    setTimeout(() => (publishedLinkCopied = false), 2200);
  }

  async function generateSyncCode() {
    if (syncBusy) return;
    syncBusy = true;
    syncMessage = null;
    try {
      const json = await exportWorkspaceBackupJson();
      if (!json) {
        syncMessage = "Browser storage unavailable.";
        return;
      }
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: json,
      });
      const data = (await res.json()) as { ok?: boolean; code?: string; error?: string };
      if (!res.ok || !data.ok || !data.code) {
        syncMessage = data.error ?? "Failed to create sync code.";
        return;
      }
      syncCodeGenerated = data.code;
      syncMessage = `Saved for 7 days — enter code ${data.code} on your other device.`;
    } catch {
      syncMessage = "Network error creating sync code.";
    } finally {
      syncBusy = false;
    }
  }

  async function loadFromSyncCode() {
    const code = syncCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code || syncBusy) return;
    syncBusy = true;
    syncMessage = null;
    try {
      const res = await fetch(`/api/sync/${encodeURIComponent(code)}`);
      const data = (await res.json()) as { ok?: boolean; backupJson?: string; error?: string };
      if (!res.ok || !data.ok || !data.backupJson) {
        syncMessage = data.error ?? "Sync code not found or expired.";
        return;
      }
      const restored = await importWorkspaceBackupJson(data.backupJson);
      if (restored.ok) {
        await refreshAll();
        syncCodeInput = "";
        syncMessage = `Synced ${restored.projectsRestored} project(s), ${restored.itemsRestored} item(s).`;
      } else {
        syncMessage = restored.error;
      }
    } catch {
      syncMessage = "Network error loading sync code.";
    } finally {
      syncBusy = false;
    }
  }

  async function exportShopOrderPdf() {
    trackFunnelEvent("quote_exported", { tool: "projects", market: projectMarket, format: "shop_pdf" });
    await downloadClientQuotePdf({
      projectName: activeProject?.name ?? "Shop Order",
      quote,
      settings: quoteSettings,
      taxLabel: taxMeta.label,
      paperFormat,
      currencySymbol,
      mode: "shop_order",
      locale: regionStore.uiLang,
    });
  }

  async function handleExportPriceBookCsv() {
    const csv = await exportPriceBookCsv(projectMarket);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rookberry-pricebook-${projectMarket}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    backupStatus = `Exported ${priceBookCount} ${projectMarket.toUpperCase()} Price Book entry/entries`;
    setTimeout(() => (backupStatus = null), 2600);
  }

  async function handleImportPriceBookCsv(event: Event) {
    const el = event.currentTarget as HTMLInputElement;
    const file = el.files?.[0];
    el.value = "";
    if (!file) return;
    const text = await file.text();
    const res = await importPriceBookCsv(projectMarket, text);
    await refreshAll();
    backupStatus = `Imported ${res.imported} ${projectMarket.toUpperCase()} price(s) into Price Book`;
    setTimeout(() => (backupStatus = null), 3000);
  }

  async function removePriceBookRow(id: string) {
    await deletePriceBookEntry(id);
    await refreshAll();
  }

  async function handleExportBackup() {
    const json = await exportWorkspaceBackupJson();
    if (!json) {
      backupStatus = "Browser storage unavailable";
      setTimeout(() => (backupStatus = null), 3000);
      return;
    }
    const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rookberry-backup-${new Date().toISOString().slice(0, 10)}.rookberry.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    backupStatus = "Backup saved (.rookberry.json)";
    setTimeout(() => (backupStatus = null), 2600);
  }

  async function handleImportBackup(event: Event) {
    const inputEl = event.currentTarget as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = "";
    if (!file) return;
    const text = await file.text();
    const res = await importWorkspaceBackupJson(text);
    if (res.ok) {
      await refreshAll();
      backupStatus = `Restored ${res.projectsRestored} project(s), ${res.itemsRestored} item(s)`;
    } else {
      backupStatus = res.error;
    }
    setTimeout(() => (backupStatus = null), 3600);
  }

  onMount(async () => {
    if (!regionStore.initialized) {
      regionStore.initFromEnvironment();
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "quote") {
      activeTab = "quote";
      activeProjectId = params.get("project") ?? "";
    }
    await refreshAll();
  });
</script>

<div class="space-y-6">
  <!-- Project Switcher & Mode Tabs -->
  <div class="surface-card space-y-4 p-4 sm:p-5">
    <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div class="flex flex-wrap items-center gap-3">
        <label class="text-xs font-medium text-[var(--text-secondary)]">
          Active Project
          <select
            bind:value={activeProjectId}
            onchange={refreshAll}
            class="field-input ml-2 px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)]"
          >
            {#each projects as p (p.id)}
              {@const code = REGION_PRESETS[p.marketStandard].currency}
              <option value={p.id}>{p.name.includes(`(${code})`) ? p.name : `${p.name} (${code})`}</option>
            {/each}
          </select>
        </label>
        <span class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-brass)]">
          {projectMarket.toUpperCase()} · {currencyCode} ({currencySymbol})
        </span>

        <div class="flex items-center gap-2">
          <input
            type="text"
            bind:value={newProjectName}
            placeholder="New project name..."
            class="field-input px-2.5 py-1.5 text-sm"
          />
          <button
            type="button"
            onclick={createProject}
            class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
          >
            <FolderPlus class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
            Create
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onclick={handleExportBackup}
          class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          title="Download portable .rookberry.json backup"
        >
          <Download class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Backup
        </button>
        <button
          type="button"
          onclick={() => backupFileInput?.click()}
          class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          title="Restore projects from .rookberry.json"
        >
          <Upload class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Restore
        </button>
        <button
          type="button"
          onclick={() => (syncOpen = !syncOpen)}
          class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-brass)]/50 bg-[var(--accent-brass-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent-brass)] hover:opacity-90"
          title="Transfer all projects & price book to another device with a 6-character code"
        >
          <Smartphone class="h-3.5 w-3.5" />
          Sync Device
        </button>
        <input
          bind:this={backupFileInput}
          type="file"
          accept=".json,.rookberry.json,application/json"
          onchange={handleImportBackup}
          class="hidden"
          aria-label="Import Rookberry backup JSON"
        />
        <button
          type="button"
          onclick={exportCsv}
          disabled={items.length === 0}
          class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
        >
          <FileSpreadsheet class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
          Export CSV
        </button>
        {#if activeTab === "quote"}
          <button
            type="button"
            onclick={exportQuickBooksCsv}
            disabled={unpricedItemsCount > 0 || (quote.lines.length === 0 && quote.laborTotal === 0)}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
          >
            <FileSpreadsheet class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            QuickBooks CSV
          </button>
          <button
            type="button"
            onclick={exportShopOrderPdf}
            disabled={unpricedItemsCount > 0 || items.length === 0}
            class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
          >
            <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
            Shop Order PDF
          </button>
          <button
            type="button"
            onclick={exportClientQuotePdf}
            disabled={unpricedItemsCount > 0 || (items.length === 0 && quote.laborTotal === 0)}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-40"
          >
            <FileDown class="h-3.5 w-3.5" />
            Export Client Quote PDF
          </button>
        {:else}
          <button
            type="button"
            onclick={exportPdf}
            disabled={items.length === 0}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)] disabled:opacity-40"
          >
            <FileDown class="h-3.5 w-3.5" />
            Export Cost PDF ({regionStore.config.paperFormat === "letter" ? "Letter" : "A4"})
          </button>
        {/if}
      </div>
    </div>

    {#if syncOpen}
      <div class="space-y-2.5 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/60 p-3.5 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="font-semibold text-[var(--text-primary)]">Cross-Device Workspace Sync (No Login Required)</span>
            <p class="text-[11px] text-[var(--text-secondary)]">
              Push your local projects, Price Book, and quote revisions to an encrypted 7-day Edge code, then pull on mobile or desktop.
            </p>
          </div>
          <button
            type="button"
            onclick={generateSyncCode}
            disabled={syncBusy}
            class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] disabled:opacity-50"
          >
            {#if syncBusy}
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
            {:else}
              <Upload class="h-3.5 w-3.5" />
            {/if}
            Get 6-Char Sync Code
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {#if syncCodeGenerated}
            <span class="font-mono-num rounded-lg border border-[var(--accent-brass)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-bold tracking-widest text-[var(--accent-brass)]">
              {syncCodeGenerated}
            </span>
          {/if}
          <input
            type="text"
            bind:value={syncCodeInput}
            placeholder="Enter 6-char code to load..."
            maxlength={12}
            aria-label="Sync code to restore workspace"
            class="field-input font-mono-num w-52 px-2.5 py-1.5 text-xs uppercase"
          />
          <button
            type="button"
            onclick={loadFromSyncCode}
            disabled={syncBusy || !syncCodeInput.trim()}
            class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)] disabled:opacity-45"
          >
            Load Code
          </button>
        </div>

        {#if syncMessage}
          <p class="font-mono-num text-[11px] font-medium text-[var(--text-primary)]">{syncMessage}</p>
        {/if}

        <div class="border-t border-[var(--border-structural)] pt-2.5">
          <div class="text-xs font-semibold text-[var(--text-primary)]">Persistent Cloud Workspace (Email + Passcode · 365-day Sync)</div>
          <p class="mb-2 text-[11px] text-[var(--text-secondary)]">Save and restore all projects, logos, and price books across devices using an email and 6+ char passcode.</p>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="email"
              bind:value={cloudEmail}
              placeholder="contractor@company.com"
              aria-label="Cloud workspace email"
              class="field-input w-52 px-2.5 py-1.5 text-xs"
            />
            <input
              type="password"
              bind:value={cloudPasscode}
              placeholder="Passcode (6+ chars)"
              aria-label="Cloud workspace passcode"
              class="field-input w-40 px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onclick={saveCloudWorkspace}
              disabled={cloudBusy || !cloudEmail.trim() || cloudPasscode.length < 6}
              class="rounded-full bg-[var(--accent-blueprint)] px-3 py-1.5 font-semibold text-[var(--accent-blueprint-fg)] disabled:opacity-45"
            >
              Save Cloud
            </button>
            <button
              type="button"
              onclick={loadCloudWorkspace}
              disabled={cloudBusy || !cloudEmail.trim() || cloudPasscode.length < 6}
              class="rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-1.5 font-semibold text-[var(--text-primary)] disabled:opacity-45"
            >
              Load Cloud
            </button>
          </div>
          {#if cloudStatus}
            <p class="font-mono-num mt-1.5 text-[11px] font-medium text-[var(--text-primary)]">{cloudStatus}</p>
          {/if}
        </div>
      </div>
    {/if}

    {#if unpricedItemsCount > 0}
      <p role="alert" class="rounded-lg border border-[var(--accent-brass)] bg-[var(--accent-brass-soft)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
        Draft · {unpricedItemsCount} prices missing or unconfirmed. Enter prices in the shopping list. Use 0 for free items.
        {#if activeTab === "quote"}
          <button class="underline font-bold" onclick={() => activeTab = "bom"}>Edit prices</button>
        {/if}
      </p>
    {/if}

    {#if mixedCurrencyItems.length > 0}
      <p role="alert" class="rounded-lg border border-[var(--status-waste)] bg-[var(--status-waste-soft)] px-3 py-2 text-xs font-medium text-[var(--status-waste)]">
        Draft warning: {mixedCurrencyItems.length} item(s) originated from a different market/currency than {currencyCode}. Verify or edit their unit prices before issuing a client quote.
      </p>
    {/if}

    {#if backupStatus}
      <p role="status" class="font-mono-num rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]">
        {backupStatus}
      </p>
    {/if}

    <!-- Mode Switcher + Add Custom Line Item -->
    <div class="flex flex-col justify-between gap-3 border-t border-[var(--border-structural)] pt-3.5 lg:flex-row lg:items-center">
      <div class="inline-flex rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-1 text-xs font-semibold">
        <button
          type="button"
          onclick={() => (activeTab = "bom")}
          class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors {activeTab === 'bom'
            ? 'bg-[var(--bg-surface)] text-[var(--accent-blueprint)] shadow-xs'
            : 'text-[var(--text-secondary)]'}"
        >
          <ShoppingCart class="h-3.5 w-3.5" />
          Store Shopping List (Cost)
        </button>
        <button
          type="button"
          onclick={() => (activeTab = "quote")}
          class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors {activeTab === 'quote'
            ? 'bg-[var(--bg-surface)] text-[var(--accent-blueprint)] shadow-xs'
            : 'text-[var(--text-secondary)]'}"
        >
          <Briefcase class="h-3.5 w-3.5" />
          Client Quote &amp; Proposal
        </button>
      </div>

      <form
        onsubmit={(e) => {
          e.preventDefault();
          void addCustomItem();
        }}
        class="flex flex-wrap items-center gap-2 text-xs"
      >
        <input
          type="text"
          bind:value={customRoom}
          placeholder="Room (e.g. Kitchen)"
          aria-label="Room or zone label"
          class="field-input w-full px-2.5 py-1.5 sm:w-36"
        />
        <input
          type="text"
          bind:value={customName}
          placeholder="Add custom item (e.g. Delivery Fee)"
          aria-label="Custom line item name"
          class="field-input w-full px-2.5 py-1.5 sm:w-48 sm:flex-1"
        />
        <input
          type="number"
          min={1}
          bind:value={customQty}
          aria-label="Custom item quantity"
          class="field-input font-mono-num w-14 px-2 py-1.5 text-center"
        />
        <input
          type="text"
          bind:value={customUnit}
          placeholder="unit"
          aria-label="Custom item unit"
          class="field-input w-14 px-2 py-1.5 text-center"
        />
        <div class="flex items-center gap-1.5 pl-1">
          <span class="font-semibold text-[var(--text-secondary)]">{currencySymbol}</span>
          <input
            type="number"
            min={0}
            step="1"
            bind:value={customPrice}
            aria-label="Custom item unit price"
            class="field-input font-mono-num w-20 px-2 py-1.5 text-right"
          />
        </div>
        <button
          type="submit"
          class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-blueprint)]"
        >
          <Plus class="h-3.5 w-3.5 text-[var(--accent-blueprint)]" />
          Add Item
        </button>
      </form>
    </div>
  </div>

  {#if activeTab === "bom"}
    <AssembliesBar
      projectId={activeProjectId}
      market={projectMarket}
      currentItems={items}
      onItemsInserted={refreshAll}
    />

    <!-- BOM Cost Table -->
    <div class="surface-card overflow-hidden">
      {#if items.length === 0}
        <div class="p-10 text-center">
          <h3 class="text-base font-semibold text-[var(--text-primary)]">Your project BOM is empty</h3>
          <p class="mt-1 text-sm text-[var(--text-secondary)]">
            Add custom items above, or run a calculation in any studio and click "Add to Project BOM".
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-3">
            <a
              href="/tools/cut-list-optimizer"
              class="rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)]"
            >
              Open 1D Cut List
            </a>
            <a
              href="/tools/sheet-cut-optimizer"
              class="rounded-lg border border-[var(--border-structural)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              Open 2D Sheet Cut
            </a>
          </div>
        </div>
      {:else}
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] bg-[var(--bg-subtle)]/60 px-4 py-3 text-xs">
          <div class="flex flex-wrap items-center gap-3">
            <span class="font-medium text-[var(--text-secondary)]">
              {checkedCount} of {items.length} items purchased
            </span>
            {#if bomRoomGroups.length > 1 || (bomRoomGroups.length === 1 && bomRoomGroups[0]?.room !== "General")}
              <button
                type="button"
                onclick={() => (groupByRoom = !groupByRoom)}
                class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
              >
                {groupByRoom ? `Grouped by Room (${bomRoomGroups.length})` : "Flat List"}
              </button>
            {/if}
            <button
              type="button"
              onclick={() => (priceBookOpen = !priceBookOpen)}
              class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
            >
              Price Book ({priceBookCount})
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input
              bind:this={priceBookCsvInput}
              type="file"
              accept=".csv,text/csv"
              onchange={handleImportPriceBookCsv}
              class="hidden"
              aria-label="Import Price Book CSV"
            />
            <button
              type="button"
              onclick={() => (priceScanOpen = !priceScanOpen)}
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-brass)]"
            >
              <Receipt class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
              Scan Receipt / Prices
            </button>
            <button
              type="button"
              onclick={handleRunSanityCheck}
              disabled={sanityLoading}
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-brass)]/50 bg-[var(--accent-brass-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-brass)] transition hover:opacity-90 disabled:opacity-50"
            >
              {#if sanityLoading}
                <Loader2 class="h-3.5 w-3.5 animate-spin" />
                Checking BOM…
              {:else}
                <ShieldCheck class="h-3.5 w-3.5" />
                Check Missing Items
              {/if}
            </button>
            <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              {unpricedItemsCount ? "Priced subtotal" : "Supplier cost"} · {currencySymbol}{totalCost.toFixed(2)}
            </span>
            <button
              type="button"
              onclick={clearProjectItems}
              class="text-xs text-[var(--status-waste)] hover:underline"
            >
              Clear list
            </button>
          </div>
        </div>

        {#if priceBookOpen}
          <div class="space-y-3 border-b border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 px-4 py-3 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span class="font-semibold text-[var(--text-primary)]">
                  Saved {projectMarket.toUpperCase()} Price Book ({currencyCode})
                </span>
                <p class="text-[11px] text-[var(--text-secondary)]">
                  New takeoffs match product name, unit and currency. CSV columns are Name, UnitPrice, UnitLabel and optional Currency.
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onclick={() => priceBookCsvInput?.click()}
                  class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
                >
                  <Upload class="h-3 w-3" />
                  Import Price Book CSV
                </button>
                <button
                  type="button"
                  disabled={priceBookEntries.length === 0}
                  onclick={handleExportPriceBookCsv}
                  class="inline-flex items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)] disabled:opacity-40"
                >
                  <Download class="h-3 w-3" />
                  Export Price Book CSV
                </button>
              </div>
            </div>
            {#if priceBookEntries.length === 0}
              <p class="text-[11px] text-[var(--text-secondary)]">
                No saved prices yet for {projectMarket.toUpperCase()}. Edit any BOM item price or import a CSV to save rates locally.
              </p>
            {:else}
              <div class="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {#each priceBookEntries as entry (entry.id)}
                  <div class="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                    <div class="min-w-0">
                      <div class="truncate font-medium text-[var(--text-primary)]">{entry.name}</div>
                      <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
                        {currencySymbol}{entry.unitPrice.toFixed(2)} / {entry.unitLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      onclick={() => removePriceBookRow(entry.id)}
                      aria-label={`Remove ${entry.name} from price book`}
                      class="rounded p-1 text-[var(--text-secondary)] hover:text-red-500"
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                    </button>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/if}

        {#if priceScanOpen}
          <div class="space-y-3 border-b border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 px-4 py-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs font-semibold text-[var(--text-primary)]">
                  Scan Store Receipt or Supplier Price List → Local Price Book
                </div>
                <p class="text-[11px] text-[var(--text-secondary)]">
                  Upload a photo of a hardware receipt or paste supplier pricing to save unit prices locally and update matching BOM items.
                </p>
              </div>
              <button
                type="button"
                onclick={() => (priceScanOpen = false)}
                class="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Close
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs hover:bg-[var(--accent-blueprint-hover)]">
                {#if priceScanLoading}
                  <Loader2 class="h-3.5 w-3.5 animate-spin" />
                  Reading Receipt…
                {:else}
                  <ImagePlus class="h-3.5 w-3.5" />
                  Upload Receipt Photo
                {/if}
                <input
                  type="file"
                  accept="image/*"
                  disabled={priceScanLoading}
                  onchange={handlePriceScanPhoto}
                  class="hidden"
                />
              </label>

              <input
                type="text"
                bind:value={priceScanText}
                placeholder="Or paste price list text (e.g. Drywall 4x8 $15.40, Joint compound $18.90)"
                class="field-input min-w-[220px] flex-1 px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={priceScanLoading || !priceScanText.trim()}
                onclick={handlePriceScanText}
                class="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)] disabled:opacity-45"
              >
                Extract Text
              </button>
            </div>

            {#if priceScanError}
              <div class="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {priceScanError}
              </div>
            {/if}

            {#if priceScanNotes && priceScanItems.length === 0}
              <p class="text-xs text-[var(--text-secondary)]">{priceScanNotes}</p>
            {/if}

            {#if priceScanItems.length > 0}
              <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span class="font-semibold text-[var(--text-primary)]">
                    {priceScanSupplier ? `${priceScanSupplier} — ` : ""}Check and select supplier prices ({priceScanItems.length})
                  </span>
                  <span class="text-[11px] text-[var(--text-secondary)]">{priceScanNotes}</span>
                </div>
                <div class="divide-y divide-[var(--border-structural)] text-xs">
                  {#each priceScanItems as row, idx (idx)}
                    <div class="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <label class="flex min-w-0 flex-1 items-center gap-2">
                        <input type="checkbox" bind:checked={row.selected} class="h-3.5 w-3.5 accent-[var(--accent-blueprint)]" />
                        <input
                          type="text"
                          bind:value={row.name}
                          aria-label="Extracted item name"
                          class="field-input min-w-0 flex-1 px-2 py-1 text-xs"
                        />
                      </label>
                      <div class="flex items-center gap-1.5">
                        <span class="text-[var(--text-secondary)]">{currencySymbol}</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          bind:value={row.unitPrice}
                          aria-label="Extracted unit price"
                          class="field-input font-mono-num w-20 px-2 py-1 text-right text-xs"
                        />
                        <span class="text-[11px] text-[var(--text-secondary)]">/ {row.unitLabel}</span>
                      </div>
                    </div>
                  {/each}
                </div>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onclick={() => applyScannedPrices(false)}
                    class="rounded-full bg-[var(--accent-blueprint)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] hover:bg-[var(--accent-blueprint-hover)]"
                  >
                    Save to Price Book &amp; Update Matching BOM
                  </button>
                  <button
                    type="button"
                    onclick={() => applyScannedPrices(true)}
                    class="rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
                  >
                    Save &amp; Add All Items to BOM
                  </button>
                </div>
              </div>
            {/if}
          </div>
        {/if}

        {#if sanityError}
          <div class="border-b border-[var(--border-structural)] bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
            {sanityError}
          </div>
        {/if}

        {#if sanitySuggestions.length > 0 || sanitySummary}
          <div class="space-y-2.5 border-b border-[var(--border-structural)] bg-[var(--accent-brass-soft)]/50 px-4 py-3.5">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-xs font-semibold text-[var(--text-primary)]">
                  Pre-Order Jobsite Check
                </div>
                {#if sanitySummary}
                  <p class="text-xs text-[var(--text-secondary)]">{sanitySummary}</p>
                {/if}
              </div>
              <button
                type="button"
                onclick={() => {
                  sanitySummary = null;
                  sanitySuggestions = [];
                }}
                class="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Dismiss
              </button>
            </div>
            {#if sanitySuggestions.length > 0}
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {#each sanitySuggestions as s (s.suggestedName)}
                  {@const alreadyAdded = addedSuggestionNames.has(s.suggestedName)}
                  <div class="flex items-start justify-between gap-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-2.5">
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-[var(--text-primary)]">{s.suggestedName}</div>
                      <div class="text-[11px] text-[var(--text-secondary)]">{s.reason}</div>
                      <div class="font-mono-num mt-1 text-[11px] text-[var(--text-secondary)]">
                        {s.quantity} {s.unitLabel} · Add your price
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onclick={() => addSanitySuggestionToBom(s)}
                      class="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold {alreadyAdded
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90'}"
                    >
                      {#if alreadyAdded}
                        <CheckCircle2 class="h-3 w-3" />
                        Added
                      {:else}
                        <Plus class="h-3 w-3" />
                        Add
                      {/if}
                    </button>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/if}

        <div class="divide-y divide-[var(--border-structural)]">
          {#each (groupByRoom && (bomRoomGroups.length > 1 || (bomRoomGroups.length === 1 && bomRoomGroups[0]?.room !== "General"))
            ? bomRoomGroups
            : [{ room: "", items, subtotal: totalCost }]) as group (group.room || "all")}
            {#if group.room}
              <div class="flex items-center justify-between gap-2 bg-[var(--bg-subtle)]/75 px-4 py-2 text-xs">
                <span class="font-mono-num font-bold uppercase tracking-wider text-[var(--accent-brass)]">
                  {group.room} · {group.items.length} {group.items.length === 1 ? "item" : "items"}
                </span>
                <span class="font-mono-num font-semibold text-[var(--text-primary)]">
                  Room subtotal · {currencySymbol}{group.subtotal.toFixed(2)}
                </span>
              </div>
            {/if}
            {#each group.items as item (item.id)}
              <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <label class="flex min-w-0 flex-1 items-start gap-3">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onchange={() => toggleItemChecked(item)}
                    class="mt-1 h-4 w-4 accent-[var(--accent-blueprint)]"
                  />
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-[var(--text-primary)] {item.checked ? 'line-through opacity-55' : ''}">
                      {item.name}
                    </div>
                    <div class="text-xs text-[var(--text-secondary)]">
                      {item.packSizeLabel} · Exact: <span class="font-mono-num">{item.exactLabel}</span>
                    </div>
                  </div>
                </label>

                <div class="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={item.room ?? ""}
                    placeholder="Room"
                    onchange={(e) =>
                      updateItemField(item, {
                        room: (e.currentTarget as HTMLInputElement).value.trim() || undefined,
                      })}
                    aria-label="Room tag"
                    class="field-input w-32 px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={item.purchaseCount}
                    onchange={(e) =>
                      updateItemField(item, {
                        purchaseCount: Math.max(1, Number((e.currentTarget as HTMLInputElement).value) || 1),
                      })}
                    aria-label="Purchase quantity"
                    class="field-input font-mono-num w-16 px-2 py-1 text-center text-xs"
                  />
                  <span class="w-14 text-xs text-[var(--text-secondary)]">{item.purchaseUnitLabel}</span>
                  <div class="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                    <span>{currencySymbol}</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01" inputmode="decimal" placeholder="Price"
                      value={item.priceEntered || item.unitPrice > 0 ? item.unitPrice : ""}
                      onchange={(e) => {
                        const price = readPrice(e.currentTarget);
                        void updateItemField(item, { unitPrice: price ?? 0, priceEntered: price !== undefined });
                      }}
                      aria-label="Unit price"
                      class="field-input font-mono-num w-20 px-2 py-1 text-right text-xs"
                    />
                  </div>
                  <span class="font-mono-num w-20 text-right text-xs font-semibold text-[var(--text-primary)]">
                    {#if item.priceEntered}
                      {currencySymbol}{(item.purchaseCount * item.unitPrice).toFixed(2)}
                    {:else if item.unitPrice > 0}
                      <button class="underline" onclick={() => updateItemField(item, { priceEntered: true })}>Confirm</button>
                    {:else}—{/if}
                  </span>
                  <button
                    type="button"
                    onclick={() => removeItem(item.id)}
                    aria-label="Remove item"
                    class="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--status-waste)]"
                  >
                    <Trash2 class="h-4 w-4" />
                  </button>
                </div>
              </div>
            {/each}
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <!-- CONTRACTOR QUOTE MODE -->
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <!-- Quote Settings -->
      <section class="surface-card space-y-4 p-4 sm:p-5 lg:col-span-5" aria-label="Contractor quote settings">
        <h2 class="border-b border-[var(--border-structural)] pb-2.5 text-base font-semibold text-[var(--text-primary)]">
          Proposal Header, Markup &amp; {taxMeta.label}
        </h2>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
            Your Business / Name
            <input
              type="text"
              bind:value={quoteSettings.companyName}
              oninput={persistQuoteSettings}
              placeholder="Apex Carpentry LLC"
              class="field-input px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
            Client Name
            <input
              type="text"
              bind:value={quoteSettings.clientName}
              oninput={persistQuoteSettings}
              placeholder="John & Sarah Miller"
              class="field-input px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>

        <!-- Contractor Company Logo for PDF Header -->
        <div class="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 px-3 py-2">
          <div class="flex items-center gap-2.5 min-w-0">
            {#if quoteSettings.companyLogoDataUrl}
              <img
                src={quoteSettings.companyLogoDataUrl}
                alt="Company logo preview"
                class="h-9 w-9 rounded-md border border-[var(--border-structural)] bg-white object-contain p-0.5"
              />
            {:else}
              <div class="flex h-9 w-9 items-center justify-center rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                <ImagePlus class="h-4 w-4" />
              </div>
            {/if}
            <div class="min-w-0">
              <div class="text-xs font-semibold text-[var(--text-primary)]">Company Logo (PDF Header)</div>
              <div class="text-[11px] text-[var(--text-secondary)]">
                {quoteSettings.companyLogoDataUrl ? "Embedded in Client Proposal PDF" : "Optional PNG/JPG stamped on proposal"}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]">
              {quoteSettings.companyLogoDataUrl ? "Change" : "Upload Logo"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onchange={handleCompanyLogoUpload}
                class="sr-only"
              />
            </label>
            {#if quoteSettings.companyLogoDataUrl}
              <button
                type="button"
                onclick={removeCompanyLogo}
                class="rounded-full px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--status-waste)]"
              >
                Remove
              </button>
            {/if}
          </div>
        </div>
        {#if logoError}
          <p class="text-[11px] text-red-700 dark:text-red-300">{logoError}</p>
        {/if}

        <div class="grid grid-cols-3 gap-2.5">
          <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
            Quote #
            <input
              type="text"
              bind:value={quoteSettings.quoteNumber}
              oninput={persistQuoteSettings}
              class="field-input font-mono-num px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
            Valid (Days)
            <input
              type="number"
              min={1}
              max={365}
              bind:value={quoteSettings.validDays}
              oninput={persistQuoteSettings}
              class="field-input font-mono-num px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
            Material Markup %
            <input
              type="number"
              min={0}
              max={200}
              step="1"
              bind:value={quoteSettings.markupPercent}
              oninput={persistQuoteSettings}
              class="field-input font-mono-num px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>

        <div class="space-y-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              Labor Estimate
            </span>
            <button
              type="button"
              disabled={items.length === 0}
              onclick={applyAutoLaborEstimate}
              class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-blueprint)] hover:border-[var(--accent-blueprint)] disabled:opacity-45"
            >
              <Wand2 class="h-3 w-3" />
              Auto-Estimate Labor
            </button>
          </div>
          <div class="grid grid-cols-3 gap-2.5">
            <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Labor Hours
              <input
                type="number"
                min={0}
                step="0.5"
                bind:value={quoteSettings.laborHours}
                oninput={persistQuoteSettings}
                class="field-input font-mono-num px-2 py-1.5 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Rate ({currencySymbol}/hr)
              <input
                type="number"
                min={0}
                step="5"
                bind:value={quoteSettings.laborRate}
                oninput={persistQuoteSettings}
                class="field-input font-mono-num px-2 py-1.5 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
              Flat Labor ({currencySymbol})
              <input
                type="number"
                min={0}
                step="25"
                bind:value={quoteSettings.laborFlatFee}
                oninput={persistQuoteSettings}
                class="field-input font-mono-num px-2 py-1.5 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>
          {#if laborBenchmark && laborBenchmark.breakdown.length > 0}
            <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span class="font-mono-num text-[11px] font-semibold text-[var(--text-primary)]">
                {laborBenchmark.recommendedHours}h ({laborBenchmark.crewDays} crew-day)
              </span>
              {#each laborBenchmark.breakdown as item (item.trade)}
                <span
                  title={item.note}
                  class="font-mono-num rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                >
                  {item.trade}: {item.hours}h
                </span>
              {/each}
            </div>
          {/if}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <label class="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span>{taxMeta.label} (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              step="0.25"
              bind:value={quoteSettings.taxPercent}
              oninput={persistQuoteSettings}
              class="field-input font-mono-num w-20 px-2 py-1 text-right text-sm text-[var(--text-primary)]"
            />
          </label>
          <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
            <input
              type="checkbox"
              bind:checked={quoteSettings.taxLabor}
              onchange={persistQuoteSettings}
              class="accent-[var(--accent-blueprint)]"
            />
            Apply {taxMeta.label} to labor
          </label>
        </div>

        <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={Boolean(quoteSettings.whiteLabelPdf)}
            onchange={(e) => {
              quoteSettings.whiteLabelPdf = (e.currentTarget as HTMLInputElement).checked;
              void persistQuoteSettings();
            }}
            class="accent-[var(--accent-blueprint)]"
          />
          White-Label PDF (hide Rookberry footer &amp; mark)
        </label>

        <!-- Hosted Live Client Link & E-Signature Portal -->
        <div class="space-y-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)]/55 p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-xs font-semibold text-[var(--text-primary)]">Hosted Client Quote &amp; E-Signature Link</div>
              <div class="text-[11px] text-[var(--text-secondary)]">
                Creates an approval page (/q/...) with QR code in PDF and finger/mouse client sign-off.
              </div>
            </div>
            <button
              type="button"
              onclick={publishLiveQuote}
              disabled={unpricedItemsCount > 0 || publishingQuote || (quote.lines.length === 0 && quote.laborTotal === 0)}
              class="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] disabled:opacity-45"
            >
              {#if publishingQuote}
                <Loader2 class="h-3.5 w-3.5 animate-spin" />
                Publishing…
              {:else}
                <Link2 class="h-3.5 w-3.5" />
                {quoteSettings.publishedQuoteUrl ? "Publish Updated Link" : "Publish Live Client Link"}
              {/if}
            </button>
          </div>

          {#if quoteSettings.publishedQuoteUrl}
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <a
                href={quoteSettings.publishedQuoteUrl}
                target="_blank"
                rel="noopener"
                class="font-mono-num inline-flex items-center gap-1 font-semibold text-[var(--accent-brass)] underline"
              >
                {quoteSettings.publishedQuoteUrl}
                <ExternalLink class="h-3 w-3" />
              </a>
              <button
                type="button"
                onclick={copyPublishedQuoteUrl}
                class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium"
              >
                {#if publishedLinkCopied}
                  <Check class="h-3 w-3 text-emerald-600" />
                  Copied
                {:else}
                  <Copy class="h-3 w-3" />
                  Copy
                {/if}
              </button>
              <button
                type="button"
                onclick={refreshPublishedQuoteStatus}
                class="inline-flex items-center gap-1 rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium"
              >
                <RefreshCw class="h-3 w-3" />
                {publishedApproval?.status === "approved"
                  ? `Approved (${publishedApproval.signerName})`
                  : (publishedApproval?.viewCount ?? 0) > 0
                    ? `Viewed ${publishedApproval?.viewCount}×`
                    : "Pending"}
              </button>
            </div>
            {#if quoteSettings.publishedQuoteEditToken}
              <div class="mt-2 space-y-2 border-t border-[var(--border-structural)] pt-2">
                <div class="flex flex-wrap items-center gap-1.5 text-xs">
                  <input
                    type="text"
                    bind:value={coTitleInput}
                    placeholder="Add-on / Change Order title"
                    class="field-input flex-1 px-2 py-1 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    type="number"
                    step="25"
                    bind:value={coAmountInput}
                    class="field-input font-mono-num w-24 px-2 py-1 text-right text-xs text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    disabled={coBusy || coTitleInput.trim().length < 2}
                    onclick={addPublishedChangeOrder}
                    class="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)] disabled:opacity-45"
                  >
                    + Change Order
                  </button>
                </div>
                {#if publishedApproval?.changeOrders && publishedApproval.changeOrders.length > 0}
                  <div class="space-y-1 text-[11px]">
                    {#each publishedApproval.changeOrders as co (co.id)}
                      <div class="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>CO: {co.title}</span>
                        <span class="font-mono-num font-semibold {co.status === 'approved' ? 'text-emerald-700 dark:text-emerald-300' : ''}">
                          {currencySymbol}{co.amount.toFixed(2)} ({co.status})
                        </span>
                      </div>
                    {/each}
                  </div>
                {/if}
                {#if publishedApproval?.clientComments && publishedApproval.clientComments.length > 0}
                  <div class="space-y-1 border-t border-[var(--border-structural)] pt-1.5 text-[11px]">
                    <div class="font-semibold text-[var(--text-primary)]">Client Notes:</div>
                    {#each publishedApproval.clientComments as cm (cm.id)}
                      <div class="rounded bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)]">
                        <strong class="text-[var(--text-primary)]">{cm.author}:</strong> {cm.text}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
            {/if}
          {/if}
          {#if quotePublishError}
            <p class="text-[11px] text-red-700 dark:text-red-300">{quotePublishError}</p>
          {/if}

          <details class="border-t border-[var(--border-structural)] pt-2 text-xs">
            <summary class="cursor-pointer font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              Deposit Schedule, Contractor Info &amp; Instant Webhook Alerts
            </summary>
            <div class="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
                Deposit Due (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="5"
                  bind:value={quoteSettings.depositPercent}
                  oninput={persistQuoteSettings}
                  class="field-input font-mono-num px-2 py-1 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
                HTTPS Payment Link (Stripe / PayPal)
                <input
                  type="url"
                  bind:value={quoteSettings.paymentLinkUrl}
                  oninput={persistQuoteSettings}
                  placeholder="https://buy.stripe.com/..."
                  class="field-input px-2 py-1 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
                License # (shown on /q/ header)
                <input
                  type="text"
                  bind:value={quoteSettings.companyLicense}
                  oninput={persistQuoteSettings}
                  placeholder="ROC #319422 / Insured"
                  class="field-input px-2 py-1 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
                Phone / Email (optional)
                <input
                  type="text"
                  bind:value={quoteSettings.companyPhone}
                  oninput={persistQuoteSettings}
                  placeholder="(555) 234-8910"
                  class="field-input px-2 py-1 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)] sm:col-span-2">
                Payment Instructions (Bank / Check / Zelle)
                <input
                  type="text"
                  bind:value={quoteSettings.paymentInstructions}
                  oninput={persistQuoteSettings}
                  placeholder="30% deposit due on approval; balance due upon final walk-through."
                  class="field-input px-2 py-1 text-xs text-[var(--text-primary)]"
                />
              </label>
              <div class="flex flex-col gap-1 sm:col-span-2">
                <label class="flex flex-col gap-0.5 text-[11px] text-[var(--text-secondary)]">
                  Instant Webhook Alert URL (Slack, Discord, Zapier, Make)
                  <div class="flex gap-1.5">
                    <input
                      type="url"
                      bind:value={quoteSettings.notifyWebhookUrl}
                      oninput={persistQuoteSettings}
                      placeholder="https://hooks.slack.com/services/..."
                      class="field-input flex-1 px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      disabled={webhookTestBusy || !quoteSettings.notifyWebhookUrl?.trim()}
                      onclick={testWebhookAlert}
                      class="rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] disabled:opacity-45"
                    >
                      {webhookTestBusy ? "Sending..." : "Test Alert"}
                    </button>
                  </div>
                </label>
                {#if webhookTestMsg}
                  <span class="font-mono-num text-[11px] text-[var(--text-secondary)]">{webhookTestMsg}</span>
                {/if}
              </div>
            </div>
          </details>
        </div>

        <JobsitePhotoMarkup
          projectId={activeProjectId}
          photos={projectPhotos}
          onChange={async () => {
            projectPhotos = await getProjectPhotos(activeProjectId);
          }}
        />

        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <label for="quote-scope-notes" class="text-xs font-medium text-[var(--text-secondary)]">
              Proposal Scope, Exclusions &amp; Payment Terms
            </label>
            <button
              type="button"
              onclick={handleDraftQuoteScope}
              disabled={scopeDrafting}
              class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)] disabled:opacity-50"
            >
              {#if scopeDrafting}
                <Loader2 class="h-3 w-3 animate-spin" />
                Drafting…
              {:else}
                <Wand2 class="h-3 w-3 text-[var(--accent-brass)]" />
                Draft Scope &amp; Terms
              {/if}
            </button>
          </div>
          <textarea
            id="quote-scope-notes"
            rows={4}
            bind:value={quoteSettings.notes}
            oninput={persistQuoteSettings}
            class="field-input w-full p-2.5 text-xs text-[var(--text-primary)]"
          ></textarea>
          {#if scopeError}
            <p class="text-[11px] text-red-700 dark:text-red-300">{scopeError}</p>
          {/if}
        </div>
      </section>

      <!-- Client-Facing Preview & Profit Margin -->
      <section class="space-y-4 lg:col-span-7" aria-label="Client quote preview">
        <div class="surface-card p-4 sm:p-5">
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--accent-brass-soft)] p-3">
              <div class="text-xs font-medium text-[var(--text-secondary)]">{unpricedItemsCount ? "Draft subtotal" : "Client Grand Total"}</div>
              <div class="font-mono-num mt-1 text-xl font-bold text-[var(--accent-brass)]">
                {currencySymbol}{quote.grandTotal.toFixed(2)}
              </div>
              <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
                incl. {currencySymbol}{quote.taxAmount.toFixed(2)} {taxMeta.label}
              </div>
            </div>

            <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3">
              <div class="text-xs font-medium text-[var(--text-secondary)]">Materials (Marked Up)</div>
              <div class="font-mono-num mt-1 text-xl font-bold text-[var(--text-primary)]">
                {currencySymbol}{quote.clientMaterialTotal.toFixed(2)}
              </div>
              <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
                Cost: {currencySymbol}{quote.rawMaterialCost.toFixed(2)}
              </div>
            </div>

            <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3">
              <div class="text-xs font-medium text-[var(--text-secondary)]">Labor Total</div>
              <div class="font-mono-num mt-1 text-xl font-bold text-[var(--text-primary)]">
                {currencySymbol}{quote.laborTotal.toFixed(2)}
              </div>
              <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
                {quoteSettings.laborHours} hrs + flat
              </div>
            </div>

            <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--status-reusable-soft)] p-3">
              <div class="text-xs font-medium text-[var(--text-secondary)]">
                {quote.marginBasis === "unverified_labor"
                  ? "Markup + Billed Labor"
                  : quote.marginBasis === "materials_only"
                    ? "Material Markup Profit"
                    : "Gross Profit"}
              </div>
              <div class="font-mono-num mt-1 text-xl font-bold text-[var(--status-reusable)]">
                {currencySymbol}{quote.grossProfit.toFixed(2)}
              </div>
              <div class="font-mono-num text-[11px] text-[var(--text-secondary)]">
                {quote.knownGrossMarginPercent !== null
                  ? `${quote.knownGrossMarginPercent}% pre-tax margin`
                  : "Labor cost not entered"}
              </div>
            </div>
          </div>

          <!-- Client-Facing Preview Table -->
          <div class="mt-4 overflow-hidden rounded-lg border border-[var(--border-structural)]">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] bg-[var(--bg-subtle)]/70 px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]">
              <span>Client Proposal Preview (Supplier Markup Hidden)</span>
              <div class="flex items-center gap-2">
                <span class="font-mono-num text-[var(--text-secondary)]">#{quoteSettings.quoteNumber}</span>
                <button
                  type="button"
                  onclick={saveQuoteRevisionSnapshot}
                  disabled={unpricedItemsCount > 0 || (items.length === 0 && quote.laborTotal === 0)}
                  class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)] disabled:opacity-40"
                >
                  <Save class="h-3 w-3 text-[var(--accent-brass)]" />
                  Save Rev #{(quoteRevisions[0]?.revNumber ?? 0) + 1}
                </button>
              </div>
            </div>
            {#if quoteRevisions.length > 0}
              <div class="space-y-1.5 border-b border-[var(--border-structural)] bg-[var(--bg-subtle)]/35 px-3.5 py-2 text-[11px]">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]">
                    <History class="h-3 w-3" />
                    Saved Revisions:
                  </span>
                  {#each quoteRevisions as rev (rev.id)}
                    <button
                      type="button"
                      onclick={() => restoreQuoteRevision(rev)}
                      class="font-mono-num rounded-md border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
                      title={`Saved ${new Date(rev.createdAt).toLocaleDateString()} — ${rev.itemCount} lines`}
                    >
                      Rev #{rev.revNumber} · {currencySymbol}{rev.grandTotal.toFixed(0)}
                    </button>
                  {/each}
                </div>
                {#if liveVsLatestDiff && (liveVsLatestDiff.diff.added.length > 0 || liveVsLatestDiff.diff.removed.length > 0 || liveVsLatestDiff.diff.changed.length > 0 || liveVsLatestDiff.diff.grandTotalDeltaMinor !== 0)}
                  <div class="font-mono-num text-[var(--text-secondary)]">
                    Live vs Rev #{liveVsLatestDiff.againstRev}:
                    +{liveVsLatestDiff.diff.added.length} added · -{liveVsLatestDiff.diff.removed.length} removed · ~{liveVsLatestDiff.diff.changed.length} changed ·
                    <strong class="text-[var(--text-primary)]">
                      {liveVsLatestDiff.diff.grandTotalDeltaMinor >= 0 ? "+" : ""}{formatMinorMoney(liveVsLatestDiff.diff.grandTotalDeltaMinor, currencySymbol)}
                    </strong>
                  </div>
                {/if}
              </div>
            {/if}
            <div class="divide-y divide-[var(--border-structural)] text-xs">
              {#if quote.hasMultipleRooms}
                {#each quote.roomGroups as grp (grp.room)}
                  <div class="flex items-center justify-between gap-2 bg-[var(--bg-subtle)]/75 px-3.5 py-1.5">
                    <span class="font-mono-num text-[11px] font-bold uppercase tracking-wider text-[var(--accent-brass)]">
                      {grp.room}
                    </span>
                    <span class="font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
                      Subtotal: {currencySymbol}{grp.clientSubtotal.toFixed(2)}
                    </span>
                  </div>
                  {#each grp.lines as line (line.id)}
                    <div class="flex items-center justify-between gap-3 px-3.5 py-2">
                      <div class="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">
                        {line.name}
                      </div>
                      <div class="font-mono-num text-[var(--text-secondary)]">
                        {line.quantity} {line.unitLabel} × {currencySymbol}{line.clientUnitPrice.toFixed(2)}
                      </div>
                      <div class="font-mono-num w-20 text-right font-semibold text-[var(--text-primary)]">
                        {currencySymbol}{line.clientLineTotal.toFixed(2)}
                      </div>
                    </div>
                  {/each}
                {/each}
              {:else}
                {#each quote.lines as line (line.id)}
                  <div class="flex items-center justify-between gap-3 px-3.5 py-2">
                    <div class="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">
                      {line.name}
                    </div>
                    <div class="font-mono-num text-[var(--text-secondary)]">
                      {line.quantity} {line.unitLabel} × {currencySymbol}{line.clientUnitPrice.toFixed(2)}
                    </div>
                    <div class="font-mono-num w-20 text-right font-semibold text-[var(--text-primary)]">
                      {currencySymbol}{line.clientLineTotal.toFixed(2)}
                    </div>
                  </div>
                {/each}
              {/if}
              {#if quote.laborTotal > 0}
                <div class="flex items-center justify-between gap-3 bg-[var(--bg-subtle)]/35 px-3.5 py-2">
                  <div class="font-semibold text-[var(--text-primary)]">Installation &amp; Project Labor</div>
                  <div class="font-mono-num font-semibold text-[var(--text-primary)]">
                    {currencySymbol}{quote.laborTotal.toFixed(2)}
                  </div>
                </div>
              {/if}
              {#if quote.lines.length === 0 && quote.laborTotal === 0}
                <div class="px-3.5 py-6 text-center text-[var(--text-secondary)]">
                  Add BOM items or enter labor hours/flat fee to preview your client quote.
                </div>
              {/if}
            </div>
          </div>
        </div>
      </section>
    </div>
  {/if}
</div>
