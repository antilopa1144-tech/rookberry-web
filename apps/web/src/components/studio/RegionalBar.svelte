<script lang="ts">
  import { onMount, type Component } from "svelte";
  import { Bookmark, Menu, ChevronDown, Moon, Sun } from "@lucide/svelte";
  import {
    getUiStrings,
    REGION_PRESETS,
    SITE_CONFIG,
    type MarketStandard,
    type UiLang,
    type UnitSystem,
  } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";

  import ToolSearchModal from "./ToolSearchModal.svelte";

  let { heading = "" }: { heading?: string } = $props();
  const ui = $derived(getUiStrings(regionStore.uiLang));

  let menuOpen = $state(false);
  let bomDrawerOpen = $state(false);
  let isOffline = $state(false);
  let BomDrawerComp = $state<Component<{ open: boolean }> | null>(null);
  let containerEl = $state<HTMLDivElement | null>(null);

  async function openBomDrawer() {
    menuOpen = false;
    if (!BomDrawerComp) {
      const mod = await import("./ProjectBomDrawer.svelte");
      BomDrawerComp = mod.default;
    }
    bomDrawerOpen = true;
  }

  function refreshBomCountIdle() {
    const run = () => {
      void import("../../lib/db")
        .then((m) => m.getActiveBomCount())
        .then((c) => regionStore.setBomCount(c))
        .catch(() => {});
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
        run,
        { timeout: 1500 },
      );
    } else {
      setTimeout(run, 350);
    }
  }

  const MARKETS: Array<{ id: MarketStandard; label: string; desc: string }> = [
    { id: "us", label: "US", desc: "Fractional ft/in · IRC" },
    { id: "uk", label: "UK", desc: "Metric · Part K" },
    { id: "eu", label: "EU", desc: "Metric · DIN / IEC" },
  ];

  const UNITS: Array<{ id: UnitSystem; label: string; short: string }> = [
    { id: "imperial_frac", label: 'Imperial (1/16")', short: "ft/in" },
    { id: "imperial_dec", label: "Decimal Feet", short: "dec ft" },
    { id: "metric", label: "Metric (mm/m)", short: "mm" },
  ];

  const LANGUAGES: Array<{ id: UiLang; label: string }> = [
    { id: "en", label: "EN" },
    { id: "de", label: "DE" },
    { id: "es", label: "ES" },
    { id: "pl", label: "PL" },
    { id: "fr", label: "FR" },
  ];

  onMount(() => {
    if (!regionStore.initialized) {
      regionStore.initFromEnvironment();
    }
    refreshBomCountIdle();

    const handleDocClick = (e: MouseEvent) => {
      if (menuOpen && containerEl && !containerEl.contains(e.target as Node)) {
        menuOpen = false;
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menuOpen) menuOpen = false;
    };
    const handleOpenBomDrawer = () => {
      void openBomDrawer();
    };
    const handlePageLoad = () => {
      const urlRegion = new URLSearchParams(window.location.search).get("region") as MarketStandard | null;
      const docLang = (document.documentElement.lang || "").toLowerCase().slice(0, 2);
      if (docLang === "de" || docLang === "es" || docLang === "pl" || docLang === "fr") {
        regionStore.setUiLang(docLang, false);
      }
      if (urlRegion && REGION_PRESETS[urlRegion]) {
        regionStore.initFromEnvironment(urlRegion);
      }
      refreshBomCountIdle();
    };
    const updateOnlineState = () => {
      isOffline = typeof navigator !== "undefined" ? !navigator.onLine : false;
    };
    updateOnlineState();
    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    window.addEventListener("click", handleDocClick);
    window.addEventListener("keydown", handleKey);
    window.addEventListener("rookberry:open-bom-drawer", handleOpenBomDrawer);
    document.addEventListener("astro:page-load", handlePageLoad);
    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
      window.removeEventListener("click", handleDocClick);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("rookberry:open-bom-drawer", handleOpenBomDrawer);
      document.removeEventListener("astro:page-load", handlePageLoad);
    };
  });
</script>

