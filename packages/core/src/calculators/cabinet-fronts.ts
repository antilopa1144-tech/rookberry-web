import type { MarketStandard } from "../types/region";
import { PANEL_STOCK_PRESETS, calculatePanelCutLayout, type PanelCutPartInput } from "../layouts/panel-cut";
import { encodeShareState } from "../share/codec";
import { MM_PER_INCH } from "../units/dimension";

export type FrontMode = "door" | "drawer";

export function frontDefaults(mode: FrontMode, market: MarketStandard) {
  const size = (inch: number, mm: number) => market === "us" ? inch * MM_PER_INCH : mm;
  return {
    mode, count: mode === "door" ? 2 : 3, inset: mode === "drawer", shaker: false,
    width: mode === "door" ? size(30, 760) : size(24, 600),
    height: mode === "door" ? size(30, 760) : size(24, 600),
    overlay: size(0.5, 12), reveal: size(0.125, 3), gap: size(0.125, 3),
    frame: size(2.25, 55), tongue: size(0.375, 9), engagement: size(0.25, 6),
    clearance: size(0.5, 12.5), vertical: size(1, 25), thickness: size(0.5, 12),
    depth: size(22, 550), boxDepth: size(20, 500), bottom: size(0.25, 6),
  };
}
export type FrontInput = ReturnType<typeof frontDefaults>;

function part(id: string, label: string, widthMm: number, heightMm: number, quantity: number): PanelCutPartInput {
  return { id, label, widthMm, heightMm, quantity, canRotate: false };
}

export function frontSheetGroup(label: string, parts: PanelCutPartInput[], market: MarketStandard) {
  const stock = PANEL_STOCK_PRESETS[market][0]!;
  const job = { stockWidthMm: stock.widthMm, stockHeightMm: stock.heightMm, kerfMm: stock.kerfMm,
    edgeTrimMm: 0, minReusableOffcutMm: stock.minReusableOffcutMm, allowRotation: false, parts };
  const plan = calculatePanelCutLayout(job);
  const href = plan.unplacedParts.length ? null : "/tools/sheet-cut-optimizer?s=" +
    encodeShareState({ v: 1, market, stockPresetId: stock.id, ...job });
  return { label, parts, href, sheets: plan.totalSheets, stock: stock.shortLabel };
}

export function planFronts(p: FrontInput, market: MarketStandard) {
  const drawers = p.mode === "drawer";
  const n = p.count;
  if (!Number.isInteger(n) || n < 1 || n > (drawers ? 8 : 2) ||
      Object.values(p).some(x => typeof x === "number" && (!Number.isFinite(x) || x < 0)) ||
      p.width < 1 || p.height < 1) return { error: "Check the opening and number of fronts." } as const;

  const margin = p.inset ? -p.reveal : p.overlay;
  const span = p.width + 2 * margin;
  const rise = p.height + 2 * margin;
  const w = drawers ? span : (span - (n - 1) * p.gap) / n;
  const h = drawers ? (rise - (n - 1) * p.gap) / n : rise;
  if (w < 1 || h < 1) return { error: "The gaps use the entire opening. Reduce the gap or the number of fronts." } as const;
  const groups: ReturnType<typeof frontSheetGroup>[] = [];
  let box = null;
  let frame = null;
  if (!drawers && p.shaker) {
    const innerW = w - 2 * p.frame;
    const innerH = h - 2 * p.frame;
    if (p.frame < 1 || Math.min(innerW, innerH) < 1 || Math.max(p.tongue, p.engagement) >= p.frame)
      return { error: "Check the frame width, rail tongues and panel engagement. The center must stay open." } as const;
    frame = { innerW, innerH, rail: innerW + 2 * p.tongue };
    groups.push(frontSheetGroup("Frame stock", [
      part("stiles", "Stiles", p.frame, h, 2 * n),
      part("rails", "Rails", p.frame, frame.rail, 2 * n),
    ], market), frontSheetGroup("Center panels", [
      part("panels", "Panel", innerW + 2 * p.engagement, innerH + 2 * p.engagement, n),
    ], market));
  } else {
    groups.push(frontSheetGroup(drawers ? "Drawer fronts" : "Slab doors", [
      part("faces", drawers ? "Drawer front" : "Door", w, h, n),
    ], market));
  }

  if (drawers) {
    // Boxes occupy equal divisions of one unobstructed opening, independent of decorative faces.
    const width = p.width - 2 * p.clearance;
    const height = p.height / n - p.vertical;
    const between = width - 2 * p.thickness;
    const side = height - p.bottom;
    if (p.boxDepth > p.depth || p.boxDepth <= 2 * p.thickness || p.thickness < 1 || p.bottom < 1 ||
        between < 1 || side < 1)
      return { error: "The box cannot fit. Check depth, side clearances, stock thickness and vertical space." } as const;
    box = { width, height, between, side, rear: p.depth - p.boxDepth };
    groups.push(frontSheetGroup("Drawer box walls", [
      part("sides", "Side", p.boxDepth, side, n * 2),
      part("ends", "Inner front / back", between, side, n * 2),
    ], market), frontSheetGroup("Applied bottoms", [
      part("bottoms", "Bottom", width, p.boxDepth, n),
    ], market));
  }
  const marks = Array.from({ length: n }, (_, index) => {
    const length = drawers ? h : w;
    const start = index * (length + p.gap) - margin;
    return { start, end: start + length };
  });
  return { error: null, w, h, span, rise, margin, frame, box, groups, marks } as const;
}
