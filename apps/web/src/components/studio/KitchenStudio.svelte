<script lang="ts">
  import {onMount} from "svelte";
  import {worktops,type Opening,defaultKitchen,planKitchen,formatMm,generatePanelCutDxf,type Kitchen,type KitchenRow,type KitchenUnit} from "@kerfkit/core";
  import {regionStore} from "../../lib/region.svelte";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import type {createKitchenScene} from "../../lib/kitchen-scene";
  import {Maximize2,Minimize2,RotateCcw,Plus,Minus} from "@lucide/svelte";

  let k=$state(defaultKitchen("us"));
  let selected=$state("Back 1"), finish=$state("#526c63"),inside=$state(false),open=$state(false),full=$state(false);
  let bare=$state(false);
  let host:HTMLDivElement;
  let scene=$state.raw<ReturnType<typeof createKitchenScene>>();
  let failed=$state(false),notice=$state("");
  const market=$derived(regionStore.marketStandard);
  const unitSystem=$derived(regionStore.unitSystem);
  const plan=$derived(planKitchen(k));
  const active=$derived(plan.items.find(m=>m.key===selected)??plan.items[0]!);
  const opening=$derived(active.unit.opening);
  const cutFields=[["width","Cutout width"],["depth","Cutout depth"],["start","From cabinet start"],["back","From wall"]] as const;
  function setOpening(kind:Opening["kind"]|"None"){
    const u=k.rows[active.row][active.index]!;
    if(kind==="None"){bare=false;delete u.opening;return;}
    const width=Math.min(u.width-80,kind==="Sink"?740:kind==="Cooktop"?560:300);
    const depth=Math.min(k.depth-110,kind==="Sink"?420:kind==="Cooktop"?490:240);
    u.opening={kind,width,depth,start:(u.width-width)/2,back:Math.min(k.depth-depth-35,kind==="Sink"?100:65)};
    inside=false;bare=false;
  }
  const rows=$derived((["Back","Upper","Left","Right"] as const).filter(n=>n==="Left"?plan.left:n==="Right"?plan.right:true));
  const area=(v:number)=>unitSystem==="metric"?v.toFixed(3)+" m²":(v/.09290304).toFixed(2)+" sq ft";
  const fmt=(n:number)=>formatMm(n,unitSystem,{style:"inches-only",metricUnit:"mm"});
  const topFields=[["top","Top thickness",12,80],["overhang","Back run overhang",20,160],["returnOverhang","Return overhang",20,160],["stock","Stock length",1200,5200],["stockDepth","Stock depth",450,2200]] as const;
  const dimensions=[
    ["height","Base height",700,1050],["depth","Base depth",450,720],["upperHeight","Upper height",320,1200],
    ["gap","Above counter",300,900],["corner","Blind corner width",950,1350],

    ["kerf","Saw kerf",0,10]
  ] as const;
  function pick(key:string){selected=key;open=false;if(key.startsWith("Upper"))bare=false;}
  function example(){
    if(!confirm("Replace the current layout with a sink and cooktop example? Your saved layout will stay available."))return;
    k=defaultKitchen(market);
    const sink=k.rows.Back[1]!,cook=k.rows.Left[0]!;
    sink.opening={kind:"Sink",width:740,depth:420,start:(sink.width-740)/2,back:100};
    cook.opening={kind:"Cooktop",width:520,depth:470,start:(cook.width-520)/2,back:65};
    k.material="Granite";k.top=30;finish="#ece6d8";
    pick("Back 2");inside=bare=false;scene?.view("home");
  }
  function add(row:KitchenRow){
    const units=k.rows[row];
    if(units.length>=7)return;
    const free=plan.span-k.rows.Upper.reduce((a,b)=>a+b.width,0);
    units.push({width:row==="Upper"&&free>=300?Math.min(900,free):k.market==="us"?609.6:600,shelves:row==="Upper"?2:1,face:"Pair"});
    pick(row+" "+units.length);
  }
  function move(delta:number){
    const {index,row}=active;
    const units=k.rows[row];
    const [item]=units.splice(index,1);
    units.splice(index+delta,0,item!);
    pick(row+" "+(index+delta+1));
  }
  function remove(){
    const {index,row}=active;
    k.rows[row].splice(index,1);
    pick(row==="Upper"&&!k.rows.Upper.length?"Back 1":row+" "+Math.min(index+1,k.rows[row].length));
  }
  function save(load=false){
    try{
      const key="kitchen-v1-"+market;
      if(load){
        const copy=localStorage.getItem(key);
        if(!copy){notice="No saved layout for this market.";return;}
        const data=JSON.parse(copy);
        planKitchen(data.k);
        k=data.k;finish=data.finish;pick("Back 1");
      }else localStorage.setItem(key,JSON.stringify({k,finish}));
      notice=load?"Restored saved layout.":"Saved in this browser. Saving again replaces this layout.";
    }catch{notice="Browser storage unavailable.";}
  }
  function download(name:string,data:string){
    const link=document.createElement("a");
    link.download=name;link.href=URL.createObjectURL(new Blob([data],{type:name.endsWith("csv")?"text/csv":"application/dxf"}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000);
  }
  let busy=$state(false);
  async function pdf(){
    busy=true;
    try{
      const {kitchenPdf}=await import("../../lib/kitchen-pdf");
      if(!plan.problems.length) await kitchenPdf(k,plan);
    }catch{notice="PDF unavailable. Check your connection and retry.";}
    finally{busy=false;}
  }
  function csv(){
    const clean=(v:string|number|boolean)=>typeof v==="number"?Number(v.toFixed(3)):v;
    const lines=["Stock,Thickness mm,Sheet,Part,X mm,Y mm,Cut width mm,Cut length mm,Rotated,Material,Openings (type | along mm | from wall mm | width mm | depth mm)"];
    for(const g of plan.groups)g.layout.sheets.forEach((s,i)=>{
      for(const p of s.placements) lines.push([g.name,g.thickness,i+1,p.label,p.xMm,p.yMm,p.widthMm,p.heightMm,p.rotated,g.name==="Counters"?plan.material:"",plan.holes.filter(h=>h.partId===p.partId).map(h=>[h.kind,h.along,h.back,h.width,h.depth].map(clean).join(" | ")).join(" / ")].map(clean).join(","));
    });
    download("kitchen-cuts.csv",lines.join("\n"));
  }
  $effect(()=>{if(k.market!==market) {k=defaultKitchen(market);pick("Back 1");notice="Market defaults loaded.";}});
  $effect(()=>scene?.update({k,plan,selected:active.key,finish,inside,open,bare:bare&&!!plan.holes.length}));
  onMount(()=>{
    const region=new URLSearchParams(location.search).get("region");
    if(!regionStore.initialized||region)regionStore.initFromEnvironment(region==="us"||region==="uk"||region==="eu"?region:null);
    let disposed=false;
    import("../../lib/kitchen-scene").then(mod=>{if(!disposed)scene=mod.createKitchenScene(host,pick);}).catch(()=>failed=true);
    return ()=>{disposed=true;scene?.dispose();};
  });
</script>
<svelte:window onkeydown={e=>{if(e.key==="Escape")full=false;}}/>
<div class="kitchen">
  <div class="workspace" class:full>
    <div class="viewer">
      <div class="host" bind:this={host}></div>
      {#if failed}<p class="fallback">3D unavailable. Use the cabinet list and cutting diagrams below.</p>{/if}
      <div class="angles">
        <button onclick={()=>scene?.view("home")} aria-label="Reset camera"><RotateCcw size={17}/></button>
        <button onclick={()=>scene?.view("top")}>Top</button>
        <button onclick={()=>scene?.view("front")}>Front</button>
      </div>
      <div class="zoom">
        <button aria-label={full?"Exit full screen":"Full screen"} onclick={()=>full=!full}>{#if full}<Minimize2 size={18}/>{:else}<Maximize2 size={18}/>{/if}</button>
        <button aria-label="Zoom in" onclick={()=>scene?.view("in")}><Plus size={18}/></button>
        <button aria-label="Zoom out" onclick={()=>scene?.view("out")}><Minus size={18}/></button>
      </div>
      <div class="tools">
        {#each [["#526c63","Sage"],["#ece6d8","Linen"],["#323d49","Slate"],["#ae7551","Clay"]] as sw}
          <button aria-label={sw[1]} aria-pressed={finish===sw[0]} onclick={()=>finish=sw[0]!}><span style:background={sw[0]}></span></button>
        {/each}
        <button aria-pressed={inside} onclick={()=>{inside=!inside;bare=false;}}>Inside</button>
      </div>
    </div>
    <div class="controls">
      <p class="hint">Select a base cabinet to add a sink, cooktop or custom opening.</p>
      <div class="bar">
        {#each ["Straight","L left","L right","U"] as shape}
          <button aria-pressed={k.shape===shape} onclick={()=>{k.shape=shape as Kitchen["shape"];pick("Back 1");}}>{shape}</button>
        {/each}
      </div>
      {#if plan.holes.length}
        <button aria-pressed={bare} onclick={()=>{inside=false;bare=!bare;scene?.view(bare?"top":"home");}}>{bare?"Show fixtures":"View cutouts"}</button>
      {/if}
      <strong>{active.key} · {fmt(active.unit.width)}</strong>
      <div class="bar">
        {#each plan.items as m}
          <button aria-label={m.key} aria-pressed={m.key===active.key} onclick={()=>pick(m.key)}>{m.blind?"C"+m.blind[0]:m.row.charAt(0)+(m.index+1)}</button>
        {/each}
      </div>
      {#if active.blind}
        <SmartDimensionInput label="Blind corner width" valueMm={k.corner} onchange={v=>k.corner=v} {unitSystem} defaultBareUnit={unitSystem==="metric"?"mm":"in"} style="inches-only" metricUnit="mm" minMm={950} maxMm={1350}/>
        <p>Shared corner width. Fixed blind, return filler and one door · {fmt(active.door)}.</p>
      {:else}
        {#key active.key}
          <SmartDimensionInput label="Cabinet width" valueMm={active.unit.width} onchange={v=>k.rows[active.row][active.index]!.width=v} {unitSystem} defaultBareUnit={unitSystem==="metric"?"mm":"in"} style="inches-only" metricUnit="mm" minMm={300} maxMm={1200}/>
        {/key}
        <div class="bar">
          {#each ["Open","Single","Pair","Sliding"] as face}
            <button aria-pressed={active.unit.face===face} onclick={()=>{k.rows[active.row][active.index]!.face=face as KitchenUnit["face"];open=false;inside=false;}}>{face}</button>
          {/each}
        </div>
        {#if active.row!=="Upper"}
          <div class="bar" role="group" aria-label="Worktop opening">
            {#each ["None","Sink","Cooktop","Custom"] as kind}
              <button aria-pressed={(opening?.kind??"None")===kind} onclick={()=>setOpening(kind as Opening["kind"]|"None")}>{kind}</button>
            {/each}
          </div>
          {#if opening}
            {#each plan.problems.filter(p=>p.startsWith(active.key+" /")) as issue}<p role="alert">{issue}</p>{/each}
            {#key active.key+opening.kind}
              {#each cutFields as field}
                <SmartDimensionInput label={field[1]} valueMm={opening[field[0]]} onchange={v=>k.rows[active.row][active.index]!.opening![field[0]]=v} {unitSystem} defaultBareUnit={unitSystem==="metric"?"mm":"in"} style="inches-only" metricUnit="mm" minMm={field[0]==="width"||field[0]==="depth"?80:0} maxMm={1200}/>
              {/each}
            {/key}
            <button onclick={()=>k.rows[active.row][active.index]!.opening!.start=Math.max(0,(active.unit.width-opening!.width)/2)}>Center opening</button>
            <p>Measure from {active.row==="Back"?"the cabinet’s left edge":"the cabinet end nearest the back wall"}. No shelves, two vertical top rails. Use your appliance template.</p>
          {/if}
        {/if}
        <div class="bar">
          <label>Shelves <select disabled={!!opening} value={active.unit.shelves} onchange={e=>k.rows[active.row][active.index]!.shelves=Number(e.currentTarget.value)}>{#each [0,1,2,3,4,5] as n}<option value={n}>{n}</option>{/each}</select></label>
          <button disabled={active.index===0} onclick={()=>move(-1)}>Earlier</button>
          <button disabled={active.index===k.rows[active.row].length-1} onclick={()=>move(1)}>Later</button>
          <button disabled={active.row!=="Upper"&&k.rows[active.row].length===1} onclick={remove}>Remove</button>
        </div>
      {/if}
      {#if active.count}<button onclick={()=>{inside=false;open=!open;}}>{open&&!inside?"Close fronts":"Open fronts"}</button>{/if}
      <div class="bar">
        {#each rows as row}<button disabled={k.rows[row].length>=7} onclick={()=>add(row)}>+ {row}</button>{/each}
      </div>
      {#each plan.problems as problem}<p role="alert">{problem}</p>{/each}
    </div>
  </div>
  <div class="summary">
    <strong>{plan.items.length} cabinets · {plan.pieces} cuts</strong>
    <span>Overall {fmt(plan.width)} × {fmt(Math.max(plan.length,plan.topDepth))} · {fmt(plan.totalHeight)} high</span>
    <button onclick={example}>Sink + cooktop example</button>
    <button onclick={()=>save()}>Save layout</button><button onclick={()=>save(true)}>Restore</button>
    <span role="status">{notice}</span>
  </div>
  <details>
    <summary>Cabinet dimensions, countertops &amp; saw kerf</summary>
    <div class="fields">
      {#each dimensions as dim}
        <SmartDimensionInput label={dim[1]} valueMm={k[dim[0]]} onchange={v=>k[dim[0]]=v} {unitSystem} defaultBareUnit={unitSystem==="metric"?"mm":"in"} style="inches-only" metricUnit="mm" minMm={dim[2]} maxMm={dim[3]}/>
      {/each}
    </div>
    <p>Upper cabinets start above the straight back run. Returns keep their settings when hidden. The size shown is the space required, without extra wall clearances.</p>
  </details>
  <section>
    <h3>Countertops · {plan.material}</h3>
    <div class="bar">
      {#each Object.entries(worktops) as [name,sw]}
        <button aria-pressed={plan.material===name} onclick={()=>{k.material=name as keyof typeof worktops;k.top=sw.thickness;}}>
          <span style={"display:inline-block;width:16px;height:16px;margin-right:6px;border-radius:50%;background:#"+sw.color.toString(16).padStart(6,"0")}></span>{name}
        </button>
      {/each}
    </div>
    <p>Choosing a finish loads an editable example thickness. Lengths follow the cabinets. Depth equals case depth plus overhang.</p>
    <div class="fields">
      {#each topFields as dim}
        <SmartDimensionInput label={dim[1]} valueMm={k[dim[0]]??(dim[0]==="stockDepth"?plan.stockDepth:k.overhang)} onchange={v=>k[dim[0]]=v} {unitSystem} defaultBareUnit={unitSystem==="metric"?"mm":"in"} style="inches-only" metricUnit="mm" minMm={dim[2]} maxMm={dim[3]}/>
      {/each}
    </div>
    <button onclick={()=>{delete k.stockDepth;delete k.returnOverhang;}}>Match depths to back run</button>
    <p>Before cutouts {area(plan.gross)} · {plan.problems.length?"Check dimensions": "Net "+area(plan.net)} · Buy full blanks.</p>
    <h3>Countertop seams</h3>
    {#each plan.tops as top}
      <p>{top.key} · {fmt(top.length)} × {fmt(top.depth)} · starts {fmt(top.x)} from {top.row==="Back"?"left":"back"} wall</p>
    {/each}
    {#each plan.holes as hole}
      <p>{hole.partId} · {hole.module} · {hole.kind} {fmt(hole.width)} × {fmt(hole.depth)} · {fmt(hole.along)} from piece start · {fmt(hole.back)} from wall</p>
    {/each}
    <p>Square butt joints and rectangular openings only. Verify corner radii, supports, edge margins, ventilation, plumbing and appliance clearances with the supplier before fabrication.</p>
    <h3>Hardware estimate</h3>
    <p>{plan.hardware.hinges} hinges · {plan.hardware.pulls} pulls · {plan.hardware.pins} pins · {plan.hardware.tracks} bypass kits</p>
    <p>Check sliding kit deductions (25 mm overlap, 12 mm total height allowance), blind access, fasteners, wall support and door swing before cutting.</p>
  </section>
  <section>
    <h3>Combined cutting plan</h3>
    <p>Select a cabinet above to locate its parts in amber. Dimensions and coordinates in the CSV refer to the sheet orientation.</p>
    <button disabled={busy||!!plan.problems.length} onclick={pdf}>{busy?"Preparing...":"Kitchen PDF"}</button>
    <button disabled={!!plan.problems.length} onclick={csv}>Download all cuts CSV</button>
    {#each plan.groups as g}
      <details open={g.name==="Case"}>
        <summary>{g.name} · {fmt(g.thickness)} · {g.layout.totalSheets} × {fmt(g.layout.input.stockWidthMm)} × {fmt(g.layout.input.stockHeightMm)}</summary>
        <button disabled={!!plan.problems.length} onclick={()=>download(g.name+".dxf",generatePanelCutDxf(g.layout,{units:"mm",includeLabels:true,includeOffcuts:true,openings:g.name==="Counters"?plan.holes:[]}))}>DXF · {g.name}</button>
        <div class="maps">
          {#each g.layout.sheets as s,i}
            <div>
              <strong>Sheet {i+1} · {s.wastePercent.toFixed(1)}% waste</strong>
              <svg role="img" aria-label={g.name+" sheet "+(i+1)} viewBox={"0 0 "+g.layout.input.stockHeightMm+" "+g.layout.input.stockWidthMm}>
                {#each s.placements as part,j}
                  <rect x={part.yMm} y={part.xMm} width={part.heightMm} height={part.widthMm} stroke="#292421" stroke-width="3" fill={part.label.startsWith(active.key+" /")?"#ffae53":"#c3baae"}/>
                  {#each plan.holes.filter(h=>h.partId===part.partId&&h.valid) as hole}
                    <rect x={part.yMm+hole.along} y={part.xMm+hole.back} width={hole.width} height={hole.depth} fill="#82afba" stroke="#154453" stroke-width="4"/>
                  {/each}
                  <text x={part.yMm+part.heightMm/2} y={part.xMm+part.widthMm/2} dominant-baseline="middle" text-anchor="middle" font-size={Math.min(84,part.widthMm*.7,part.heightMm*.45)} fill="#231f1a">{j+1}</text>
                {/each}
              </svg>
              <details><summary>Parts ({s.placements.length})</summary>
                {#each s.placements as part,j}<p>{j+1}. {part.label} · {fmt(part.widthMm)} × {fmt(part.heightMm)} {part.rotated?"↻":""}</p>{/each}
              </details>
            </div>
          {/each}
        </div>
      </details>
    {/each}
  </section>
</div>
<style>
  .kitchen{font-size:14px;line-height:1.55;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
  .workspace{display:grid;grid-template-columns:minmax(0,1fr) clamp(345px,33%,420px);gap:12px}
  .workspace.full{position:fixed;inset:0;z-index:9999;background:#221f1c;color:white;padding:10px}
  :global(body:has(.workspace.full)){overflow:hidden}
  .viewer{position:relative;min-height:0;border-radius:20px;overflow:hidden;background:radial-gradient(ellipse at 42% 38%,#736d63,#373532 85%)}
  .host{position:absolute;inset:48px 0}
  .host :global(canvas){display:block;touch-action:none!important;cursor:grab}
  .fallback{margin:90px 20px;color:white}
  .bar,.angles,.tools,.zoom,.summary{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
  .angles,.tools,.zoom{position:absolute;top:8px;left:8px;gap:4px}
  .zoom{left:auto;right:8px;flex-direction:column}
  .tools{top:auto;bottom:8px}
  .kitchen button,select{min-width:44px;min-height:44px;padding:0 10px;border:1px solid #94847470;border-radius:12px;font-size:13px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation}
  .viewer button,select{background:#24211ef5;color:#fff}
  button:disabled{opacity:.42}
  .kitchen button[aria-pressed=true]{background:#ffbb70;color:#251b0e}
  .tools span{height:23px;width:23px;border-radius:50%;box-shadow:0 0 0 1px #fff5}
  .controls,section,.summary,.kitchen>details{border-radius:18px;border:1px solid #97847055;padding:14px}
  .hint{font-size:12px;margin:0}
  .controls{display:flex;flex-direction:column;gap:10px;overflow:auto;max-height:650px;min-width:0;min-height:0}
  .full .controls{max-height:none;overscroll-behavior:contain}
  .summary{gap:12px}
  strong,h3{font-weight:700}
  h3{font-size:19px}
  p{margin:8px 0}
  [role=alert]{border-left:3px solid #ec994c;padding-left:9px}
  summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:600}
  .fields,.maps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,305px),1fr));gap:16px;margin:12px 0}
  .kitchen :global(.studio-size){grid-template-columns:minmax(0,1fr);gap:5px}
  .kitchen :global(.studio-size > div:first-child){flex-direction:row;align-items:center}
  .kitchen :global(.studio-size > .relative){gap:5px}
  .maps svg{width:100%;margin-top:5px;background:#302d29;border-radius:10px;padding:6px}
  @media(max-width:850px) and (orientation:portrait),(max-width:640px){
    .workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:clamp(345px,52svh,560px) auto}
    .full.workspace{grid-template-rows:minmax(0,1fr) 42dvh}
    .controls{padding:10px;max-height:none}
    .kitchen button{padding:0 8px}
  }
  @media(max-height:520px) and (orientation:landscape){
    .workspace.full{grid-template-columns:minmax(0,1fr) 285px;grid-template-rows:minmax(0,1fr)}
  }
</style>
