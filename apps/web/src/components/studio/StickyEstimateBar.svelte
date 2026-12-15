<script lang="ts">
  import { onMount } from "svelte";
  import { ArrowDown, Check, FolderPlus } from "@lucide/svelte";

  let {
    headline,
    sublabel = "",
    targetId = "estimate",
    onAdd,
    addedMessage = null,
    embed = false,
  }: {
    headline: string;
    sublabel?: string;
    targetId?: string;
    onAdd?: () => void | Promise<void>;
    addedMessage?: string | null;
    embed?: boolean;
  } = $props();

  let estimateInView = $state(false);
  let mounted = $state(false);

  function jumpToEstimate() {
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  onMount(() => {
    mounted = true;
    const target = document.getElementById(targetId);
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        estimateInView = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.08 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  });

  const visible = $derived(mounted && !embed && !estimateInView && Boolean(headline));
</script>

{#if !embed}
  <aside
    aria-label="Live estimate summary"
    aria-hidden={!visible}
    class="sticky-estimate-bar {visible ? 'is-visible' : ''}"
  >
    <button
      type="button"
      onclick={jumpToEstimate}
      class="sticky-estimate-main"
      aria-label="Jump to full estimate"
    >
      <span class="sticky-estimate-headline font-mono-num">{headline}</span>
      {#if sublabel}
        <span class="sticky-estimate-sub">{sublabel}</span>
      {/if}
    </button>

    <div class="sticky-estimate-actions">
      {#if onAdd}
        <button
          type="button"
          onclick={onAdd}
          class="sticky-estimate-bom"
          aria-label="Add materials to Project BOM"
        >
          {#if addedMessage}
            <Check size={15} />
            <span>Saved</span>
          {:else}
            <FolderPlus size={15} />
            <span>+ BOM</span>
          {/if}
        </button>
      {/if}
      <button
        type="button"
        onclick={jumpToEstimate}
        class="sticky-estimate-jump"
        aria-label="Scroll to full estimate"
      >
        <span>Results</span>
        <ArrowDown size={14} />
      </button>
    </div>
  </aside>
{/if}
