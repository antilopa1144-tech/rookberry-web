<script lang="ts">
  import { onMount } from "svelte";

  let { plan = false }: { plan?: boolean } = $props();
  const sections = $derived([
    ...(plan ? [{ id: "plan", label: "Plan" }] : []),
    { id: "dimensions", label: "Inputs" },
    { id: "estimate", label: "Results" },
  ]);
  let current = $state("");
  let nav: HTMLElement;

  onMount(() => {
    const update = () => {
      if (!nav.offsetHeight) return;
      const top = nav.getBoundingClientRect().bottom + 12;
      const active = sections.filter(({ id }) => {
        const target = document.getElementById(id);
        return target && target.getBoundingClientRect().top <= top;
      });
      current = (active.at(-1) ?? sections[0])!.id;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  });
</script>

<nav bind:this={nav} class="studio-links" aria-label="Calculator sections">
  {#each sections as section (section.id)}
    <a href={"#" + section.id} aria-current={current === section.id ? "location" : undefined}>{section.label}</a>
  {/each}
</nav>
