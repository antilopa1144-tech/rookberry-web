<script lang="ts">
  import { Box, Download, Eye, Layers, RotateCcw } from "@lucide/svelte";

  export interface HudPresetOption {
    id: string;
    label: string;
    icon?: "box" | "eye";
  }

  export interface HudSwatchOption {
    id: string;
    label: string;
    bg: string;
  }

  let {
    presets = [],
    activePreset = "",
    onPreset,
    swatches = [],
    activeSwatch = "",
    onSwatch,
    cutawayEnabled = undefined,
    onToggleCutaway,
    cutawayTitle = "Toggle architectural layer cutaway",
    onReset,
    onExportGlb,
  }: {
    presets?: HudPresetOption[];
    activePreset?: string;
    onPreset: (id: string) => void;
    swatches?: HudSwatchOption[];
    activeSwatch?: string;
    onSwatch?: (id: string) => void;
    cutawayEnabled?: boolean;
    onToggleCutaway?: () => void;
    cutawayTitle?: string;
    onReset: () => void;
    onExportGlb?: () => void;
  } = $props();
</script>

<div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-structural)] bg-[var(--bg-surface)]/95 px-3 py-2 text-xs">
  <div class="inline-flex rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-0.5 font-semibold" role="group" aria-label="Camera views">
    {#each presets as p (p.id)}
      <button
        type="button"
        style="min-height:28px"
        aria-pressed={activePreset === p.id}
        onclick={() => onPreset(p.id)}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors {activePreset === p.id
          ? 'bg-[var(--accent-blueprint)] text-[var(--accent-blueprint-fg)] shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        {#if p.icon === "eye"}
          <Eye class="h-3.5 w-3.5" />
        {:else}
          <Box class="h-3.5 w-3.5" />
        {/if}
        {p.label}
      </button>
    {/each}
  </div>

  <div class="flex flex-wrap items-center gap-1.5">
    {#if swatches.length > 0 && onSwatch}
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2 py-1" role="group" aria-label="Material finishes">
        {#each swatches as sw (sw.id)}
          <button
            type="button"
            style={`min-height:18px;height:18px;width:18px;background:${sw.bg};`}
            class="rounded-full border transition-transform {activeSwatch === sw.id
              ? 'scale-110 border-[var(--accent-brass)] ring-2 ring-[var(--accent-brass)]/40'
              : 'border-black/25 opacity-85 hover:opacity-100'}"
            title={sw.label}
            aria-label={sw.label}
            aria-pressed={activeSwatch === sw.id}
            onclick={() => onSwatch(sw.id)}
          ></button>
        {/each}
      </div>
    {/if}

    {#if cutawayEnabled !== undefined && onToggleCutaway}
      <button
        type="button"
        style="min-height:28px"
        aria-pressed={cutawayEnabled}
        onclick={onToggleCutaway}
        title={cutawayTitle}
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors {cutawayEnabled
          ? 'border-[var(--accent-brass)]/60 bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]'
          : 'border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
      >
        <Layers class="h-3.5 w-3.5" />
        Cutaway: {cutawayEnabled ? "On" : "Off"}
      </button>
    {/if}

    {#if onExportGlb}
      <button
        type="button"
        style="min-height:28px"
        onclick={onExportGlb}
        title="Export interactive 3D scene as .GLB file"
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-brass)]"
      >
        <Download class="h-3 w-3 text-[var(--accent-brass)]" />
        3D .GLB
      </button>
    {/if}

    <button
      type="button"
      style="min-height:28px;height:28px;width:28px"
      onclick={onReset}
      title="Reset camera angle"
      aria-label="Reset 3D camera"
      class="inline-flex items-center justify-center rounded-full border border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-brass)] hover:text-[var(--text-primary)]"
    >
      <RotateCcw class="h-3.5 w-3.5" />
    </button>
  </div>
</div>
