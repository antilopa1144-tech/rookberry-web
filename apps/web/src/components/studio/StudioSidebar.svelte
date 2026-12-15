<script lang="ts">
  import { onMount } from "svelte";
  import {
    Search,
    X,
  } from "@lucide/svelte";
  import { TOOL_CATALOG, type ToolCatalogEntry } from "@kerfkit/core";
  import { getToolIcon } from "../../lib/tool-icons";

  let { currentPath = "" }: { currentPath?: string } = $props();

  const RECENT_KEY = "rookberry_recent_studios_v1";
  let drawerOpen = $state(false);
  let filterQuery = $state("");
  let activePath = $state(currentPath);
  let recentIds = $state<string[]>([]);

  const GROUPS: Array<{ id: ToolCatalogEntry["category"]; label: string }> = [
    { id: "planners", label: "Spatial & Cutters" },
    { id: "interior", label: "Interior Finishes" },
    { id: "structural", label: "Structural & MEP" },
    { id: "exterior", label: "Exterior & Yard" },
  ];

  const recentTools = $derived.by(() => {
    if (filterQuery.trim()) return [];
    return recentIds
      .map((id) => TOOL_CATALOG.find((t) => t.id === id))
      .filter((t): t is ToolCatalogEntry => Boolean(t));
  });

  const filteredByGroup = $derived.by(() => {
    const q = filterQuery.trim().toLowerCase();
    return GROUPS.map((g) => ({
      ...g,
      items: TOOL_CATALOG.filter((t) => {
        if (t.category !== g.id) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.shortDesc.toLowerCase().includes(q) ||
          t.keywords.some((k) => k.includes(q))
        );
      }),
    })).filter((g) => g.items.length > 0);
  });

  function normalizePath(p: string): string {
    return p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
  }

  function isActive(href: string): boolean {
    if (!activePath) return false;
    return normalizePath(activePath) === normalizePath(href);
  }

  function syncRouteAndRecents() {
    if (typeof window === "undefined") return;
    const path = normalizePath(window.location.pathname);
    activePath = path;

    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]") as unknown;
      let list = Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
      const matched = TOOL_CATALOG.find((t) => normalizePath(t.href) === path);
      if (matched) {
        list = [matched.id, ...list.filter((id) => id !== matched.id)].slice(0, 4);
        localStorage.setItem(RECENT_KEY, JSON.stringify(list));
      }
      recentIds = list;
    } catch {
      recentIds = [];
    }
  }

  function showDrawer(node: HTMLDialogElement) {
    node.showModal();
    return { destroy: () => node.close() };
  }

  onMount(() => {
    syncRouteAndRecents();

    const onToggleDrawer = () => {
      filterQuery = "";
      drawerOpen = !drawerOpen;
    };
    const onPageLoad = () => {
      drawerOpen = false;
      syncRouteAndRecents();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && drawerOpen) {
        drawerOpen = false;
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (!isEditable && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === "[") {
        e.preventDefault();
        onToggleDrawer();
      }
    };

    window.addEventListener("rookberry:toggle-drawer", onToggleDrawer);
    document.addEventListener("astro:page-load", onPageLoad);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("rookberry:toggle-drawer", onToggleDrawer);
      document.removeEventListener("astro:page-load", onPageLoad);
      window.removeEventListener("keydown", onKeyDown);
    };
  });
</script>

{#if drawerOpen}
  <dialog use:showDrawer oncancel={() => (drawerOpen = false)} class="studio-drawer" aria-label="All takeoff studios">
    <button
      type="button"
      aria-label="Close studio navigation"
      onclick={() => (drawerOpen = false)}
      class="fixed inset-0 bg-black/50 backdrop-blur-xs"
    ></button>

    <div class="relative z-10 flex h-full w-88 max-w-[85vw] flex-col border-r border-[var(--border-structural)] bg-[var(--bg-rail)] shadow-2xl">
      <div class="flex items-center justify-between border-b border-[var(--border-structural)] px-4 py-3">
        <span class="font-mono-num text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
          {TOOL_CATALOG.length} tools
        </span>
        <button
          type="button"
          onclick={() => (drawerOpen = false)}
          aria-label="Close navigation drawer"
          class="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="border-b border-[var(--border-structural)] p-3">
        <div class="relative">
          <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            bind:value={filterQuery}
            aria-label="Search calculators" placeholder="Search calculators"
            class="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-2 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-brass)]"
          />
        </div>
      </div>

      <nav class="flex-1 space-y-4 overflow-y-auto p-3">
        {#if !filteredByGroup.length}
          <p class="px-3 text-sm">No matching calculators</p>
        {/if}
        {#each [...(recentTools.length ? [{ id: "recent", label: "Recently used", items: recentTools }] : []), ...filteredByGroup] as grp (grp.id)}
          <div>
            <div class="font-mono-num mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              {grp.label}
            </div>
            <div class="space-y-0.5">
              {#each grp.items as tool (tool.id)}
                {@const Icon = getToolIcon(tool.id)}
                {@const active = isActive(tool.href)}
                <a
                  href={tool.href}
                  onclick={() => (drawerOpen = false)}
                  class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs {active
                    ? 'bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'}"
                >
                  <Icon class="h-3.5 w-3.5 shrink-0 {active ? 'text-[var(--accent-brass)]' : ''}" />
                  <span class="leading-snug">{tool.title}</span>
                </a>
              {/each}
            </div>
          </div>
        {/each}
      </nav>

      <div class="flex items-center justify-between border-t border-[var(--border-structural)] p-3 text-xs">
        <a href="/widgets" onclick={() => (drawerOpen = false)}>Widgets</a>
        <a href="/projects" onclick={() => (drawerOpen = false)} class="font-semibold text-[var(--text-primary)]">Project BOM</a>
        <a href="/guides" onclick={() => (drawerOpen = false)} class="text-[var(--text-secondary)]">Guides</a>
        <a href="/" onclick={() => (drawerOpen = false)} class="text-[var(--text-secondary)]">Home</a>
      </div>
    </div>
  </dialog>
{/if}
