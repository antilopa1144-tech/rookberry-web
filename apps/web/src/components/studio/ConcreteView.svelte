<script lang="ts">
  import { Rotate3d } from "@lucide/svelte";
  import type { ConcreteCalculatorInput, UnitSystem } from "@kerfkit/core";
  import { dimensionLabel } from "../../lib/concrete-label";
  import { renderPour } from "../../lib/concrete-model";

  let { model, active, unitSystem, dark }: {
    model: ConcreteCalculatorInput;
    active: string;
    unitSystem: UnitSystem;
    dark: boolean;
  } = $props();

  let canvas: HTMLCanvasElement;
  let texture = $state<HTMLImageElement>();
  let width = $state(0), height = $state(0);
  let angle = $state(35);
  let start = 0;
  let failed = $state(false);
  const label = $derived([dimensionLabel(model.lengthMm, unitSystem), dimensionLabel(model.widthMm, unitSystem),
    dimensionLabel(model.thicknessMm, unitSystem, true)].join(" × "));

  $effect(() => {
    const image = new Image();
    image.onload = () => { texture = image; failed = false; };
    image.onerror = () => { failed = true; };
    image.src = dark ? "/concrete/night.webp" : "/concrete/day.webp";
    return () => { image.onload = image.onerror = null; };
  });
  $effect(() => {
    if (!texture || !width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width*density);
    canvas.height = Math.round(height*density);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(density,density);
    renderPour(ctx,texture,model,unitSystem,active,dark,angle,width,height);
  });
</script>

<canvas class="pour-model" bind:this={canvas} bind:clientWidth={width} bind:clientHeight={height}
  aria-label={"Slab perspective, thickness exaggerated for clarity. " + label}
  title="Drag to rotate. Thickness exaggerated for clarity."
  onpointerdown={(e) => { start = angle - e.clientX * .24; canvas.setPointerCapture(e.pointerId); }}
  onpointermove={(e) => { if (canvas.hasPointerCapture(e.pointerId)) angle = Math.max(14,Math.min(76,start+e.clientX*.24)); }}
>{label}</canvas>
{#if failed}<p class="pour-fallback">{label}</p>{/if}
<button type="button" class="pour-orbit" title="Rotate model" aria-label="Rotate model" onclick={() => angle = angle === 35 ? 65 : angle === 65 ? 20 : 35}><Rotate3d /></button>
