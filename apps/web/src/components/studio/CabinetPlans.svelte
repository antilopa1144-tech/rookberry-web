<script lang="ts">
  import { cabinetFrontGeometry, formatMm, type CabinetBoxResult } from "@kerfkit/core";
  let { box, back }: { box: CabinetBoxResult; back: CabinetBoxResult["carcassNesting"] | null } = $props();
  const c = $derived(box.input);
  const front = $derived(cabinetFrontGeometry(c));
  const size = (n: number) => formatMm(n,c.unitSystem,{style:"inches-only",metricUnit:"mm"});
  const steps = $derived([
    { title:"Frame", ids:["cab-sides","cab-bottom","cab-top","cab-stretchers","cab-toekick"], note:
      (c.joinery === "dado" ? "Dry-fit the panels into the side grooves." : c.joinery === "butt" ? "Fit the horizontals between the sides." : "Cap the sides with the horizontal panels.") +
      (front.kick ? " Set the bottom at " + size(front.kick) + " above the floor." : "") +
      (c.style === "base_cabinet" ? " Fit both top stretchers." : "") },
    { title:"Interior", ids:["cab-dividers","cab-back","cab-shelves"], note:
      "Fit any dividers and compare the two diagonals before fixing the back." +
      (c.backStyle === "none" ? " Provide separate bracing for this open back." : c.backStyle === "overlay" ? " Align the overlay back with the rear edges." : " Seat the back in the rabbets.") +
      (box.hardware.shelfPins ? " Install " + box.hardware.shelfPins + " shelf pins in level sets of four." : "") },
    { title:"Fronts", ids:["cab-doors"], note:front.sliding ?
      "Align two external tracks, each " + size(front.span) + ". Fit the rear panel first, then the front. Check " + size(front.overlap) + " overlap and both stops." :
      "Use the hinge maker’s template. Allow " + box.hardware.hingesPerDoor + " hinges per door and adjust to " + size(front.reveal) + " reveals. Verify hinge support at each divider." }
  ].filter(s => box.allParts.some(p => s.ids.includes(p.id))));
  let selected = $state(0);
  const step = $derived(steps[Math.min(selected,steps.length-1)]!);
  const W = $derived(c.widthMm), H = $derived(c.heightMm), T = $derived(c.materialThicknessMm);
  const inner = $derived(H-front.kick-2*T);
  const code = (id:string) => box.allParts.findIndex(p => p.id === id)+1;
  const plans = $derived(back ? [box.carcassNesting,back] : [box.carcassNesting]);
  const incomplete = $derived(plans.some(p=>p.unplacedParts.length));
  let exporting = $state(false);
  let failed = $state(false);
  async function download() {
    exporting = true;
    failed = false;
    try {
      const {cabinetPdf} = await import("../../lib/cabinet-pdf");
      await cabinetPdf(box,plans,steps);
    } catch { failed = true; }
    finally { exporting = false; }
  }
  const invalid = $derived(inner <= c.shelfCount*T || W <= (2+c.dividerCount)*T+62*(1+c.dividerCount));
