import type { MarketStandard } from "../types/region";
import { MM_PER_INCH } from "../units/dimension";
import { frontDefaults, planFronts, frontSheetGroup } from "./cabinet-fronts";
import type { PanelCutPartInput } from "../layouts/panel-cut";

export const BAY_KINDS = ["shelves", "single", "double", "drawers", "shoes", "baskets"] as const;
export type BayKind = typeof BAY_KINDS[number];
export type ClosetBay = { kind: BayKind; shelves: number; width: number; inserts?: number };
export function closetDefaults(market: MarketStandard, count = 3) {
  const size = (inch: number, mm: number) => market === "us" ? inch * MM_PER_INCH : mm;
  const bays: ClosetBay[] = Array.from({ length: count }, (_, i) => ({
    kind: i === 0 ? "double" : i % 2 ? "shelves" : "single", shelves: 4, width: 0,
  }));
  return {
    width: size(24 * count, 600 * count), height: size(84, 2100), depth: size(20, 500),
    thickness: size(0.75, 18), sideGap: size(0.5, 12), topGap: size(1, 25),
    socket: size(0.25, 6), drop: size(3, 75), spacing: size(38, 950),
    drawerHeight: size(8, 200), slideGap: size(0.5, 12.5), boxDepth: size(18, 450),
    bays,
  };
}
export type ClosetInput = ReturnType<typeof closetDefaults>;

export function planCloset(p: ClosetInput, market: MarketStandard) {
  const n = p.bays.length;
  if (n < 1 || n > 6 || [p.width, p.height, p.depth, p.thickness, p.sideGap, p.topGap, p.socket, p.drop, p.spacing, p.drawerHeight, p.slideGap, p.boxDepth]
    .some(x => !Number.isFinite(x) || x < 0) || p.thickness < 1 || p.depth < 1 ||
    p.bays.some(b => !Number.isInteger(b.shelves) || b.shelves < 0 || b.shelves > 12 ||
      !Number.isFinite(b.width) || b.width < 0 || !BAY_KINDS.includes(b.kind) || (b.inserts !== undefined && (!Number.isInteger(b.inserts) || b.inserts < 1 || b.inserts > 6))))
    return { error: "Check section dimensions and shelf counts." } as const;

  const t = p.thickness;
  const height = p.height - p.topGap;
  const inner = height - 2 * t;
  const clear = p.width - 2 * p.sideGap - (n + 1) * t;
  const fixed = p.bays.reduce((sum, b) => sum + b.width, 0);
  const auto = p.bays.filter(b => !b.width).length;
  if (inner < 1 || clear < 1 || (auto ? clear - fixed < auto : Math.abs(clear - fixed) > 1e-6))
    return { error: "Leave enough room for panels and gaps. Set one or more section widths to Auto." } as const;

  const panels: PanelCutPartInput[] = [
    { id: "uprights", label: "Upright", widthMm: p.depth, heightMm: height, quantity: n + 1, canRotate: false },
  ];
  const walls: PanelCutPartInput[] = [];
  const bottoms: PanelCutPartInput[] = [];
  let x = p.sideGap + t;
  const bays = [];
  for (const [i, b] of p.bays.entries()) {
    const width = b.width || (clear - fixed) / auto;
    const hang = b.kind === "single" || b.kind === "double";
    const count = hang ? 0 : b.shelves;
    const drawers = b.kind === "drawers" ? b.inserts ?? 3 : 0;
    const stack = drawers ? drawers * p.drawerHeight : 0;
    const offset = drawers ? stack + t : 0;
    const gap = (inner - offset - count * t) / (count + 1);
    const rods = hang ? [height - t - p.drop] : [];
    if (b.kind === "double") rods.push(rods[0]! - p.spacing);
    if (gap < 1 || width < 1 || (rods.length && (width <= 2 * p.socket || p.drop <= 0 ||
        rods.some(y => y <= t) || (rods.length === 2 && !p.spacing))))
      return { error: `Section ${i+1} cannot fit. Check shelf count, rod spacing and socket allowances.` } as const;
    const shelves = Array.from({ length: count }, (_, j) => offset + (j + 1) * (t + gap));
    const baskets = b.kind === "baskets" ? count + 1 : 0;
    if (baskets && (gap < 100 || width < 100 || p.depth < 120))
      return { error: `Section ${i+1} is too small for basket inserts.` } as const;
    let drawer = null;
    if (drawers) {
      const setup = { ...frontDefaults("drawer", market), width, height: stack, count: drawers, clearance: p.slideGap,
        depth: p.depth - t, boxDepth: p.boxDepth };
      const cuts = planFronts(setup, market);
      if (cuts.error || !cuts.box || width <= 2 * setup.reveal)
        return { error: `Section ${i+1}: check drawer height, slide gap and box depth behind the inset front.` } as const;
      const groups = [panels, walls, bottoms];
      cuts.groups.forEach((g, j) => g.parts.forEach(part => groups[j]!.push({
        ...part, id: part.id + "-" + i, label: `Bay ${i+1} ${part.label}`,
      })));
      drawer = { setup, box: cuts.box, w: cuts.w, h: cuts.h, marks: cuts.marks };
      shelves.unshift(stack + t);
    }
    bays.push({ x, width, gap, shelves, rods, drawer, baskets, kind: b.kind, rodLength: rods.length ? width - 2 * p.socket : 0 });
    panels.push({ id: "bay-" + (i + 1), label: `Bay ${i+1} top, base and shelves`,
      widthMm: p.depth, heightMm: width, quantity: shelves.length + 2, canRotate: false });
    x += width + t;
  }
  return { error: null, height, inner, bays, walls, bottoms,
    totalRod: bays.reduce((sum, b) => sum + b.rodLength * b.rods.length, 0),
    rods: bays.reduce((sum, b) => sum + b.rods.length, 0),
    group: frontSheetGroup("Closet panels", panels, market) } as const;
}

