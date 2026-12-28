<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { formatMm, type UnitSystem } from "@kerfkit/core";
  import type { FloorCutawayPiece } from "./FloorCutaway3D.svelte";

  type Piece = FloorCutawayPiece & { rowIndex?: number };
  let {
    pieces, length, width, units, wood = false, vertical = false, angled = false,
    gap = 0, notchLength = 0, notchWidth = 0, truncated = false,
  }: {
    pieces: Piece[];
    length: number;
    width: number;
    units: UnitSystem;
    wood?: boolean;
    vertical?: boolean;
    angled?: boolean;
    gap?: number;
    notchLength?: number;
    notchWidth?: number;
    truncated?: boolean;
  } = $props();

  const uid = $props.id();
  const right = $derived(length - gap);
  const bottom = $derived(width - gap);
  const outline = $derived(`M${gap} ${gap} H${right} V${bottom - notchWidth} H${right - notchLength} V${bottom} H${gap}Z`);
  const scale = $derived(Math.max(length, width) / 500);
  const rows = $derived.by(() => {
    const groups: Piece[][] = [];
    if (!angled && !truncated) {
      for (const piece of pieces) {
        if (piece.rowIndex !== undefined) (groups[piece.rowIndex] ??= []).push(piece);
      }
    }
    return groups;
  });
  let selected = $state(0);
  const index = $derived(Math.max(0, Math.min(selected, rows.length - 1)));
  const row = $derived(rows[index]);
  const first = $derived(row?.[0]);
  const last = $derived(row?.at(-1));
  const narrowest = $derived.by(() => {
    let best = Infinity, at = 0;
    rows.forEach((group, i) => {
      for (const piece of group) {
        const edge = Math.min(piece.lengthMm, piece.widthMm);
        if (edge < best) { best = edge; at = i; }
      }
    });
    return at;
  });
  const dim = (mm: number) => formatMm(mm, units, { style: "inches-only", metricUnit: "mm" });
  const shades = $derived(wood
    ? ["#c59c6d", "#d9b786", "#cfa77a", "#e0bc8d", "#cca071"]
    : ["#a9c1c6", "#b9d1d2", "#a9c4c9", "#c0d3d4", "#b5cbce"]);
  const label = $derived(wood ? "Flooring plank layout preview" : angled ? "45-degree diagonal tile layout" : "2D tile grid layout");
  function chooseRow(event: PointerEvent) {
    const id = (event.target as Element).closest("[data-row]")?.getAttribute("data-row");
    if (id && rows[Number(id)]) selected = Number(id);
  }
</script>

