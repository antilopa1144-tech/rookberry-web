<script lang="ts">
  import { onMount } from "svelte";
  import {
    Briefcase,
    Download,
    FileDown,
    FileSpreadsheet,
    FolderPlus,
    Plus,
    ShoppingCart,
    Trash2,
    Upload,
  } from "@lucide/svelte";
  import {
    computeProjectQuote,
    DEFAULT_QUOTE_TAX,
    REGION_PRESETS,
    type MarketStandard,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import {
    ensureActiveProject,
    exportWorkspaceBackupJson,
    getDb,
    getStoredActiveProjectId,
    importWorkspaceBackupJson,
    setActiveProjectId,
    type StoredBomItem,
    type StoredProject,
    type StoredQuoteSettings,
  } from "../../lib/db";
  import { downloadClientQuotePdf, downloadProjectBomPdf } from "../../lib/pdf-export";

  function defaultQuoteSettings(market: MarketStandard): StoredQuoteSettings {
    const tax = DEFAULT_QUOTE_TAX[market];
    return {
      companyName: "",
      clientName: "",
      quoteNumber: "Q-1001",
      validDays: 30,
      markupPercent: 15,
      laborHours: 0,
      laborRate: market === "us" ? 85 : 55,
      laborFlatFee: 0,
      taxPercent: tax.ratePercent,
      taxLabor: tax.taxLabor,
      notes: "Material estimate based on current supplier pricing. Valid for 30 days.",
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

  // Quick Custom Line Item inputs
  let customName = $state("");
  let customQty = $state(1);
  let customUnit = $state("pcs");
  let customPrice = $state(0);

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
  const totalCost = $derived(
    items.reduce((sum, item) => sum + item.purchaseCount * item.unitPrice, 0),
  );
  const checkedCount = $derived(items.filter((i) => i.checked).length);

  const quote = $derived(
    computeProjectQuote({
      items: items.map((i) => ({
        id: i.id,
        name: i.name,
        quantity: i.purchaseCount,
        unitLabel: i.purchaseUnitLabel,
        baseUnitPrice: i.unitPrice,
      })),
      markupPercent: quoteSettings.markupPercent,
      laborHours: quoteSettings.laborHours,
      laborRate: quoteSettings.laborRate,
      laborFlatFee: quoteSettings.laborFlatFee,
      taxPercent: quoteSettings.taxPercent,
      taxLabor: quoteSettings.taxLabor,
    }),
  );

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
      name,
      category: "Custom Line Item",
      purchaseCount: Math.max(1, Number(customQty) || 1),
      purchaseUnitLabel: customUnit.trim() || "pcs",
      packSizeLabel: "Custom item",
      exactLabel: `${Math.max(1, Number(customQty) || 1)} ${customUnit.trim() || "pcs"}`,
      unitPrice: Math.max(0, Number(customPrice) || 0),
      checked: false,
      createdAt: now,
    };
    await db.bomItems.put(row);
    await db.projects.update(activeProjectId, { updatedAt: now });
    customName = "";
    customQty = 1;
    customUnit = "pcs";
    customPrice = 0;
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
    await refreshAll();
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
    const header = ["Checked", "Category", "Item", "Qty", "Unit", "Pack Size", "Currency", "Unit Price", "Total"];
    const rows = items.map((i) => [
      i.checked ? "Yes" : "No",
      i.category,
      `"${i.name.replace(/"/g, '""')}"`,
      i.purchaseCount,
      i.purchaseUnitLabel,
      `"${i.packSizeLabel.replace(/"/g, '""')}"`,
      i.currencyCode ?? currencyCode,
      i.unitPrice.toFixed(2),
      (i.purchaseCount * i.unitPrice).toFixed(2),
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
    await downloadClientQuotePdf({
      projectName: activeProject?.name ?? "Project Estimate",
      quote,
      settings: quoteSettings,
      taxLabel: taxMeta.label,
      paperFormat,
      currencySymbol,
    });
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
              <option value={p.id}>{p.name} ({REGION_PRESETS[p.marketStandard].currency})</option>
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
            onclick={exportClientQuotePdf}
            disabled={items.length === 0 && quote.laborTotal === 0}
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
          bind:value={customName}
          placeholder="Add custom item (e.g. Delivery Fee)"
          aria-label="Custom line item name"
          class="field-input w-48 px-2.5 py-1.5"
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
        <div class="flex items-center gap-1">
          <span class="text-[var(--text-secondary)]">{currencySymbol}</span>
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
          <span class="font-medium text-[var(--text-secondary)]">
            {checkedCount} of {items.length} items purchased
          </span>
          <div class="flex items-center gap-4">
            <span class="font-mono-num text-sm font-bold text-[var(--text-primary)]">
              Supplier Cost: {currencySymbol}{totalCost.toFixed(2)}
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

        <div class="divide-y divide-[var(--border-structural)]">
          {#each items as item (item.id)}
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

              <div class="flex items-center gap-2">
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
                    step="0.5"
                    value={item.unitPrice}
                    onchange={(e) =>
                      updateItemField(item, {
                        unitPrice: Math.max(0, Number((e.currentTarget as HTMLInputElement).value) || 0),
                      })}
                    aria-label="Unit price"
                    class="field-input font-mono-num w-16 px-2 py-1 text-right text-xs"
                  />
                </div>
                <span class="font-mono-num w-20 text-right text-xs font-semibold text-[var(--text-primary)]">
                  {currencySymbol}{(item.purchaseCount * item.unitPrice).toFixed(2)}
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

        <div class="grid grid-cols-3 gap-2.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/50 p-3">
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

        <label class="flex flex-col gap-1 text-xs font-medium text-[var(--text-secondary)]">
          Proposal Scope / Payment Notes
          <textarea
            rows={2}
            bind:value={quoteSettings.notes}
            oninput={persistQuoteSettings}
            class="field-input p-2.5 text-xs text-[var(--text-primary)]"
          ></textarea>
        </label>
      </section>

      <!-- Client-Facing Preview & Profit Margin -->
      <section class="space-y-4 lg:col-span-7" aria-label="Client quote preview">
        <div class="surface-card p-4 sm:p-5">
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-lg border border-[var(--border-structural)] bg-[var(--accent-brass-soft)] p-3">
              <div class="text-xs font-medium text-[var(--text-secondary)]">Client Grand Total</div>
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
            <div class="flex items-center justify-between border-b border-[var(--border-structural)] bg-[var(--bg-subtle)]/70 px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]">
              <span>Client Proposal Preview (Supplier Markup Hidden)</span>
              <span class="font-mono-num text-[var(--text-secondary)]">#{quoteSettings.quoteNumber}</span>
            </div>
            <div class="divide-y divide-[var(--border-structural)] text-xs">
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
