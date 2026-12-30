<script lang="ts">
  import {onMount} from "svelte";
  import {bathWalls,defaultBath,planBath,formatMm,type BathOpening,type BathWall} from "@kerfkit/core";
  import {regionStore} from "../../lib/region.svelte";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import type {bathroomScene} from "../../lib/bathroom-scene";
  const market=$derived(regionStore.marketStandard),unitSystem=$derived(regionStore.unitSystem);
  let b=$state(defaultBath(true)),selected=$state(0),mode=$state("Room"),faceName=$state("Back");
  let tab=$state("Room"),index=$state(0),full=$state(false),cuts=$state(false),failed=$state(false),message=$state("");
  let host:HTMLDivElement;
  let scene=$state.raw<ReturnType<typeof bathroomScene>>();
  const plan=$derived(planBath(b));
  const opening=$derived(b.openings[index]);
  const face=$derived(plan.faces.find(f=>f.name===faceName)??plan.faces[0]);
  const cell=$derived(face?.cells.find(c=>c.id===selected));
  const finish=$derived(tab==="Floor"?b.floor:b.wall);
  const fmt=(n:number)=>formatMm(n,unitSystem,{style:"inches-only",metricUnit:"mm"});
  const area=(n:number)=>unitSystem==="metric"?n.toFixed(2)+" m²":(n/.09290304).toFixed(2)+" sq ft";
  const dimensions=[["width","Room width"],["depth","Room depth"],["height","Room height"]] as const;
  const fields=[["x","From left"],["y","Above floor"],["w","Opening width"],["h","Opening height"],["depth","Niche depth"]] as const;
  function show(name:string){
    selected=0;mode=name;if(name!=="Room")faceName=name;
    scene?.view(name);
  }
  function add(kind:BathOpening["kind"]){
    const wall=bathWalls.find(w=>w===mode)??bathWalls.find(w=>!b.openings.some(o=>o.wall===w))??"Back";
    b.openings.push({wall,kind,x:150,y:kind==="Door"?0:950,w:kind==="Door"?800:600,h:kind==="Door"?2000:400,depth:150});
    index=b.openings.length-1;show(wall);
  }
  function storage(load=false){
    try{
      const key="bathroom-1-"+market;
      if(load){
        const copy=localStorage.getItem(key);if(!copy){message="No layout saved for this market.";return;}
        const data=JSON.parse(copy);planBath(data);b=data;index=0;show("Room");
      }else localStorage.setItem(key,JSON.stringify(b));
      message=load?"Layout restored.":"Saved in this browser. Saving again replaces this layout.";
    }catch{message="Browser storage unavailable.";}
  }
  let exporting=$state(false),exportError=$state(false);
  async function pdf(){
    exporting=true;exportError=false;
    try{
      const {exportBathroom}=await import("../../lib/bathroom-pdf");
      await exportBathroom(b,plan,market==="us");
    }catch{exportError=true;}
    finally{exporting=false;}
  }
  function csv(){
    const lines=["Surface,Tile ID,Status,Rectangle,Left mm,Bottom mm,Width mm,Height mm"];
    for(const f of plan.faces)for(const c of f.cells)c.parts.forEach((p,i)=>lines.push([f.name,c.id,c.whole?"Whole":"Cut",i+1,...[p.x,p.y,p.w,p.h].map(v=>Number(v.toFixed(3)))].join(",")));
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/csv"}));a.download="bathroom-tiles.csv";a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  $effect(()=>{b=defaultBath(market==="us");index=0;selected=0;});
  $effect(()=>{scene?.update(b,plan,cuts,selected);});
  onMount(()=>{
    const r=new URLSearchParams(location.search).get("region");
    if(!regionStore.initialized||r)regionStore.initFromEnvironment(r==="us"||r==="uk"||r==="eu"?r:null);
    let disposed=false;
    import("../../lib/bathroom-scene").then(mod=>{
      if(!disposed)scene=mod.bathroomScene(host,(name,id)=>{faceName=name;selected=id;});
    }).catch(()=>failed=true);
    return ()=>{disposed=true;scene?.dispose();};
  });
</script>
<svelte:window onkeydown={e=>{if(e.key==="Escape")full=false;}}/>
{#snippet dim(label:string,value:number,set:(v:number)=>void,min=0,max=12000)}
  <SmartDimensionInput {label} valueMm={value} onchange={v=>{selected=0;set(v);}} {unitSystem} defaultBareUnit={unitSystem==="metric"?"mm":"in"} style="inches-only" metricUnit="mm" minMm={min} maxMm={max}/>
{/snippet}
<div class="bath">
  <div class="workspace" class:full>
    <div class="visual">
      <div class="bar">
        {#each ["Room","Floor",...bathWalls] as name}<button aria-label={"View "+name} aria-pressed={mode===name} onclick={()=>show(name)}>{name}</button>{/each}
      </div>
      <div class="viewport">
        <div class="host" bind:this={host}></div>
        {#if failed}<p class="fallback">3D unavailable. See the surface plans below.</p>{/if}
        <div class="bar floating">
          <button onclick={()=>full=!full}>{full?"Exit full screen":"Full screen"}</button>
          <button aria-pressed={cuts} onclick={()=>cuts=!cuts}>Cut map</button>
          <button aria-label="Zoom in" onclick={()=>scene?.zoom(1.25)}>+</button>
          <button aria-label="Zoom out" onclick={()=>scene?.zoom(.8)}>−</button>
        </div>
      </div>
      <div class="info" aria-live="polite">
        {#if cell}
          {face?.name} · #{cell.id} · {cell.whole?"Whole":"Cut"} · {cell.parts.length===1?fmt(cell.parts[0]!.w)+" × "+fmt(cell.parts[0]!.h):cell.parts.length+" regions on one tile"}
        {:else}{cuts?"Green = whole · Amber = cut":"Drag to orbit · Select a tile for its size"}{/if}
      </div>
    </div>
    <div class="controls">
      <div class="bar">{#each ["Room","Walls","Floor","Openings"] as name}
        <button aria-pressed={name===tab} onclick={()=>tab=name}>{name}</button>
      {/each}</div>
      {#if tab==="Room"}
        {#each dimensions as d}{@render dim(d[1],b[d[0]],v=>b[d[0]]=v,1000,10000)}{/each}
        <p>All four walls are tiled to full height. Near walls hide as you rotate. Use the views above to inspect each surface.</p>
        <div class="bar"><button onclick={()=>storage()}>Save layout</button><button onclick={()=>storage(true)}>Restore</button></div>
        <p role="status">{message}</p>
      {:else if tab==="Openings"}
        <div class="bar">{#each b.openings as o,i}
          <button aria-pressed={index===i} onclick={()=>{index=i;show(o.wall);}}>{o.kind} {i+1}</button>
        {/each}</div>
        <div class="bar">{#each ["Door","Window","Niche"] as kind}
          <button disabled={b.openings.length>=12} onclick={()=>add(kind as BathOpening["kind"])}>+ {kind}</button>
        {/each}</div>
        {#if opening}
          {#key index}
            <label>{opening.kind} wall
              <select aria-label="Opening wall" value={opening.wall} onchange={e=>{opening.wall=e.currentTarget.value as BathWall;show(opening.wall);}}>
                {#each bathWalls as w}<option>{w}</option>{/each}
              </select>
            </label>
            <p>Measure from the left while facing the wall from inside.</p>
            {#each fields as f}
              {#if !(f[0]==="y"&&opening.kind==="Door")&&!(f[0]==="depth"&&opening.kind!=="Niche")}
                {@render dim(f[1],opening[f[0]],v=>opening[f[0]]=v,f[0]==="x"||f[0]==="y"?0:25)}
              {/if}
            {/each}
            <button onclick={()=>{b.openings.splice(index,1);index=0;selected=0;}}>Remove opening</button>
          {/key}
        {/if}
      {:else}
        {#key tab}
          <div class="bar">
            {#each [[12,24],[24,24],[12,12],[4,12],[3,6]] as size}
              <button onclick={()=>{finish.w=size[1]!*(market==="us"?25.4:25);finish.h=size[0]!*(market==="us"?25.4:25);selected=0;}}>{size.map(n=>market==="us"?n:n*25).join(" × ")} {market==="us"?"in":"mm"}</button>
            {/each}
          </div>
          <div class="bar">
            {#each [["Ivory","#e4ddd0"],["Sage","#76978a"],["Slate","#495866"],["Sand","#bf946c"],["Clay","#b0674f"]] as sw}
              <button aria-label={sw[0]} aria-pressed={finish.color===sw[1]} onclick={()=>finish.color=sw[1]!}><span style:background={sw[1]}></span></button>
            {/each}
          </div>
          <div class="bar">{#each [0,2,3] as n}<button aria-pressed={finish.offset===n} onclick={()=>{finish.offset=n as 0|2|3;selected=0;}}>{n?"1/"+n+" offset":"Grid"}</button>{/each}</div>
          <div class="bar"><button onclick={()=>{[finish.w,finish.h]=[finish.h,finish.w];selected=0;}}>Rotate 90°</button>
            <button onclick={()=>{finish.center=!finish.center;selected=0;}}>{finish.center?"Centered":"Edge start"}</button></div>
          {@render dim("Tile width",finish.w,v=>finish.w=v,50,3000)}
          {@render dim("Tile height",finish.h,v=>finish.h=v,50,3000)}
          {@render dim("Grout joint",finish.gap,v=>finish.gap=v,0,20)}
          <label>Tiles per box <input type="number" min="1" max="500" value={finish.box} onchange={e=>{finish.box=Math.min(500,Math.max(1,Math.round(Number(e.currentTarget.value)||1)));e.currentTarget.value=String(finish.box);}}/></label>
        {/key}
      {/if}
      {#each plan.errors as issue}<p role="alert">{issue} Preview incomplete.</p>{/each}
    </div>
  </div>
  <section>
    <h3>Tile order by surface</h3>
    {#if plan.errors.length}<p>Resolve the layout warnings before ordering.</p>{:else}
      {#each plan.totals as total}
        <p><strong>{total.name} · {area(total.area)}</strong> · {total.whole} whole + {total.cut} cut tiles</p>
        <div class="bar">{#each total.scenarios as s}<span class="badge">+{s.extra}% · {s.boxes} boxes</span>{/each}</div>
      {/each}
      <p>One blank per grid position, including notched tiles. Offcuts are not reused. Add the selected spare percentage, then round up to full cartons. Verify each pack size.</p>
    {/if}
    <button disabled={exporting||!!plan.errors.length} onclick={pdf}>{exporting?"Preparing...":"Download layout PDF"}</button>
    {#if exportError}<p role="alert">Could not generate the PDF. Try again.</p>{/if}
    <button disabled={!!plan.errors.length} onclick={csv}>Download tile CSV</button>
  </section>
  <section>
    <h3>Wall elevations &amp; floor plan</h3>
    <div class="bar">{#each plan.faces as f}<button aria-pressed={f.name===face?.name} onclick={()=>{faceName=f.name;selected=0;}}>{f.name}</button>{/each}</div>
    {#if face}
      <p>{face.name} · {fmt(face.w)} × {fmt(face.h)} · {face.cells.length} tiles</p>
      <svg role="img" aria-label="Tile elevation" viewBox={"0 0 "+face.w+" "+face.h}>
        {#each face.cells as c}
          {#each c.parts as p}
            <rect x={p.x} y={face.h-p.y-p.h} width={p.w} height={p.h} fill={selected===c.id?"#ffdb68":c.whole?"#85b9ac":"#edab68"} stroke="#403830" stroke-width={c.parts.length===1 ? .6 : 0}/>
          {/each}
        {/each}
      </svg>
    {/if}
    <p>Niches include the rear, head, sill and both sides. Door and window reveals are excluded. CSV rectangles sharing a tile ID describe the same blank. Verify field measurements before cutting.</p>
  </section>
</div>
<style>
  .bath{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;font-size:14px}
  .workspace{display:grid;grid-template-columns:minmax(0,1fr) 370px;gap:12px;height:610px}
  .workspace.full{position:fixed;inset:0;background:var(--bg-surface,#282320);z-index:9999;padding:8px;height:100dvh}
  :global(body:has(.bath .full)){overflow:hidden}
  .visual{display:grid;grid-template-rows:auto minmax(0,1fr) auto;min-height:0;border-radius:20px;overflow:hidden;background:radial-gradient(ellipse at 42% 38%,#746f68,#363432 85%);color:white;padding:10px}
  .viewport{position:relative}
  .host{position:absolute;inset:0 0 42px}
  .bath .host :global(canvas){display:block;touch-action:none!important;cursor:grab}
  .bar{display:flex;flex-wrap:wrap;gap:5px}
  .floating{position:absolute;bottom:0}
  .info{padding:9px 0 0;font-size:13px}
  .controls,section{padding:14px;border:1px solid #99846b66;border-radius:16px;display:flex;flex-direction:column;gap:12px;align-items:stretch}
  .controls{overflow:auto;min-width:0;min-height:0}
  .full .controls{overscroll-behavior:contain}
  .controls>*{flex-shrink:0}
  .bath button,select,input{font-size:13px;font-weight:600;min-height:44px;min-width:44px;border-radius:12px;padding:0 10px;border:1px solid #99846b88;cursor:pointer;touch-action:manipulation}
  select,input,.visual button{color:white;background:#24211ef2}
  .bath button[aria-pressed=true]{background:#ffbb70;color:#251b0e}
  button span{display:block;width:22px;height:22px;border-radius:50%}
  button:disabled{opacity:.45}
  .badge{padding:8px;border-radius:9px;background:#a8977822}
  h3{font-size:18px;font-weight:700}
  [role=alert]{padding:6px;border-left:3px solid orange}
  .bath :global(.studio-size){grid-template-columns:minmax(0,1fr);gap:4px}
  .bath :global(.studio-size > div:first-child){flex-direction:row;align-items:center}
  .bath :global(.studio-size > .relative){gap:5px}
  svg{width:100%;height:340px;background:#292622;border-radius:12px;padding:10px}
  @media(max-width:850px) and (orientation:portrait),(max-width:640px){
    .workspace{height:auto;grid-template-columns:1fr;grid-template-rows:clamp(410px,58svh,600px) auto}
    .workspace.full{grid-template-rows:minmax(0,1fr) 39dvh}
    .controls,.visual{padding:8px}
    .bath button{padding:0 7px;font-size:12px}
  }
  @media(max-height:520px) and (orientation:landscape){
    .workspace.full{grid-template-columns:minmax(0,1fr) 300px;grid-template-rows:minmax(0,1fr)}
  }
</style>
