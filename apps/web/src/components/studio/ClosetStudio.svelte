<script lang="ts">
  import { onMount } from "svelte";
  import { closetDefaults, wardrobeDefaults, wardrobePlan, wardrobeQuote, bypassDefaults, planBypass, MM_PER_INCH, formatMm,
    BAY_KINDS, type BayKind, type Wardrobe, type Shape, type Wall, type MarketStandard } from "@kerfkit/core";
  import { regionStore } from "../../lib/region.svelte";
  import SmartDimensionInput from "./SmartDimensionInput.svelte";
  import StudioLinks from "./StudioLinks.svelte";
  import ClosetView from "./ClosetView.svelte";

  let { doors = false }: { doors?: boolean } = $props();
  const market = $derived(regionStore.marketStandard);
  const unitSystem = $derived(regionStore.unitSystem);
  let project = $state(wardrobeDefaults("us"));
  const p = $derived(project.main);
  let d = $state(bypassDefaults("us"));
  let selected = $state(0);
  let wall = $state<Wall>("Back");
  let perspective = $state(true);
  let revision = $state(0);
  let errors = $state<Record<string, boolean>>({});
  const invalid = $derived(Object.values(errors).some(Boolean));
  const closet = $derived(wardrobePlan(project, market));
  const bypass = $derived(planBypass(d, market));
  const result = $derived(doors ? bypass : closet);
  const opening = $derived(doors ? d : p);
  const other = $derived("/tools/" + (doors ? "closet-planner" : "sliding-closet-door-calculator") +
    "?w=" + opening.width + "&h=" + opening.height);
  const walls = $derived<Wall[]>(project.shape === "U" ? ["Back","Left","Right"] : project.shape === "Straight" ? ["Back"] : ["Back",project.shape === "L left" ? "Left" : "Right"]);
  const bays = $derived(wall === "Back" ? p.bays : wall === "Left" ? project.left : project.right);
  const active = $derived(bays[selected]!);
  const run = $derived(closet.runs?.find(r => r.wall === wall));
  const label = { single: "Single hang", double: "Double hang", shelves: "Shelves", drawers: "Drawers", shoes: "Shoe shelves", baskets: "Baskets" };
  const presets = $derived(market === "us" ? [60, 72, 96, 120].map(v => v * MM_PER_INCH) : [1500, 1800, 2400, 3000]);
  const storage = "rookberry.wardrobes.v1";
  type Prices = Record<string,number>;
  type Save = { name:string; project:Wardrobe; prices:Prices; market:MarketStandard };
  let saved = $state<Save[]>([]);
  let name = $state("");
  let status = $state("");
  let rates = $state<Record<MarketStandard, Prices>>({ us:{}, uk:{}, eu:{} });
  const prices = $derived(rates[market]);
  const quote = $derived(closet.error === null ? wardrobeQuote(closet, prices, market) : null);
  const money = $derived(new Intl.NumberFormat("en-US",{style:"currency",currency:regionStore.config.currency}));
  function save() {
    try {
      const current: Save[] = JSON.parse(localStorage.getItem(storage) ?? "[]");
      const next = [{name:name.trim() || "Closet " + (current.length+1), project:$state.snapshot(project), prices:$state.snapshot(prices), market}, ...current];
      localStorage.setItem(storage, JSON.stringify(next));
      saved=next;
      status="Saved on this device.";
    } catch { status="Local storage unavailable. Download your cuts instead."; }
  }
  function load(item:Save) {
    regionStore.applyRegionPreset(item.market, false);
    project = structuredClone($state.snapshot(item.project));
    rates[item.market] = {...item.prices};
    name=item.name;
    pick("Back",0);
    revision++;
    status="Loaded " + item.name;
  }
  function pick(w:Wall,i:number){wall=w;selected=i;}
  function changeKind(kind:BayKind) {
    if (active.kind === kind) return;
    active.kind = kind;
    active.shelves = kind === "shoes" ? 7 : kind === "drawers" ? 2 : kind === "baskets" ? 3 : 4;
    active.inserts ??= 3;
  }
  function sections(n: number) {
    const next = closetDefaults(market,n).bays;
    if(wall==="Back") p.bays=next;
    else if(wall==="Left") project.left=next;
    else project.right=next;
    selected=0;
  }
  async function pdf() {
    if(invalid || closet.error !== null || !quote) return;
    status="Preparing PDF…";
    try {
      const {downloadWardrobe}=await import("../../lib/wardrobe-pdf");
      if (closet.error !== null || !quote || invalid) return;
      await downloadWardrobe(project, closet, quote, regionStore.config.currency);
      status="PDF ready.";
    } catch {status="Could not create the PDF. Try the CSV download.";}
  }
  function reportInvalid(key: string, value: boolean) { errors[key] = value; }
  function size(mm: number) {
    if (unitSystem === "metric") return Number(mm.toFixed(3)) + " mm";
    const inch = mm / MM_PER_INCH;
    if (unitSystem === "imperial_frac" && Math.abs(inch * 16 - Math.round(inch * 16)) < 1e-7)
      return formatMm(mm, unitSystem, { style: "inches-only" });
    return Number(inch.toFixed(5)) + " in";
  }
  function reset() {
    project = wardrobeDefaults(market);
    d = bypassDefaults(market);
    pick("Back",0);
    name="";status="";
    revision++;
  }
  onMount(() => {
    const params = new URLSearchParams(location.search);
    const region = params.get("region");
    if (!regionStore.initialized || region) regionStore.initFromEnvironment(region === "us" || region === "uk" || region === "eu" ? region : null);
    reset();
    const w = Number(params.get("w")), h = Number(params.get("h"));
    if (w >= 300 && w <= 6000 && h >= 300 && h <= 4000) {
      project.main.width = d.width = w;
      project.main.height = d.height = h;
    }
    try {const entries = JSON.parse(localStorage.getItem(storage) ?? "[]"); if (Array.isArray(entries)) saved=entries;}
    catch {status="Could not access saved plans.";}
  });
  function csv() {
    if (result.error !== null || invalid) return;
    const groups = "groups" in result ? result.groups : [{...result.group, thickness: ""}];
    const rows = groups.flatMap(g => g.parts.map(part => [part.label, part.quantity, part.widthMm, part.heightMm, g.thickness]));
    if (!doors && closet.error === null) {
      closet.runs.forEach(r => r.plan.bays.forEach((b, i) => {
        if (b.rods.length) rows.push([r.wall+" rod section " + (i + 1), b.rods.length, "", b.rodLength,""]);
        if (b.baskets) rows.push([r.wall+" baskets section " + (i + 1), b.baskets, "", "",""]);
      }));
    }
    const data = [["Part","Qty","Width mm","Length mm","Thickness mm"], ...rows].map(row =>
      row.map(cell => '"' + (typeof cell === "number" ? Number(cell.toFixed(5)) : cell) + '"').join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "text/csv" }));
    a.download = (doors ? "sliding-doors" : "closet") + "-cuts-mm.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  type Numeric = Exclude<keyof typeof p, "bays">;