<div class="drawing">
  <div class="key">
    <span><i style:background={shades[1]}></i>Whole</span>
    <span><i class="cut"></i>Cut</span>
    <strong>{formatMm(length, units)} × {formatMm(width, units)}</strong>
  </div>
  <svg
    role="img" aria-label={label}
    viewBox={`${-5 * scale} ${-5 * scale} ${length + 10 * scale} ${width + 10 * scale}`}
    class:selectable={!!row}
    onpointerup={chooseRow}
  >
    <defs>
      <clipPath id={uid + "-room"}><path d={outline} /></clipPath>
      <pattern id={uid + "-saw"} patternUnits="userSpaceOnUse" width={9 * scale} height={9 * scale} patternTransform="rotate(35)">
        <rect width={9 * scale} height={9 * scale} fill="#ffc083" />
        <path d={`M0 0 V${9 * scale}`} stroke="#a44f24" stroke-width={1.6 * scale} />
      </pattern>
      <pattern id={uid + "-grain"} patternUnits="userSpaceOnUse" width="370" height="49">
        <path d="M0 12 Q67 4 120 12 T240 12 T370 12 M0 22 C120 13 194 43 370 22 M0 44 Q130 33 370 44" fill="none" stroke="#674427" stroke-opacity=".22" stroke-width="2" />
      </pattern>
    </defs>
    <path d={outline} fill="var(--border-structural)" stroke="var(--text-secondary)" stroke-width={2 * scale} />
    <g clip-path={`url(#${uid}-room)`}>
      {#each pieces as p, i}
        {@const active = !!row && p.rowIndex === index}
        <g transform={`translate(${p.cxMm} ${p.cyMm}) rotate(${p.rotationRad * 180 / Math.PI})`} data-row={p.rowIndex}>
          <rect x={-p.lengthMm / 2} y={-p.widthMm / 2} width={p.lengthMm} height={p.widthMm}
            fill={p.whole ? shades[(i * 3 + Math.floor(i / 7)) % shades.length] : `url(#${uid}-saw)`}
            stroke="#2b3539" stroke-width={scale} />
          {#if p.whole && wood}
            <rect x={-p.lengthMm / 2} y={-p.widthMm / 2} width={p.lengthMm} height={p.widthMm} fill={`url(#${uid}-grain)`} />
          {/if}
          {#if active}
            <rect x={-p.lengthMm / 2} y={-p.widthMm / 2} width={p.lengthMm} height={p.widthMm}
              fill="#fff" fill-opacity=".29" stroke="#103747" stroke-width={3.5 * scale} />
          {/if}
          {#if row}<title>Row {(p.rowIndex ?? 0) + 1} · {dim(p.lengthMm)} × {dim(p.widthMm)}</title>{/if}
        </g>
      {/each}
      {#if first}
        {@const center = vertical ? first.cxMm : first.cyMm}
        <path d={vertical ? `M${center} 0v${bottom}` : `M0 ${center}h${right}`}
          stroke="#123c49" stroke-dasharray={`${6*scale} ${4*scale}`} stroke-width={2 * scale} pointer-events="none" />
      {/if}
    </g>
  </svg>
  {#if truncated}
    <p>Partial view of {pieces.length} pieces. The order estimate uses the full room.</p>
  {:else if first && last}
    <div class="pick">
      <button type="button" aria-label="Previous row" disabled={index === 0} onclick={() => selected = index - 1}><ChevronLeft size={17} /></button>
      <strong>Row {index + 1} / {rows.length}</strong>
      <button type="button" aria-label="Next row" disabled={index === rows.length - 1} onclick={() => selected = index + 1}><ChevronRight size={17} /></button>
      <button type="button" class="jump" onclick={() => selected = narrowest}>Narrowest</button>
    </div>
    <input type="range" min="1" max={rows.length} step="1" value={index + 1} aria-label="Inspect row"
      disabled={rows.length === 1} oninput={(e) => selected = e.currentTarget.valueAsNumber - 1} />
    <dl aria-live="polite">
      <div><dt>{vertical ? "Top" : "Left"} piece</dt><dd>{dim(first.lengthMm)}</dd></div>
      <div><dt>{vertical ? "Bottom" : "Right"} piece</dt><dd>{first === last ? "Same piece" : dim(last.lengthMm)}</dd></div>
      <div><dt>Row width</dt><dd>{dim(first.widthMm)}</dd></div>
    </dl>
    <p>Tap a row or use the slider. {row?.length} {row?.length === 1 ? "piece" : "pieces"} in this row.{notchWidth ? " Dimensions show the bounds before corner notching." : ""}</p>
  {:else}
    <p>Angled pieces are clipped at the perimeter. Verify cuts on site.</p>
  {/if}
</div>

<style>
  .drawing { color:var(--text-primary); font-size:14px; container-type:inline-size }
  .key,.key span,.pick { display:flex; align-items:center; flex-wrap:wrap; gap:10px }
  .key span { gap:5px }
  .key strong,.jump { margin-left:auto }
  i { width:14px; height:14px; border-radius:3px; border:1px solid #0003 }
  .cut { background:repeating-linear-gradient(120deg,#ffc083 0 4px,#c2733f 4px 5px) }
  .drawing > svg { display:block; width:100%; height:auto; margin:14px auto; filter:drop-shadow(0 4px 6px #0001) }
  .selectable { cursor:crosshair }
  .pick { gap:6px; border-top:1px solid var(--border-structural); padding-top:12px }
  button { display:inline-grid; place-items:center; border-radius:9px; border:1px solid var(--border-structural); min-width:40px; min-height:40px; background:var(--bg-surface) }
  button:disabled { opacity:.45 }
  button:enabled:hover { border-color:var(--accent-brass) }
  .jump { padding-inline:10px; font-size:13px }
  input { width:100%; margin-block:5px; min-height:28px; accent-color:var(--hot) }
  dl { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px }
  dl div + div { border-left:1px solid var(--border-structural); padding-left:10px }
  dt,p { font-size:13px; color:var(--text-secondary) }
  dd { font-weight:650; font-size:clamp(15px,4cqw,20px); font-variant-numeric:tabular-nums }
  p { margin-top:8px }
  @container (max-width:290px) { .jump { flex:1 } .key strong { width:100% } }
</style>
