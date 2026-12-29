import type { MarketStandard } from "../types/region";
import { closetDefaults, planCloset, type ClosetInput } from "./closet";
import { frontDefaults, frontSheetGroup } from "./cabinet-fronts";
import { MM_PER_INCH } from "../units/dimension";
import type { PanelCutPartInput } from "../layouts/panel-cut";

export const WALLS = ["Back", "Left", "Right"] as const;
export type Wall = typeof WALLS[number];
export type Shape = "Straight" | "L left" | "L right" | "U";
export const finishes = ["Oak", "Walnut", "White"] as const;
export function wardrobeDefaults(market: MarketStandard) {
  function wing() {
    const bays = closetDefaults(market, 2).bays;
    bays[0]!.kind = "shoes";
    bays[0]!.shelves = 7;
    bays[1]!.kind = "single";
    return bays;
  }
  return { main: closetDefaults(market), left: wing(), right: wing(), shape: "Straight" as Shape,
    length: market === "us" ? 84 * MM_PER_INCH : 2100, finish: "Oak" as typeof finishes[number] };
}
export type Wardrobe = ReturnType<typeof wardrobeDefaults>;
export type Run = { wall: Wall; input: ClosetInput; plan: Extract<ReturnType<typeof planCloset>, {error: null}> };

export function wardrobePlan(w: Wardrobe, market: MarketStandard) {
  const p = w.main;
  const left = w.shape === "L left" || w.shape === "U";
  const right = w.shape === "L right" || w.shape === "U";
  const back = p.width - (Number(left) + Number(right)) * p.depth;
  const side = w.length - p.depth;
  if (back <= 0 || ((left || right) && (!Number.isFinite(side) || side <= 0)))
    return { error: "The returns overlap. Increase room dimensions or reduce panel depth." } as const;

  const runs: Run[] = [];
  const parts: PanelCutPartInput[][] = [[], [], []];
  for (const wall of WALLS) {
    if ((wall === "Left" && !left) || (wall === "Right" && !right)) continue;
    const input = { ...p, width: wall === "Back" ? back : side,
      bays: wall === "Back" ? p.bays : wall === "Left" ? w.left : w.right };
    const plan = planCloset(input, market);
    if (plan.error !== null) return { error: wall + " wall. " + plan.error } as const;
    runs.push({ wall, input, plan });
    [plan.group.parts, plan.walls, plan.bottoms].forEach((list, i) => {
      for (const item of list) parts[i]!.push({ ...item, id: wall + "-" + item.id, label: wall + " " + item.label });
    });
  }
  const defaults = frontDefaults("drawer", market);
  const thicknesses = [p.thickness, defaults.thickness, defaults.bottom];
  const groups = parts.filter(list => list.length).map((list,i) => ({
    ...frontSheetGroup(["Case & fronts","Drawer walls","Applied bottoms"][i]!, list, market),
    thickness: thicknesses[i]!,
  }));
  const bays = runs.flatMap(r => r.plan.bays);
  const drawers = bays.reduce((n, b) => n + (b.drawer?.marks.length ?? 0), 0);
  const baskets = bays.reduce((n, b) => n + b.baskets, 0);
  const rods = runs.reduce((n,r) => n + r.plan.rods, 0);
  const rodLength = runs.reduce((n,r) => n + r.plan.totalRod, 0);
  return { error: null, runs, groups, drawers, baskets, rods, rodLength, back, left, right,
    fits: groups.every(g => g.href !== null),
    sheets: groups.reduce((n, g) => n + g.sheets, 0),
    pieces: groups.flatMap(g => g.parts).reduce((n, item) => n + item.quantity, 0),
  } as const;
}
export type WardrobePlan = Extract<ReturnType<typeof wardrobePlan>, {error: null}>;

export function wardrobeQuote(plan: WardrobePlan, prices: Record<string, number>, market: MarketStandard) {
  const lines = [
    ...plan.groups.map(g => ({ label: g.label + " / sheet", qty: g.sheets })),
    { label: market === "us" ? "Rod / ft" : "Rod / m", qty: plan.rodLength / (market === "us" ? 304.8 : 1000) },
    { label: "Rod socket", qty: plan.rods * 2 },
    { label: "Slide pair", qty: plan.drawers },
    { label: "Drawer pull", qty: plan.drawers },
    { label: "Basket", qty: plan.baskets },
    { label: "Assembly hardware kit", qty: 1 },
  ].filter(item => item.qty > 0).map(item => {
    const price = prices[item.label];
    const valid = Number.isFinite(price) && price! >= 0;
    return { ...item, priced: valid, amount: valid ? Math.round(item.qty * price! * 100) / 100 : 0 };
  });
  return { lines, complete: lines.every(l => l.priced), total: lines.reduce((n, l) => n + l.amount, 0) };
}
