<script lang="ts">
  import { onMount } from "svelte";
  import { FolderKanban, Moon, PanelLeft, Ruler, Search, Sun, X } from "@lucide/svelte";
  import { TOOL_CATALOG } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import { getToolIcon } from "../../lib/tool-icons";
  import { focusTrap } from "../../lib/focus-trap";

  let open = $state(false);
  let query = $state("");
  let searchInput = $state<HTMLInputElement | null>(null);
  let activeIndex = $state(0);
  let previousFocus = $state<HTMLElement | null>(null);
  let isMac = $state(false);

  interface QuickAction {
    id: string;
    label: string;
    hint: string;
    keywords: string[];
    run: () => void;
  }

  const quickActions = $derived<QuickAction[]>([
    {
      id: "action-theme",
      label: regionStore.theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
      hint: "Theme",
      keywords: ["theme", "dark", "light", "mode", "color"],
      run: () => regionStore.toggleTheme(),
    },
    {
      id: "action-imperial",
      label: 'Switch Units → US Fractional (ft / 1/16")',
      hint: "Units",
      keywords: ["imperial", "inches", "feet", "us", "units"],
      run: () => regionStore.setUnitSystem("imperial_frac"),
    },
    {
      id: "action-metric",
      label: "Switch Units → Metric (mm / m)",
      hint: "Units",
      keywords: ["metric", "mm", "meters", "eu", "uk", "units"],
      run: () => regionStore.setUnitSystem("metric"),
    },
    {
      id: "action-bom",
      label: "Open Project BOM Drawer",
      hint: "Drawer",
      keywords: ["bom", "cart", "materials", "project", "quote"],
      run: () => window.dispatchEvent(new CustomEvent("rookberry:open-bom-drawer")),
    },
    {
      id: "action-rail",
      label: "Toggle studio navigation",
      hint: "[",
      keywords: ["sidebar", "rail", "navigation", "collapse"],
      run: () => window.dispatchEvent(new CustomEvent("rookberry:toggle-drawer")),
    },
  ]);

  const filteredTools = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOOL_CATALOG;
    return TOOL_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.shortDesc.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q)),
    );
  });

  const filteredActions = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quickActions;
    return quickActions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.keywords.some((kw) => kw.includes(q)),
    );
  });

  const totalItems = $derived(filteredTools.length + filteredActions.length);

  function openModal() {
    previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    open = true;
    query = "";
    activeIndex = 0;
    setTimeout(() => searchInput?.focus(), 20);
  }

  function closeModal() {
    if (!open) return;
    open = false;
    setTimeout(() => previousFocus?.focus(), 0);
  }

  function activateIndex(idx: number) {
    if (idx < filteredTools.length) {
      const tool = filteredTools[idx];
      if (tool) {
        open = false;
        window.location.href = tool.href;
      }
      return;
    }
    const action = filteredActions[idx - filteredTools.length];
    if (action) {
      action.run();
      closeModal();
    }
  }

  function handleModalKeyDown(e: KeyboardEvent) {
    if (totalItems === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % totalItems;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + totalItems) % totalItems;
    } else if (e.key === "Enter") {
      e.preventDefault();
      activateIndex(activeIndex);
    }
  }

  onMount(() => {
    isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) closeModal();
        else openModal();
      } else if (e.key === "Escape" && open) {
        closeModal();
      }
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

<button
  type="button"
  onclick={openModal}
  aria-label="Search calculators and commands"
  title={`Search studios (${isMac ? "⌘K" : "Ctrl+K"})`}
  class="inline-flex h-8 items-center gap-2 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)]/80 px-3 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
>
  <Search class="h-3.5 w-3.5 shrink-0" />
</button>

