<script lang="ts">
  import { ArrowRight, Sparkles } from "@lucide/svelte";

  let query = $state("");

  const QUICK_PROMPTS = [
    { label: '12×14 bedroom drywall', href: '/tools/ai-takeoff?brief=' + encodeURIComponent('12x14 bedroom drywall 8ft ceiling 1 door 1 window') },
    { label: '4×8 birch cabinet cuts', href: '/tools/sheet-cut-optimizer' },
    { label: '16×12 cedar deck', href: '/calculators/deck-calculator' },
    { label: '50A EV charger wire', href: '/calculators/wire-gauge-calculator' },
  ];

  function handleSubmit(e: Event) {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      window.location.href = "/tools/ai-takeoff";
      return;
    }
    window.location.href = `/tools/ai-takeoff?brief=${encodeURIComponent(q)}`;
  }
</script>

<section class="mx-auto max-w-7xl px-4 pt-8 sm:px-6" aria-label="Quick start project takeoff">
  <div class="quick-start flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
    <form onsubmit={handleSubmit} class="flex flex-1 items-center gap-2 rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)] p-1.5 pl-4 shadow-xs focus-within:border-[var(--accent-brass)]">
      <Sparkles class="h-4 w-4 shrink-0 text-[var(--accent-brass)]" />
      <input
        type="text"
        bind:value={query}
        placeholder="Describe a project"
        aria-label="Describe project for instant multi-trade takeoff"
        class="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] sm:text-sm"
      />
      <button
        type="submit"
        class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-blueprint)] px-4 py-2 text-xs font-semibold text-[var(--accent-blueprint-fg)] transition-colors hover:bg-[var(--accent-blueprint-hover)]"
      >
        <span>Estimate</span>
        <ArrowRight class="h-3.5 w-3.5" />
      </button>
    </form>

    <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span class="font-mono-num mr-1 text-[var(--text-secondary)]">Try:</span>
      {#each QUICK_PROMPTS as chip (chip.label)}
        <a
          href={chip.href}
          class="rounded-full border border-[var(--border-structural)] bg-[var(--bg-surface)]/80 px-2.5 py-1 font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {chip.label}
        </a>
      {/each}
    </div>
  </div>
</section>