</script>

{#snippet editor()}
  <div class="quick">
    {#if walls.length > 1}
      <div class="choices">{#each walls as w}
        <button type="button" aria-pressed={wall===w} onclick={() => pick(w,0)}>{w} wall</button>
      {/each}</div>
    {/if}
    <div class="choices" role="group" aria-label="Select section">
      {#each bays as bay,i}
        <button type="button" aria-label={"Bay "+(i+1)} aria-pressed={i===selected} onclick={() => pick(wall,i)}>{i+1}</button>
      {/each}
      {#if run}<strong>{size(run.plan.bays[selected]!.width)} clear</strong>{/if}
    </div>
    <div class="types">
      {#each BAY_KINDS as k}
        <button type="button" aria-pressed={active.kind===k} onclick={() => changeKind(k)}>{label[k]}</button>
      {/each}
    </div>
    {#if active.kind === "drawers"}
      <label class="bar">Drawers · {active.inserts}<input type="range" min="1" max="6" aria-label="Drawers" bind:value={active.inserts}/></label>
    {/if}
    {#if !["single","double"].includes(active.kind)}
      <label class="bar">Shelves · {active.shelves}<input type="range" min="0" max="12" aria-label="Interior shelves" bind:value={active.shelves}/></label>
    {/if}
  </div>
{/snippet}

{#snippet field(k: Numeric, title: string, min = 0, max = 250)}
  <SmartDimensionInput label={title} bind:valueMm={p[k]} {unitSystem} {reportInvalid}
    defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} style="inches-only" metricUnit="mm" minMm={min} maxMm={max} />
{/snippet}

<div class="studio-workbench has-plan">
  <StudioLinks plan />
  <section id="dimensions" class="studio-controls space-y-4" aria-label="Closet dimensions">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="font-bold">Finished opening</h2>
      <button type="button" onclick={reset}>Reset example</button>
    </div>
    <p>Measure at several points. Enter the narrowest clear width and shortest height.</p>
    <div class="flex flex-wrap">
      {#each presets as w}
        <button type="button" aria-pressed={Math.abs(opening.width-w)<0.001} onclick={() => { if (doors) d.width = w; else p.width = w; }}>{size(w)}</button>
      {/each}
    </div>
    {#key revision}
      {#if doors}
        <div class="grid grid-cols-2 gap-3">
          {#each ["width", "height", "overlap", "deduction", "sideGap"] as key}
            {@const k = key as "width" | "height" | "overlap" | "deduction" | "sideGap"}
            <SmartDimensionInput label={{width:"Opening width",height:"Opening height",overlap:"Overlap per joint",deduction:"Total track deduction",sideGap:"Gap per jamb"}[k]}
              bind:valueMm={d[k]} {unitSystem} {reportInvalid} defaultBareUnit={unitSystem === "metric" ? "mm" : "in"}
              style="inches-only" metricUnit="mm" minMm={k === "width" || k === "height" ? 300 : 0}
              maxMm={k === "width" ? 6000 : k === "height" ? 4000 : 500} />
          {/each}
        </div>
        <fieldset><legend>Equal panels · two tracks</legend>
          {#each [2,3,4] as count}
            <button type="button" aria-pressed={d.count === count} onclick={() => { d.count = count; d.travel = 0; }}>{count} panels</button>
          {/each}
        </fieldset>
        <p>Use your hardware specifications for overlap and the combined top and bottom deduction. Verify panel thickness, weight, stops and handles separately.</p>
      {:else}
        <fieldset><legend>Floor plan</legend>
          {#each ["Straight","L left","L right","U"] as shape}
            <button type="button" aria-pressed={project.shape===shape} onclick={() => { project.shape = shape as Shape; pick("Back",0); }}>{shape}</button>
          {/each}
        </fieldset>
        <div class="grid grid-cols-2 gap-3">
          {@render field("width", "Opening width", 300, 6000)}
          {@render field("height", "Opening height", 300, 4000)}
          {#if project.shape!=="Straight"}
            <SmartDimensionInput label="Room depth" bind:valueMm={project.length} {unitSystem} {reportInvalid}
              defaultBareUnit={unitSystem==="metric"?"mm":"in"} style="inches-only" metricUnit="mm" minMm={300} maxMm={6000}/>
          {/if}
          {@render field("depth", "Panel depth", 100, 1500)}
          {@render field("thickness", "Stock thickness", 1, 100)}
          {@render field("sideGap", "Gap per side")}
          {@render field("topGap", "Top gap")}
        </div>
        {#if project.shape!=="Straight"}
          <p>Each corner stays empty for one panel depth in both directions. The side walls use the same room depth. Check aisle and drawer travel before ordering.</p>
        {/if}
        <fieldset><legend>{wall} wall · section count</legend>
          {#each [1,2,3,4,5,6] as n}
            <button type="button" aria-pressed={bays.length===n} onclick={() => { if (n !== bays.length) sections(n); }}>{n}</button>
          {/each}
          <p>Changing this count resets only the selected wall.</p>
        </fieldset>
        <div class="space-y-2">
          <h3 class="font-bold">{wall} wall · Bay {selected+1} · {label[active.kind]}</h3>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" checked={!active.width}
            onchange={(e) => active.width = e.currentTarget.checked ? 0 : (run?.plan.bays[selected]?.width ?? 450)} />Auto width · divide remaining space</label>
          {#if active.width}
            <SmartDimensionInput label="Fixed clear width" bind:valueMm={active.width} {unitSystem} {reportInvalid}
              defaultBareUnit={unitSystem === "metric" ? "mm" : "in"} minMm={1} maxMm={6000} style="inches-only" metricUnit="mm" />
          {/if}
        </div>
        <details open={active.kind==="drawers"}>
          <summary>Drawer settings · all walls</summary>
          <div class="grid grid-cols-2 gap-3">
            {@render field("drawerHeight","Height per bay slot",75,500)}
            {@render field("boxDepth","Drawer box depth",60,1500)}
            {@render field("slideGap","Slide gap per side")}
          </div>
          <p>Inset fronts with butt-jointed boxes and applied bottoms. Verify your slide dimensions and room for opening drawers.</p>
        </details>
        <details>
          <summary>Hanging rods · all walls</summary>
          <div class="grid grid-cols-2 gap-3">
            {@render field("socket", "Socket per end")}
            {@render field("drop", "Rod below top panel", 1, 2000)}
            {@render field("spacing", "Rod center spacing", 1, 3000)}
          </div>
        </details>
        <div class="space-y-2">
          <h3 class="font-bold">Saved designs · this browser</h3>
          <input class="field-input w-full p-2" aria-label="Project name" maxlength="60" placeholder="Project name" bind:value={name}/>
          <button type="button" disabled={invalid || !!closet.error} onclick={save}>Save a copy</button>
          {#if saved.length}
            <select class="field-input w-full p-2" aria-label="Load saved design" onchange={e => {
              const item=saved[Number(e.currentTarget.value)]; if(item)load(item);e.currentTarget.value="";
            }}>
              <option value="">Load a design…</option>
              {#each saved as entry, i}<option value={i}>{entry.name} · {entry.project.shape} · {entry.market.toUpperCase()}</option>{/each}
            </select>
          {/if}
          <p role="status">{status}</p>
        </div>
      {/if}
    {/key}
  </section>
  <section id="plan" class="studio-canvas space-y-3 p-4" aria-label="Closet preview">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="font-bold">{doors ? "Bypass door travel" : "Wardrobe layout"}</h2>
      {#if !doors}
        <div><button type="button" aria-pressed={!perspective} onclick={() => perspective=false}>Front view</button>
          <button type="button" aria-pressed={perspective} onclick={() => perspective=true}>3D view</button></div>
      {/if}
    </div>
    {#if invalid || result.error !== null}
      <p role="alert">{invalid ? "Correct the highlighted measurement to update the plan." : result.error}</p>
    {:else if doors && bypass.error === null}
      <svg viewBox={`0 0 ${d.width} ${d.height*1.14}`} role="img" aria-label="Bypass elevation and track plan">
        <rect width={d.width} height={d.height} fill="#40352d" />
        {#each [0,1] as track}
          {#each bypass.panels as leaf, i}
            {#if leaf.track === track}
              <rect x={leaf.x} y={d.deduction/2} width={bypass.width} height={bypass.height} fill={track ? "#d9b286" : "#a87549"} stroke="#4d341e" stroke-width="1.5" vector-effect="non-scaling-stroke" />
              <text x={leaf.x+bypass.width/2} y={d.height/2} text-anchor="middle" font-size={Math.min(bypass.width/6,d.height/10)} fill="#362316">{i+1}</text>
              <rect x={leaf.x} y={d.height*(1.035+0.052*track)} width={bypass.width} height={d.height*0.035}
                fill={track ? "#d9b286" : "#a87549"} stroke="#4d341e" vector-effect="non-scaling-stroke" />
            {/if}
          {/each}
        {/each}
      </svg>
      <p>Front elevation and track view · darker panels run behind lighter ones.</p>
      <input type="range" class="w-full" aria-label="Slide an outer door" min="-100" max="100" bind:value={d.travel} />
      <div class="flex flex-wrap justify-between">
        {#each [-100,0,100] as pos}
          <button type="button" aria-pressed={d.travel === pos} onclick={() => d.travel=pos}>{pos < 0 ? "Open right" : pos > 0 ? "Open left" : "Close"}</button>
        {/each}
      </div>
      <strong class="block">Exposed width · {size(bypass.opening)}</strong>
      <p>Moves one outer leaf while the others stay closed. Travel excludes jamb gaps and stops before another panel on the same track. Hardware may limit travel further.</p>
    {:else if !doors && closet.error === null && run}
      {#if perspective}
        <ClosetView bind:input={project} plan={closet} {wall} {selected} {pick} {editor} fallback={() => perspective=false}/>
      {:else}
        <svg viewBox={`0 0 ${run.input.width} ${p.height}`} role="img" aria-label="Front elevation of selected wall">
          <rect width={run.input.width} height={p.height} fill="#473a31" />
          <g transform={`translate(0 ${p.height}) scale(1 -1)`}>
            <rect x={p.sideGap} width={p.thickness} height={run.plan.height} fill="#cb9561" />
            {#each run.plan.bays as bay, i}
              <rect x={bay.x} width={bay.width} height={run.plan.height} fill={selected === i ? "#926947" : "#68503e"} />
              <rect x={bay.x+bay.width} width={p.thickness} height={run.plan.height} fill="#cb9561" />
              {#each [0,...bay.shelves,run.plan.height-p.thickness] as y}
                <rect x={bay.x} {y} width={bay.width} height={p.thickness} fill="#edcda0" />
              {/each}
              {#each bay.rods as y}
                <line x1={bay.x+p.socket} x2={bay.x+bay.width-p.socket} y1={y} y2={y} stroke="#dde5ea" stroke-width="4" vector-effect="non-scaling-stroke" />
              {/each}
              {#if bay.drawer}
                {#each bay.drawer.marks as m}
                  <rect x={bay.x+bay.drawer.setup.reveal} y={p.thickness+bay.drawer.setup.height-m.end} width={bay.drawer.w} height={bay.drawer.h} fill="#e1af78" stroke="#573820" stroke-width="2"/>
                {/each}
              {/if}
            {/each}
          </g>
        </svg>
        {@render editor()}
      {/if}
      <p>{wall} wall · {run.plan.bays.map(b => size(b.width)).join(" / ")}</p>
    {/if}
    {#if !doors && (invalid || closet.error !== null)}{@render editor()}{/if}
  </section>
  <section id="estimate" class="studio-output space-y-4" aria-live="polite" aria-label="Closet cut list">
    <h2 class="font-bold">Cut list</h2>
    {#if result.error === null && !invalid}
      {#if doors && bypass.error === null}
        <strong>{d.count} panels · {size(bypass.width)} × {size(bypass.height)}</strong>
        <p>Width = ({size(d.width)} − 2 × {size(d.sideGap)} + {d.count-1} × {size(d.overlap)}) ÷ {d.count}</p>
        <p>Height = {size(d.height)} − {size(d.deduction)}</p>
      {:else if !doors && closet.error === null}
        <strong>{closet.pieces} panels · {closet.rods} rods · {closet.drawers} drawers · {closet.baskets} baskets</strong>
        <p>Each wall has shared uprights with a separate base and top in each bay. Clothing, shoes and basket shapes are illustrative. Check all supports and anchoring separately.</p>
        {#each closet.runs as row}
          <details open={row.wall===wall}>
            <summary>{row.wall} wall · {size(row.input.width)}</summary>
            {#each row.plan.bays as bay, i}
              <div class="space-y-1 border-t border-[var(--border-structural)] py-2">
                <strong>Bay {i+1} · {size(bay.width)} clear · {label[bay.kind]}</strong>
                {#if bay.rods.length}
                  <p>{bay.rods.length} × {size(bay.rodLength)} rod · center heights from floor {bay.rods.map(size).join(", ")}</p>
                {:else}
                  {#if bay.drawer}<p>{bay.drawer.marks.length} drawer fronts · {size(bay.drawer.w)} × {size(bay.drawer.h)}</p>{/if}
                  <p>{bay.shelves.length} panels · {size(bay.gap)} clear {bay.drawer ? "above the drawer stack" : "between panels"}</p>
                  {#if bay.shelves.length}<p>Undersides from floor · {bay.shelves.map(size).join(", ")}</p>{/if}
                {/if}
              </div>
            {/each}
          </details>
        {/each}
        {#each closet.groups as group}
          <details>
            <summary>{group.label} · {size(group.thickness)} · {group.href ? group.sheets+" sheets" : "check stock"}</summary>
            {#each group.parts as item}<p>{item.quantity} × {item.label} · {size(item.widthMm)} × {size(item.heightMm)}</p>{/each}
          </details>
          {#if group.href}
            <a class="block font-semibold underline" href={group.href}>Open cut map · {group.label} → {group.sheets} × {group.stock}</a>
          {:else}<p role="alert">A part exceeds available stock. Check the dimensions.</p>{/if}
        {/each}
        {#if quote && closet.fits}
          <details>
            <summary>Material prices · {quote.complete ? "Total" : "Subtotal"} {money.format(quote.total)}</summary>
            <p>Enter unit prices in {regionStore.config.currency}. Empty fields are excluded. Rod stock is billed by length. Hardware kit covers fasteners and supports. Excludes doors, backs, installation and tax.</p>
            {#each quote.lines as line}
              <label class="price">{line.label} × {Number(line.qty.toFixed(3))}
                <input class="field-input" type="number" step="0.01" min="0" placeholder="—" aria-label={line.label}
                  bind:value={prices[line.label]} />
              </label>
            {/each}
          </details>
        {/if}
        <button type="button" onclick={pdf}>Download PDF</button>
        <p role="status">{status}</p>
      {/if}
      {#if doors && bypass.error===null}
        {#each bypass.group.parts as item}
          <p>{item.quantity} × {item.label} · {size(item.widthMm)} × {size(item.heightMm)}</p>
        {/each}
        {#if bypass.group.href}<a class="block font-semibold underline" href={bypass.group.href}>Open cut map · {bypass.group.sheets} × {bypass.group.stock}</a>
        {:else}<p>Check slab stock before ordering.</p>{/if}
      {/if}
      <button type="button" onclick={csv}>Download cuts · CSV (mm)</button>
      <a class="block font-semibold underline" href={other}>{doors ? "Plan the inside" : "Size sliding doors"} for this opening →</a>
      <p>Transfers opening dimensions only. The two cut lists stay separate.</p>
    {:else}
      <p>Check dimensions before cutting.</p>
    {/if}
  </section>
</div>

<style>
  p,fieldset,a { font-size: 0.82rem; line-height: 1.55; }
  legend {font-weight:600}
  .quick {display:grid;gap:6px;min-width:0}
  .choices {display:flex;align-items:center;gap:4px;flex-wrap:wrap}
  .choices strong {font-size:13px;margin-left:auto}
  .quick button {margin:0;padding:6px;font-size:13px}
  .types {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
  .bar,.price {display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:12px;font-size:14px;min-height:44px}
  .bar input {width:100%;accent-color:var(--hot);height:34px}
  .price {grid-template-columns:minmax(0,1fr) 100px;margin:6px 0}
  .price input {padding:8px;width:100%}
  summary {cursor:pointer;font-weight:650;padding:12px 0}
  .quick button[aria-pressed=true] {background:var(--hot);color:#28180c}
  button {min-width:44px;min-height:44px!important; margin:0.22rem 0.18rem 0 0; border:1px solid var(--border-structural); padding:0.6rem; font-size:0.8rem; font-weight:600; border-radius:0.55rem}
  button[aria-pressed="true"],button:hover {background:var(--accent-blueprint);color:var(--accent-blueprint-fg)}
  svg {width:100%;height:clamp(240px,42vh,460px)}
</style>