{#if open}
  <div
    use:portal
    use:focusTrap
    tabindex="-1"
    onclick={(e) => {
      if (e.target === e.currentTarget) closeModal();
    }}
    onkeydown={(e) => {
      if (e.key === "Escape") closeModal();
    }}
    class="fixed inset-0 z-[100] flex items-start justify-center bg-black/55 p-4 pt-16 backdrop-blur-xs sm:pt-24"
    role="dialog"
    aria-modal="true"
    aria-label="Command palette and calculator search"
  >
    <div class="surface-card w-full max-w-xl overflow-hidden shadow-2xl">
      <div class="flex items-center gap-2 border-b border-[var(--border-structural)] px-4 py-3">
        <Search class="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        <input
          bind:this={searchInput}
          type="text"
          bind:value={query}
          oninput={() => (activeIndex = 0)}
          onkeydown={handleModalKeyDown}
          placeholder="Search studios or commands (drywall, 2x4, dark mode, metric, BOM)..."
          class="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
        />
        <button
          type="button"
          onclick={closeModal}
          aria-label="Close command palette"
          class="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="max-h-96 divide-y divide-[var(--border-structural)] overflow-y-auto">
        {#if totalItems === 0}
          <p class="p-6 text-center text-xs text-[var(--text-secondary)]">
            No matching tools or commands for "{query}".
          </p>
        {:else}
          {#if filteredTools.length > 0}
            <div>
              <div class="font-mono-num bg-[var(--bg-subtle)]/50 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                Takeoff Studios
              </div>
              {#each filteredTools as tool, i (tool.id)}
                {@const Icon = getToolIcon(tool.id)}
                <a
                  href={tool.href}
                  onclick={() => (open = false)}
                  class="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors {activeIndex === i
                    ? 'bg-[var(--bg-subtle)]'
                    : 'hover:bg-[var(--bg-subtle)]/65'}"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--accent-brass)]">
                      <Icon class="h-3.5 w-3.5" />
                    </span>
                    <div class="min-w-0">
                      <div class="text-sm font-semibold text-[var(--text-primary)]">{tool.title}</div>
                      <p class="truncate text-xs text-[var(--text-secondary)]">{tool.shortDesc}</p>
                    </div>
                  </div>
                  <span class="font-mono-num shrink-0 rounded-full bg-[var(--accent-blueprint-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)]">
                    {tool.badge}
                  </span>
                </a>
              {/each}
            </div>
          {/if}

          {#if filteredActions.length > 0}
            <div>
              <div class="font-mono-num bg-[var(--bg-subtle)]/50 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                Quick Commands
              </div>
              {#each filteredActions as action, idx (action.id)}
                {@const globalIdx = filteredTools.length + idx}
                <button
                  type="button"
                  onclick={() => activateIndex(globalIdx)}
                  class="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-xs transition-colors {activeIndex === globalIdx
                    ? 'bg-[var(--bg-subtle)]'
                    : 'hover:bg-[var(--bg-subtle)]/65'}"
                >
                  <div class="flex items-center gap-2.5 font-medium text-[var(--text-primary)]">
                    {#if action.id === "action-theme"}
                      {#if regionStore.theme === "dark"}<Sun class="h-3.5 w-3.5 text-[var(--accent-brass)]" />{:else}<Moon class="h-3.5 w-3.5 text-[var(--accent-brass)]" />{/if}
                    {:else if action.id === "action-bom"}
                      <FolderKanban class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
                    {:else if action.id === "action-rail"}
                      <PanelLeft class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
                    {:else}
                      <Ruler class="h-3.5 w-3.5 text-[var(--accent-brass)]" />
                    {/if}
                    <span>{action.label}</span>
                  </div>
                  <kbd class="font-mono-num rounded border border-[var(--border-structural)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                    {action.hint}
                  </kbd>
                </button>
              {/each}
            </div>
          {/if}
        {/if}
      </div>

      <div class="font-mono-num flex items-center justify-between border-t border-[var(--border-structural)] bg-[var(--bg-subtle)]/40 px-4 py-2 text-[10px] text-[var(--text-secondary)]">
        <span>↑↓ Navigate · ↵ Select · Esc Close</span>
        <span>{isMac ? "⌘K Search · [ Sidebar" : "Ctrl+K Search · [ Sidebar"}</span>
      </div>
    </div>
  </div>
{/if}
