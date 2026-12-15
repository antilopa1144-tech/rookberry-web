<script lang="ts">
  import { ArrowUpRight } from "@lucide/svelte";
  import { TOOL_CATALOG, type ToolCatalogEntry } from "@kerfkit/core";
  import { getToolIcon } from "../../lib/tool-icons";

  type FilterCategory = "all" | ToolCatalogEntry["category"];
  let activeCategory = $state<FilterCategory>("all");

  const CATEGORIES: Array<{ id: FilterCategory; label: string }> = [
    { id: "all", label: `All (${TOOL_CATALOG.length})` },
    { id: "planners", label: "Planners & Cut Lists" },
    { id: "structural", label: "Structural & MEP" },
    { id: "interior", label: "Interior Finishes" },
    { id: "exterior", label: "Exterior & Yard" },
  ];

  const filteredTools = $derived(
    activeCategory === "all"
      ? TOOL_CATALOG
      : TOOL_CATALOG.filter((t) => t.category === activeCategory),
  );
</script>

<section id="tools" class="mx-auto max-w-7xl px-4 py-10 sm:px-6">
  <h2>Find a calculator</h2>
  <div class="studio-modes" role="group" aria-label="Filter calculators by trade">
    {#each CATEGORIES as cat (cat.id)}
      <button type="button" aria-pressed={activeCategory === cat.id} onclick={() => (activeCategory = cat.id)}>
        {cat.label}
      </button>
    {/each}
  </div>
  <div class="tool-list">
    {#each filteredTools as tool (tool.id)}
      {@const Icon = getToolIcon(tool.id)}
      <a href={tool.href}>
        <Icon size={26} strokeWidth={1.6} />
        <div>
          <h3>{tool.title}</h3>
          <p>{tool.shortDesc}</p>
        </div>
        <ArrowUpRight size={18} />
      </a>
    {/each}
  </div>
</section>