<header class="pour-header">
  <a href="/" class="pour-brand"><img src="/brand/rookberry-mark-128.png" alt="" width="32" height="32" decoding="async" />{SITE_CONFIG.name}</a>
  {#if heading}
    <span class="pour-title">{heading}</span>
  {:else}
    <nav class="site-links" aria-label="Main">
      <a href="/planners/room-takeoff">{ui.navRoomQuote}</a>
      <a href="/#tools">{ui.navCalculators}</a>
      <a href="/workshop">{ui.navWorkshop}</a>
      <a href="/pro">{ui.navPro}</a>
    </nav>
  {/if}
  <span class="site-search"><ToolSearchModal /></span>
  {@render controls()}
  <button class="pour-menu" aria-label="Open studio navigation" onclick={() => window.dispatchEvent(new CustomEvent("rookberry:toggle-drawer"))}><Menu /></button>
</header>

{#snippet controls()}
<div bind:this={containerEl} class="relative flex items-center gap-1.5">
  {#if isOffline}
    <span
      class="font-mono-num inline-flex h-7 items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
      title="Working offline from local cache and IndexedDB"
    >
      Offline
    </span>
  {/if}
  <!-- Single Compact Region & Unit Popover Pill -->
  <button
    type="button"
    onclick={(e) => {
      e.stopPropagation();
      menuOpen = !menuOpen;
    }}
    aria-expanded={menuOpen}
    aria-label="Regional market standard and measurement units"
    class="pour-region font-mono-num inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)]/80 px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
  >
    <span>{regionStore.marketStandard.toUpperCase()}</span>
    <ChevronDown class="h-3 w-3 text-[var(--text-secondary)] transition-transform {menuOpen ? 'rotate-180' : ''}" />
  </button>

  <button class="pour-unit" title="Toggle display units without changing the market" aria-pressed={regionStore.unitSystem === "metric"} onclick={() => regionStore.setUnitSystem(regionStore.unitSystem === "metric" ? "imperial_frac" : "metric")}>Metric</button>
  {#if menuOpen}
    <div
      class="glass-panel absolute right-0 top-full z-50 mt-2 w-64 space-y-3 p-3.5 shadow-xl"
      role="dialog"
      aria-label="Region and measurement settings"
    >
      <div>
        <div class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Market Standard
        </div>
        <div class="grid grid-cols-3 gap-1">
          {#each MARKETS as market (market.id)}
            <button
              type="button"
              onclick={() => regionStore.applyRegionPreset(market.id)}
              title={REGION_PRESETS[market.id].label}
              class="rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors {regionStore.marketStandard === market.id
                ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
                : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
            >
              {market.label}
            </button>
          {/each}
        </div>
      </div>

      <div>
        <div class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Document &amp; UI Language
        </div>
        <div class="grid grid-cols-5 gap-1">
          {#each LANGUAGES as lang (lang.id)}
            <button
              type="button"
              onclick={() => regionStore.setUiLang(lang.id)}
              class="rounded-lg border px-1.5 py-1 text-xs font-semibold transition-colors {regionStore.uiLang === lang.id
                ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] text-[var(--accent-blueprint)]'
                : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
            >
              {lang.label}
            </button>
          {/each}
        </div>
      </div>

      <div>
        <div class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Measurement Units
        </div>
        <div class="space-y-1">
          {#each UNITS as unit (unit.id)}
            <button
              type="button"
              onclick={() => {
                regionStore.setUnitSystem(unit.id);
                menuOpen = false;
              }}
              class="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition-colors {regionStore.unitSystem === unit.id
                ? 'border-[var(--accent-blueprint)] bg-[var(--accent-blueprint-soft)] font-semibold text-[var(--accent-blueprint)]'
                : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'}"
            >
              <span>{unit.label}</span>
              <span class="font-mono-num text-[11px] text-[var(--text-secondary)]">{unit.short}</span>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <button
    type="button"
    onclick={() => void openBomDrawer()}
    aria-label="Open Project BOM drawer"
    class="pour-project inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-3 text-xs font-semibold text-[var(--accent-blueprint-fg)] shadow-xs transition-colors hover:bg-[var(--accent-blueprint-hover)]"
  >
    <Bookmark /><span>{ui.navProjects}</span>
    {#if regionStore.bomCount > 0}
      <span class="max-[479px]:sr-only font-mono-num rounded-full bg-[var(--accent-blueprint-fg)]/15 px-1.5 py-0.5 text-[10px] leading-none">
        {regionStore.bomCount}
      </span>
    {/if}
  </button>

  <!-- Theme Toggle -->
  <button
    type="button"
    onclick={() => regionStore.toggleTheme()}
    aria-label={regionStore.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    class="pour-theme inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
  >
    {#if regionStore.theme === "dark"}
      <Sun class="h-3.5 w-3.5" />
    {:else}
      <Moon class="h-3.5 w-3.5" />
    {/if}
  </button>
</div>

{/snippet}

{#if BomDrawerComp}
  <BomDrawerComp bind:open={bomDrawerOpen} />
{/if}
