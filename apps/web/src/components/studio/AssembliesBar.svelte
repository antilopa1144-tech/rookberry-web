<script lang="ts">
  import { onMount } from "svelte";
  import { Layers, Plus, BookmarkPlus, Trash2 } from "@lucide/svelte";
  import { getStarterAssemblies, type MarketStandard, type StarterAssembly } from "@kerfkit/core";
  import {
    deleteCustomAssembly,
    getCustomAssemblies,
    insertAssemblyIntoProject,
    saveCustomAssembly,
    type StoredAssembly,
    type StoredAssemblyItem,
    type StoredBomItem,
  } from "../../lib/db";

  let {
    projectId,
    market,
    currentItems,
    onItemsInserted,
  }: {
    projectId: string;
    market: MarketStandard;
    currentItems: StoredBomItem[];
    onItemsInserted: () => Promise<void> | void;
  } = $props();

  const starterKits = $derived(getStarterAssemblies(market));
  let customKits = $state<StoredAssembly[]>([]);
  let showSaveForm = $state(false);
  let customName = $state("");
  let statusMsg = $state<string | null>(null);
  let busy = $state(false);

  async function loadCustom() {
    customKits = await getCustomAssemblies();
  }

  onMount(() => {
    void loadCustom();
  });

  async function insertKit(name: string, items: StoredAssemblyItem[]) {
    if (!projectId || busy || items.length === 0) return;
    busy = true;
    try {
      const added = await insertAssemblyIntoProject(projectId, market, items);
      if (added > 0) {
        statusMsg = `Added ${added} items from "${name}"`;
        setTimeout(() => (statusMsg = null), 2600);
        await onItemsInserted();
      }
    } finally {
      busy = false;
    }
  }

  async function saveCurrentAsKit() {
    const trimmed = customName.trim();
    if (!trimmed || currentItems.length === 0 || busy) return;
    busy = true;
    try {
      const items: StoredAssemblyItem[] = currentItems.map((i) => ({
        sourceTool: i.sourceTool,
        room: i.room || "Assembly",
        name: i.name,
        category: i.category,
        quantity: i.purchaseCount,
        unitLabel: i.purchaseUnitLabel,
        packSummary: i.packSizeLabel,
        unitPrice: i.unitPrice,
      }));
      await saveCustomAssembly({
        name: trimmed,
        description: `${items.length} saved items (${market.toUpperCase()})`,
        marketStandard: market,
        items,
      });
      customName = "";
      showSaveForm = false;
      await loadCustom();
      statusMsg = `Saved assembly "${trimmed}"`;
      setTimeout(() => (statusMsg = null), 2600);
    } finally {
      busy = false;
    }
  }

  function handleStarterClick(kit: StarterAssembly) {
    void insertKit(kit.name, kit.items);
  }
</script>

<section class="surface-card space-y-2.5 p-3.5" aria-label="Trade starter assemblies and custom kits">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex items-center gap-2">
      <Layers class="h-4 w-4 text-[var(--accent-blueprint)]" />
      <span class="text-xs font-bold uppercase tracking-wide text-[var(--text-primary)]">
        Quick Trade Assemblies ({market.toUpperCase()})
      </span>
      {#if statusMsg}
        <span class="rounded-full bg-[var(--status-safe-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-safe)]">
          {statusMsg}
        </span>
      {/if}
    </div>
    {#if currentItems.length > 0}
      <button
        type="button"
        onclick={() => (showSaveForm = !showSaveForm)}
        class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brass)]"
      >
        <BookmarkPlus class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
        Save Current BOM as Kit
      </button>
    {/if}
  </div>

  {#if showSaveForm}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void saveCurrentAsKit();
      }}
      class="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-2"
    >
      <input
        type="text"
        bind:value={customName}
        maxlength={80}
        placeholder="Kit name (e.g. Standard Guest Bath Remodel)"
        class="field-input min-w-[210px] flex-1 px-2.5 py-1 text-xs text-[var(--text-primary)]"
      />
      <button
        type="submit"
        disabled={busy || !customName.trim()}
        class="rounded-full bg-[var(--accent-blueprint)] px-3 py-1 text-xs font-semibold text-[var(--accent-blueprint-fg)] disabled:opacity-45"
      >
        Save Kit ({currentItems.length} items)
      </button>
    </form>
  {/if}

  <div class="flex flex-wrap gap-2">
    {#each starterKits as kit (kit.id)}
      <button
        type="button"
        disabled={busy || !projectId}
        onclick={() => handleStarterClick(kit)}
        title={kit.description}
        class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-subtle)]/70 px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-blueprint)] hover:bg-[var(--bg-surface)] disabled:opacity-45"
      >
        <Plus class="h-3.5 w-3.5 shrink-0 text-[var(--accent-blueprint)]" />
        <span>{kit.name}</span>
        <span class="font-mono-num text-[10px] text-[var(--text-secondary)]">({kit.items.length})</span>
      </button>
    {/each}

    {#each customKits as kit (kit.id)}
      <div class="inline-flex items-center overflow-hidden rounded-lg border border-[var(--accent-brass)]/40 bg-[var(--accent-brass-soft)]/50">
        <button
          type="button"
          disabled={busy || !projectId}
          onclick={() => void insertKit(kit.name, kit.items)}
          title={kit.description}
          class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:opacity-85 disabled:opacity-45"
        >
          <Plus class="h-3.5 w-3.5 shrink-0 text-[var(--accent-brass)]" />
          <span>{kit.name}</span>
          <span class="font-mono-num text-[10px] text-[var(--text-secondary)]">({kit.items.length})</span>
        </button>
        <button
          type="button"
          aria-label={`Delete custom assembly ${kit.name}`}
          onclick={async () => {
            await deleteCustomAssembly(kit.id);
            await loadCustom();
          }}
          class="border-l border-[var(--accent-brass)]/30 px-2 py-1.5 text-[var(--text-secondary)] hover:text-red-600"
        >
          <Trash2 class="h-3 w-3" />
        </button>
      </div>
    {/each}
  </div>
</section>