export function bypassDefaults(market: MarketStandard) {
  const size = (inch: number, mm: number) => market === "us" ? inch * MM_PER_INCH : mm;
  return { width: size(72, 1800), height: size(84, 2100), count: 2,
    overlap: size(1, 25), deduction: size(1.5, 38), sideGap: 0, travel: 0 };
}
export type BypassInput = ReturnType<typeof bypassDefaults>;

export function planBypass(p: BypassInput, market: MarketStandard) {
  const n = p.count;
  if (!Number.isInteger(n) || n < 2 || n > 4 || Object.values(p).some(x => !Number.isFinite(x)) ||
      p.overlap < 0 || p.deduction < 0 || p.sideGap < 0 || Math.abs(p.travel) > 100)
    return { error: "Check the number of panels and the hardware allowances." } as const;
  const span = p.width - 2 * p.sideGap;
  const height = p.height - p.deduction;
  const width = (span + (n - 1) * p.overlap) / n;
  const pitch = width - p.overlap;
  if (height < 1 || width < 1 || pitch < 1 || (n > 2 && 2 * pitch < width))
    return { error: "The panels cannot fit on two tracks. Reduce overlap, side gaps or height deduction." } as const;
  // Only the outside leaf moves. Stop at the next leaf on the same track.
  const limit = n === 2 ? pitch : 2 * pitch - width;
  const opening = limit * Math.abs(p.travel) / 100;
  const panels = Array.from({ length: n }, (_, i) => {
    const closed = p.sideGap + i * pitch;
    const shift = p.travel > 0 && !i ? opening : p.travel < 0 && i === n - 1 ? -opening : 0;
    return { track: i % 2, closed, x: closed + shift };
  });
  return { error: null, width, height, panels, opening, limit,
    group: frontSheetGroup("Bypass slab doors", [
      { id: "leaf", label: "Door slab", widthMm: width, heightMm: height, quantity: n, canRotate: false },
    ], market) } as const;
}