</script>
<section class="surface-card space-y-3 text-sm" aria-label="Workshop diagrams">
  <h3>Assembly &amp; cutting diagrams</h3>
  <button type="button" class="rounded-xl border px-3 font-semibold disabled:opacity-40" disabled={exporting || invalid || incomplete} onclick={download}>{exporting ? "Preparing..." : "Download workshop PDF"}</button>
  {#if failed}<p role="alert">Could not prepare the PDF. Check your connection and retry.</p>{/if}
  <p>One cabinet · Select a step to highlight its parts on every sheet.</p>
  {#if incomplete}<p role="alert">Incomplete layout. Some parts exceed stock. Resize before exporting or ordering.</p>{/if}
  {#if invalid}
    <p role="alert">Insufficient clear space. Reduce shelf or divider count before cutting.</p>
  {/if}
  <div class="flex flex-wrap gap-1">
    {#each steps as item,i}
      <button type="button" class="rounded-xl border px-3 font-semibold" aria-pressed={step===item} onclick={() => selected=i}>{i+1} {item.title}</button>
    {/each}
  </div>
  <svg class="elevation" role="img" aria-label="Assembly front elevation" viewBox={"0 0 "+W+" "+H}>
    <g fill={step.title==="Frame" ? "#f5ae56" : "#847768"}>
      <rect width={T} height={H}/><rect x={W-T} width={T} height={H}/>
      <rect x={T} width={W-2*T} height={T}/><rect x={T} y={H-front.kick-T} width={W-2*T} height={T}/>
      {#if front.kick}<rect x={T} y={H-front.kick} width={W-2*T} height={front.kick} opacity=".45"/>{/if}
    </g>
    {#if step.title!=="Frame"}
      <g fill="#f5ae56">
        {#if back}<rect x={T} y={T} width={W-2*T} height={inner} opacity=".16"/>{/if}
        {#each Array(c.dividerCount) as _,i}
          <rect x={(W-T)*(i+1)/(c.dividerCount+1)} y={T} width={T} height={inner}/>
        {/each}
        {#each Array(c.shelfCount) as _,i}
          <rect x={T} y={T/2+inner*(i+1)/(c.shelfCount+1)} width={W-2*T} height={T}/>
        {/each}
      </g>
    {/if}
    {#if step.title==="Fronts"}
      {#each Array(front.count) as _,i}
        <rect x={front.reveal+i*(front.sliding ? front.travel : front.width+front.reveal)} y={front.reveal+front.deduction/2} width={front.width} height={front.height} fill={i%2 ? "#c48141" : "#f9c282"} stroke="#473728" stroke-width="2"/>
      {/each}
      {#if front.sliding}<rect x={front.travel+front.reveal} y={front.reveal} width={front.overlap} height={front.height} fill="#523620" opacity=".55"/>{/if}
    {/if}
  </svg>
  <p class="text-center">{size(W)} × {size(H)} · {size(c.depthMm)} deep</p>
  <p>{step.note}</p>
  <ol>
    {#each box.allParts as part,i}
      <li class:active={step.ids.includes(part.id)}>#{i+1} · {part.quantity} × {part.label} · {size(part.widthMm)} × {size(part.heightMm)}</li>
    {/each}
  </ol>
  {#each plans as plan,i}
    <p><strong>{i ? "Back" : "Case & fronts"}</strong> · {size(plan.input.stockWidthMm)} × {size(plan.input.stockHeightMm)} · {size(plan.input.kerfMm)} kerf</p>
    {#each plan.sheets as sheet,j}
      <svg role="img" aria-label={"Sheet "+(j+1)} viewBox={"0 0 "+plan.input.stockHeightMm+" "+plan.input.stockWidthMm}>
        {#each sheet.placements as part}
          <rect x={part.yMm} y={part.xMm} width={part.heightMm} height={part.widthMm} stroke="#292421" stroke-width="3" fill={step.ids.includes(part.partId) ? "#ffb65c" : "#b2aaa0"}/>
          <text x={part.yMm+part.heightMm/2} y={part.xMm+part.widthMm/2} fill="#211c16" dominant-baseline="middle" text-anchor="middle" font-size={Math.min(96,part.widthMm*.7,part.heightMm*.5)}>#{code(part.partId)}</text>
        {/each}
      </svg>
      <p>Sheet {j+1} of {plan.sheets.length} · {sheet.wastePercent.toFixed(1)}% waste</p>
    {/each}
  {/each}
  <p>Assembly overview only. Verify joinery, load ratings, drill templates and wall anchoring separately.</p>
</section>
<style>
  svg {width:100%;background:#272523;border-radius:10px;padding:8px}
  .elevation {height:188px}
  button {min-height:44px}
  button[aria-pressed=true], li.active {background:#ffbf74;color:#261c10}
  li {padding:5px;border-radius:5px;margin:2px 0;font-size:12px}
</style>
