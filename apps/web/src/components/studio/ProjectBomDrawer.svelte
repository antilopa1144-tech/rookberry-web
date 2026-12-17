<script lang="ts">
  import { onMount } from "svelte";
  import { ArrowRight, Check, FileDown, FolderKanban, Trash2, X } from "@lucide/svelte";
  import { REGION_PRESETS } from "@kerfkit/core";
  import {
    ensureActiveProject,
    getDb,
    type StoredBomItem,
    type StoredProject,
  } from "../../lib/db";
  import { regionStore } from "../../lib/region.svelte";
  import { downloadProjectBomPdf } from "../../lib/pdf-export";
  import { focusTrap } from "../../lib/focus-trap";

  let { open = $bindable(false) }: { open: boolean } = $props();

  let project = $state<StoredProject | null>(null);
  let items = $state<StoredBomItem[]>([]);
  let previewMode = $state<"shop" | "client">("shop");
  let loading = $state(false);

  const projectMarket = $derived(project?.marketStandard ?? regionStore.marketStandard);
  const currencySymbol = $derived(REGION_PRESETS[projectMarket].currencySymbol);
  const paperFormat = $derived(REGION_PRESETS[projectMarket].paperFormat);
  const markupMult = $derived(previewMode === "client" ? 1.15 : 1);
  const subtotal = $derived(
    items.reduce((sum, item) => sum + item.purchaseCount * (item.priceEntered ? item.unitPrice : 0) * markupMult, 0),
  );

  async function loadActiveBom() {
    const db = getDb();
    if (!db) return;
    loading = true;
    try {
      const p = await ensureActiveProject(regionStore.marketStandard);
      project = p;
      const rows = await db.bomItems.where("projectId").equals(p.id).toArray();
      items = rows.sort((a, b) => a.createdAt - b.createdAt);
      regionStore.setBomCount(items.length);
    } finally {
      loading = false;
    }
  }

  async function toggleChecked(item: StoredBomItem) {
    const db = getDb();
    if (!db) return;
    const next = !item.checked;
    await db.bomItems.update(item.id, { checked: next });
    items = items.map((i) => (i.id === item.id ? { ...i, checked: next } : i));
  }

  async function removeItem(id: string) {
    const db = getDb();
    if (!db) return;
    await db.bomItems.delete(id);
    items = items.filter((i) => i.id !== id);
    regionStore.setBomCount(items.length);
  }

  async function handleExportPdf() {
    await downloadProjectBomPdf({
      projectName: project?.name ?? "Project BOM",
      items,
      paperFormat,
      currencySymbol,
    });
  }

  $effect(() => {
    if (open) {
      void loadActiveBom();
    }
  });

  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) open = false;
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      },
    };
  }
</script>

{#if open}
  <div
    use:portal
    use:focusTrap
    class="fixed inset-0 z-[100] flex justify-end"
    role="dialog"
    aria-modal="true"
    aria-label="Project Bill of Materials drawer"
  >
    <button
      type="button"
      aria-label="Close BOM drawer"
      onclick={() => (open = false)}
      class="fixed inset-0 bg-black/45 backdrop-blur-xs"
    ></button>

    <aside class="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-structural)] bg-[var(--bg-surface)] shadow-2xl">
      <!-- Header -->
      <div class="flex items-center justify-between gap-3 border-b border-[var(--border-structural)] px-5 py-4">
        <div class="min-w-0">
          <div class="font-mono-num flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
            <FolderKanban class="h-3 w-3" />
            <span>Active Project BOM · {projectMarket.toUpperCase()}</span>
          </div>
          <h2 class="mt-0.5 truncate text-base font-bold text-[var(--text-primary)]">
            {project?.name ?? "Main Remodel Project"}
          </h2>
        </div>

        <button
          type="button"
          onclick={() => (open = false)}
          aria-label="Close BOM drawer"
          class="rounded-full border border-[var(--border-structural)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Subtotal + Cost Mode Switch -->
      <div class="flex items-center justify-between gap-3 border-b border-[var(--border-structural)] bg-[var(--bg-subtle)]/60 px-5 py-3.5">
        <div>
          <div class="text-[11px] font-medium text-[var(--text-secondary)]">
            {items.length} line {items.length === 1 ? "item" : "items"} · {previewMode === "client" ? "+15% Client Bid" : "Store Cost"}
          </div>
          <div class="font-mono-num text-2xl font-bold text-[var(--accent-brass)]">
            {items.some(i => !i.priceEntered) ? "Draft · add prices" : currencySymbol + subtotal.toFixed(2)}
          </div>
        </div>

        <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onclick={() => (previewMode = "shop")}
            class="rounded-full px-2.5 py-1 transition-colors {previewMode === 'shop'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)]'
              : 'text-[var(--text-secondary)]'}"
          >
            Shop
          </button>
          <button
            type="button"
            onclick={() => (previewMode = "client")}
            class="rounded-full px-2.5 py-1 transition-colors {previewMode === 'client'
              ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)]'
              : 'text-[var(--text-secondary)]'}"
          >
            Client +15%
          </button>
        </div>
      </div>

      <!-- Items List -->
      <div class="flex-1 divide-y divide-[var(--border-structural)] overflow-y-auto px-5">
        {#if loading}
          <p class="py-10 text-center text-xs text-[var(--text-secondary)]">Loading project items...</p>
        {:else if items.length === 0}
          <div class="py-12 text-center space-y-2">
            <p class="text-sm font-semibold text-[var(--text-primary)]">Your project BOM is empty</p>
            <p class="text-xs text-[var(--text-secondary)]">
              Click <strong>Add All to Project</strong> inside any studio to collect materials across trades here.
            </p>
          </div>
        {:else}
          {#each items as item (item.id)}
            <div class="flex items-start gap-3 py-3 text-xs">
              <button
                type="button"
                onclick={() => toggleChecked(item)}
                aria-label="Toggle purchased"
                class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors {item.checked
                  ? 'border-[var(--status-reusable)] bg-[var(--status-reusable)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'}"
              >
                {#if item.checked}<Check class="h-3 w-3" />{/if}
              </button>

              <div class="min-w-0 flex-1 {item.checked ? 'opacity-50 line-through' : ''}">
                <div class="font-semibold text-[var(--text-primary)]">{item.name}</div>
                <div class="font-mono-num mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {item.purchaseCount} {item.purchaseUnitLabel} · {item.exactLabel}
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-2">
                <span class="font-mono-num font-bold text-[var(--text-primary)]">
                  {item.priceEntered ? currencySymbol + (item.purchaseCount * item.unitPrice * markupMult).toFixed(2) : "—"}
                </span>
                <button
                  type="button"
                  onclick={() => removeItem(item.id)}
                  aria-label="Remove item"
                  class="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--status-waste)]"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          {/each}
        {/if}
      </div>

      <!-- Footer Actions -->
      <div class="space-y-2 border-t border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 p-4">
        <a
          href="/projects"
          onclick={() => (open = false)}
          class="flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
        >
          <span>Open Full Client Quote Workspace</span>
          <ArrowRight class="h-3.5 w-3.5" />
        </a>

        <button
          type="button"
          onclick={handleExportPdf}
          disabled={items.length === 0}
          class="flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-40"
        >
          <FileDown class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
          Export {regionStore.config.paperFormat === "letter" ? "US Letter" : "A4"} PDF
        </button>
      </div>
    </aside>
  </div>
{/if}
