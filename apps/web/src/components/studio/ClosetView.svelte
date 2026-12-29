<script lang="ts">
  import { onMount } from "svelte";
  import { finishes, type Wardrobe, type WardrobePlan, type Wall } from "@kerfkit/core";
  import { RotateCcw, Plus, Minus, Maximize2, Minimize2, Eye, EyeOff } from "@lucide/svelte";
  import type { createWardrobeScene } from "../../lib/wardrobe-scene";
  import type { Snippet } from "svelte";

  let { input = $bindable(), plan, wall, selected, pick, editor, fallback }: {
    input: Wardrobe; plan: WardrobePlan; wall: Wall; selected: number;
    pick: (wall: Wall, index: number) => void; editor: Snippet; fallback: () => void;
  } = $props();
  let host: HTMLDivElement;
  let shell: HTMLDivElement;
  let scene = $state.raw<ReturnType<typeof createWardrobeScene>>();
  let failed = $state(false);
  let filled = $state(true);
  let opened = $state(false);
  let isolated = $state(false);
  let large = $state(false);
  const drawer = $derived(plan.runs.find(r => r.wall === wall)?.plan.bays[selected]?.drawer);
  function expand() {
    large = !large;
    if (large) shell.focus({ preventScroll: true });
  }
  $effect(() => {
    scene?.update({input, plan, wall, selected, filled, opened, isolated: isolated && plan.runs.length > 1});
  });
  onMount(() => {
    let disposed = false;
    import("../../lib/wardrobe-scene").then(mod => {
      if (!disposed) scene = mod.createWardrobeScene(host, (w, i) => { opened = false; pick(w,i); });
    }).catch(() => { if (!disposed) failed = true; });
    return () => { disposed = true; scene?.dispose(); };
  });
</script>
<svelte:window onkeydown={e => { if (large && e.key === "Escape") large=false; }} />
<div class="viewer" class:large bind:this={shell} tabindex="-1">
  <div class="surface">
    <div class="viewport" bind:this={host}></div>
    {#if failed}
      <button class="notice" type="button" onclick={fallback}>3D unavailable · Show front view</button>
    {:else if !scene}
      <span class="notice">Loading 3D…</span>
    {/if}
    <div class="angles">
      <button type="button" onclick={() => scene?.view("front")}>Front</button>
      <button type="button" onclick={() => scene?.view("top")}>Top</button>
      <button type="button" aria-label="Reset view" title="Reset view" onclick={() => scene?.view("home")}><RotateCcw size={17}/></button>
    </div>
    <div class="zoom">
      <button type="button" aria-label={large ? "Exit full screen" : "Full screen"} onclick={expand}>{#if large}<Minimize2 size={18}/>{:else}<Maximize2 size={18}/>{/if}</button>
      <button type="button" aria-label="Zoom in" onclick={() => scene?.view("in")}><Plus size={18}/></button>
      <button type="button" aria-label="Zoom out" onclick={() => scene?.view("out")}><Minus size={18}/></button>
    </div>
    <div class="finishes">
      {#each finishes as f,i}
        <button type="button" title={f} aria-label={f} aria-pressed={input.finish===f} onclick={() => input.finish=f}>
          <span style:background={["#d7a06a","#714531","#f3eee6"][i]}></span>
        </button>
      {/each}
      <button type="button" title="Show or hide clothing" aria-label="Show clothing" aria-pressed={filled} onclick={() => filled=!filled}>
        {#if filled}<Eye size={18}/>{:else}<EyeOff size={18}/>{/if}
      </button>
    </div>
    {#if drawer}<button type="button" class="pull" onclick={() => opened=!opened}>{opened ? "Close" : "Open"} drawer</button>{/if}
  </div>
  <div class="editor">
    {#if plan.runs.length > 1}
      <button type="button" class="focus" aria-pressed={isolated} onclick={() => isolated=!isolated}>{isolated ? "Show all walls" : "Focus on " + wall.toLowerCase() + " wall"}</button>
    {:else}
      <p>Tap a bay to edit · Drag to rotate · Pinch to zoom</p>
    {/if}
    {@render editor()}
  </div>
</div>
<style>
  .viewer {outline:0;min-width:0}
  .surface {position:relative;isolation:isolate;overflow:hidden;border-radius:16px;background:radial-gradient(ellipse at 50% 40%,#65615b,#373633 82%);height:clamp(370px,54svh,650px)}
  .viewport {position:absolute;inset:30px 4px 24px}
  .viewer .surface .viewport :global(canvas) {display:block;touch-action:none!important;cursor:grab}
  .viewer .surface .viewport :global(canvas:active) {cursor:grabbing}
  .large {position:fixed;inset:0;margin:0!important;z-index:9999;display:grid;grid-template-columns:minmax(0,1fr) min(33%,370px);padding:max(10px,env(safe-area-inset-top)) 12px max(10px,env(safe-area-inset-bottom));gap:12px;background:var(--pour-bg,#26221f)}
  .viewer button.focus {width:100%;margin:5px 0}
  :global(body:has(.viewer.large)) {overflow:hidden}
  .large .surface {height:100%;min-height:0}
  .large .editor {overflow:auto;min-height:0;overscroll-behavior:contain}
  .angles,.zoom,.finishes,.pull,.notice {position:absolute;display:flex;gap:3px}
  .angles {left:8px;top:8px}
  .zoom {right:8px;top:8px;flex-direction:column}
  .finishes {left:8px;bottom:8px}
  .pull {right:8px;bottom:8px}
  .notice {left:50%;top:50%;transform:translate(-50%,-50%);color:white}
  .viewer button {display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px!important;padding:0 10px;color:#fff;background:#201e1be8;border:1px solid #ffffff25;border-radius:12px;font-size:13px;font-weight:600;touch-action:manipulation}
  .viewer button:hover,.viewer button[aria-pressed=true] {border-color:#ffb36b}
  button span {width:22px;height:22px;border-radius:50%;box-shadow:inset 0 1px 3px #0004}
  p {font-size:12px;color:var(--text-secondary);text-align:center;margin:8px 0}
  @media(max-width:720px) and (orientation:portrait){
    .large {grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) min(41dvh,350px)}
    .surface {height:clamp(305px,44svh,410px)}
  }
  @media(max-height:500px) and (orientation:landscape){.large{grid-template-columns:minmax(0,1fr) 255px}}
</style>
