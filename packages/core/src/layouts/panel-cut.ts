import type { MarketStandard } from "../types/region";
import { purchaseCeil } from "../engine/packaging";
import { MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export interface PanelStockPreset {
  id: string;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  kerfMm: number;
  minReusableOffcutMm: number;
  unitPrice: number;
}

export interface PanelCutPartInput {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  canRotate?: boolean;
}

export interface PanelCutStarter {
  id: string;
  label: string;
  stockPresetId: string;
  allowRotation: boolean;
  parts: PanelCutPartInput[];
}

export interface PanelCutInput {
  stockWidthMm: number;
  stockHeightMm: number;
  kerfMm: number;
  edgeTrimMm: number;
  minReusableOffcutMm: number;
  allowRotation: boolean;
  parts: PanelCutPartInput[];
}

export interface PanelCutPlacement {
  pieceId: string;
  partId: string;
  label: string;
  sheetIndex: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotated: boolean;
}

export interface PanelOffcutRect {
  id: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  areaM2: number;
  reusable: boolean;
}

export interface PanelStockSheetPlan {
  index: number;
  placements: PanelCutPlacement[];
  offcuts: PanelOffcutRect[];
  usedAreaM2: number;
  wasteAreaM2: number;
  reusableAreaM2: number;
  wastePercent: number;
}

export interface PanelCutScenario {
  id: "tight" | "recommended" | "safe";
  label: string;
  sheets: number;
  wasteNote: string;
}

export interface UnplacedPanelPart {
  partId: string;
  label: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  reason: string;
}

export interface PanelCutResult {
  input: PanelCutInput;
  usableWidthMm: number;
  usableHeightMm: number;
  sheets: PanelStockSheetPlan[];
  totalSheets: number;
  totalPieces: number;
  rotatedPieces: number;
  usedAreaM2: number;
  totalStockAreaM2: number;
  wasteAreaM2: number;
  wastePercent: number;
  totalCutLengthMm: number;
  reusableOffcuts: Array<PanelOffcutRect & { sheetIndex: number }>;
  unplacedParts: UnplacedPanelPart[];
  scenarios: PanelCutScenario[];
  strategyUsed: string;
  baselineSheets: number;
  sheetsSavedVsBaseline: number;
  warnings: string[];
  mathProof: string[];
}

export const PANEL_STOCK_PRESETS: Record<MarketStandard, PanelStockPreset[]> = {
  us: [
    {
      id: "us-ply-4x8",
      label: '4×8 ft Plywood / OSB (48" × 96")',
      shortLabel: "4×8 ft Sheet",
      widthMm: 4 * MM_PER_FOOT,
      heightMm: 8 * MM_PER_FOOT,
      kerfMm: 3.175,
      minReusableOffcutMm: 304.8,
      unitPrice: 0,
    },
    {
      id: "us-birch-5x5",
      label: '5×5 ft Baltic Birch (60" × 60")',
      shortLabel: "5×5 ft Birch",
      widthMm: 5 * MM_PER_FOOT,
      heightMm: 5 * MM_PER_FOOT,
      kerfMm: 3.175,
      minReusableOffcutMm: 304.8,
      unitPrice: 0,
    },
    {
      id: "us-panel-4x4",
      label: '4×4 ft Project Panel (48" × 48")',
      shortLabel: "4×4 ft Panel",
      widthMm: 4 * MM_PER_FOOT,
      heightMm: 4 * MM_PER_FOOT,
      kerfMm: 3.175,
      minReusableOffcutMm: 254,
      unitPrice: 0,
    },
    {
      id: "us-mdf-49x97",
      label: '49" × 97" Cabinet MDF',
      shortLabel: '49"×97" MDF',
      widthMm: 49 * MM_PER_INCH,
      heightMm: 97 * MM_PER_INCH,
      kerfMm: 3.175,
      minReusableOffcutMm: 304.8,
      unitPrice: 0,
    },
    {
      id: "us-osb-4x8",
      label: '4×8 ft OSB (48" × 96")',
      shortLabel: "4×8 ft OSB",
      widthMm: 4 * MM_PER_FOOT,
      heightMm: 8 * MM_PER_FOOT,
      kerfMm: MM_PER_INCH / 8,
      minReusableOffcutMm: MM_PER_FOOT,
      unitPrice: 0,
    },
  ],
  uk: [
    {
      id: "uk-ply-2440x1220",
      label: "2440 × 1220 mm WBP Plywood / MDF",
      shortLabel: "2440×1220 Ply",
      widthMm: 1220,
      heightMm: 2440,
      kerfMm: 3,
      minReusableOffcutMm: 300,
      unitPrice: 0,
    },
    {
      id: "uk-osb-2400x1200",
      label: "2400 × 1200 mm OSB3 Structural",
      shortLabel: "2400×1200 OSB3",
      widthMm: 1200,
      heightMm: 2400,
      kerfMm: 3,
      minReusableOffcutMm: 300,
      unitPrice: 0,
    },
    {
      id: "uk-birch-1525",
      label: "1525 × 1525 mm Birch Plywood",
      shortLabel: "1525×1525 Birch",
      widthMm: 1525,
      heightMm: 1525,
      kerfMm: 3,
      minReusableOffcutMm: 250,
      unitPrice: 0,
    },
  ],
  eu: [
    {
      id: "eu-din-2500x1250",
      label: "2500 × 1250 mm DIN Multiplex / OSB",
      shortLabel: "2500×1250 DIN",
      widthMm: 1250,
      heightMm: 2500,
      kerfMm: 3,
      minReusableOffcutMm: 300,
      unitPrice: 0,
    },
    {
      id: "eu-ply-2440x1220",
      label: "2440 × 1220 mm Euro Plywood / MDF",
      shortLabel: "2440×1220 MDF",
      widthMm: 1220,
      heightMm: 2440,
      kerfMm: 3,
      minReusableOffcutMm: 300,
      unitPrice: 0,
    },
    {
      id: "eu-melamine-2800x2070",
      label: "2800 × 2070 mm Melamine / Chipboard",
      shortLabel: "2800×2070 Dekor",
      widthMm: 2070,
      heightMm: 2800,
      kerfMm: 3.2,
      minReusableOffcutMm: 300,
      unitPrice: 0,
    },
  ],
};

/** Blank vertical panels for one rectangular wall. No openings or joint gaps. */
export function wallPanelList(widthMm: number, heightMm: number, material: "OSB" | "Plywood"): PanelCutPartInput[] {
  const panel = 4 * MM_PER_FOOT;
  if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm) ||
      widthMm < 1 || heightMm < 1 || heightMm > 2 * panel || widthMm > 100 * panel) return [];
  const count = purchaseCeil(widthMm / panel);
  const last = widthMm - (count - 1) * panel;
  const full = Math.abs(last - panel) < 1e-8 ? count : count - 1;
  const rows: PanelCutPartInput[] = [];
  if (full) rows.push({ id: "wall-full", label: material + " wall panel", widthMm: panel, heightMm, quantity: full, canRotate: false });
  if (full < count) rows.push({ id: "wall-end", label: material + " end panel", widthMm: last, heightMm, quantity: 1, canRotate: false });
  return rows;
}

/** Uniform rows, one orientation per grid. Only internal cuts consume kerf. */
export function panelGridYield(input: PanelCutInput, part: PanelCutPartInput) {
  const { stockWidthMm, stockHeightMm, edgeTrimMm, kerfMm } = input;
  const fit = (span: number, size: number) => Math.max(0,
    Math.floor((span - 2 * edgeTrimMm + kerfMm + 1e-9) / (size + kerfMm)));
  function grid(width: number, height: number, rotated: boolean) {
    const across = fit(stockWidthMm, width);
    const down = fit(stockHeightMm, height);
    return { across, down, rotated, count: across * down };
  }
  const straight = grid(part.widthMm, part.heightMm, false);
  if (!input.allowRotation || part.canRotate === false) return straight;
  const rotated = grid(part.heightMm, part.widthMm, true);
  return rotated.count > straight.count ? rotated : straight;
}

/** Offcuts are already inside the trimmed sheet. Keep their grain axes. */
export function offcutYield(plan: PanelCutResult, widthMm: number, heightMm: number, allowRotation: boolean) {
  if (plan.unplacedParts.length || !Number.isFinite(widthMm) || !Number.isFinite(heightMm) ||
      widthMm < 1 || heightMm < 1) return [];
  const sample = { id: "extra", label: "Extra part", widthMm, heightMm, quantity: 1 };
  return plan.reusableOffcuts.map(r => ({
    id: r.id, sheet: r.sheetIndex,
    ...panelGridYield({ ...plan.input, stockWidthMm: r.widthMm, stockHeightMm: r.heightMm,
      allowRotation, edgeTrimMm: 0 }, sample),
  })).filter(fit => fit.count > 0);
}

export const PANEL_CUT_STARTERS: Record<MarketStandard, PanelCutStarter[]> = {
  us: [
    {
      id: "us-base-cabinet",
      label: "36\" Base Cabinet Carcass",
      stockPresetId: "us-ply-4x8",
      allowRotation: true,
      parts: [
        { id: "c1", label: "Side Panel", widthMm: 24 * MM_PER_INCH, heightMm: 34.5 * MM_PER_INCH, quantity: 2, canRotate: true },
        { id: "c2", label: "Bottom Deck", widthMm: 24 * MM_PER_INCH, heightMm: 34.5 * MM_PER_INCH, quantity: 1, canRotate: true },
        { id: "c3", label: "Adj. Shelf", widthMm: 22.5 * MM_PER_INCH, heightMm: 34.5 * MM_PER_INCH, quantity: 2, canRotate: true },
        { id: "c4", label: "Door Slab", widthMm: 17.75 * MM_PER_INCH, heightMm: 28.5 * MM_PER_INCH, quantity: 2, canRotate: false },
        { id: "c5", label: "Back Panel", widthMm: 35.5 * MM_PER_INCH, heightMm: 30.5 * MM_PER_INCH, quantity: 1, canRotate: true },
      ],
    },
    {
      id: "us-workbench",
      label: "Garage Workbench & Shelves",
      stockPresetId: "us-ply-4x8",
      allowRotation: true,
      parts: [
        { id: "w1", label: "Bench Top Layer", widthMm: 30 * MM_PER_INCH, heightMm: 72 * MM_PER_INCH, quantity: 2, canRotate: true },
        { id: "w2", label: "Lower Shelf", widthMm: 22 * MM_PER_INCH, heightMm: 66 * MM_PER_INCH, quantity: 1, canRotate: true },
        { id: "w3", label: "Drawer Box", widthMm: 18 * MM_PER_INCH, heightMm: 20 * MM_PER_INCH, quantity: 4, canRotate: true },
        { id: "w4", label: "Peg Backer", widthMm: 24 * MM_PER_INCH, heightMm: 48 * MM_PER_INCH, quantity: 1, canRotate: true },
      ],
    },
  ],
  uk: [
    {
      id: "uk-alcove-bookcase",
      label: "Alcove Built-In Bookcase",
      stockPresetId: "uk-ply-2440x1220",
      allowRotation: true,
      parts: [
        { id: "u1", label: "Tall Upright", widthMm: 320, heightMm: 2100, quantity: 2, canRotate: true },
        { id: "u2", label: "Cupboard Door", widthMm: 545, heightMm: 720, quantity: 2, canRotate: false },
        { id: "u3", label: "Shelf Board", widthMm: 300, heightMm: 1080, quantity: 5, canRotate: true },
        { id: "u4", label: "Plinth Kick", widthMm: 120, heightMm: 1080, quantity: 2, canRotate: true },
      ],
    },
    {
      id: "uk-workshop-cabinet",
      label: "Workshop Wall Cabinet",
      stockPresetId: "uk-osb-2400x1200",
      allowRotation: true,
      parts: [
        { id: "k1", label: "Cabinet Side", widthMm: 350, heightMm: 900, quantity: 4, canRotate: true },
        { id: "k2", label: "Top / Bottom", widthMm: 350, heightMm: 760, quantity: 4, canRotate: true },
        { id: "k3", label: "Back Board", widthMm: 760, heightMm: 860, quantity: 2, canRotate: true },
      ],
    },
  ],
  eu: [
    {
      id: "eu-werkstatt-schrank",
      label: "Werkstatt-Unterschrank (DIN)",
      stockPresetId: "eu-din-2500x1250",
      allowRotation: true,
      parts: [
        { id: "e1", label: "Seitenteil", widthMm: 580, heightMm: 820, quantity: 2, canRotate: true },
        { id: "e2", label: "Boden / Deckel", widthMm: 580, heightMm: 960, quantity: 2, canRotate: true },
        { id: "e3", label: "Einlegeboden", widthMm: 540, heightMm: 960, quantity: 2, canRotate: true },
        { id: "e4", label: "Fronttür", widthMm: 495, heightMm: 715, quantity: 2, canRotate: false },
        { id: "e5", label: "Rückwand", widthMm: 980, heightMm: 800, quantity: 1, canRotate: true },
      ],
    },
    {
      id: "eu-sideboard",
      label: "160 cm Sideboard Dekor",
      stockPresetId: "eu-melamine-2800x2070",
      allowRotation: false,
      parts: [
        { id: "s1", label: "Top / Base", widthMm: 450, heightMm: 1600, quantity: 2, canRotate: false },
        { id: "s2", label: "Divider / Side", widthMm: 450, heightMm: 720, quantity: 4, canRotate: false },
        { id: "s3", label: "Door Panel", widthMm: 396, heightMm: 716, quantity: 4, canRotate: false },
        { id: "s4", label: "Inner Shelf", widthMm: 420, heightMm: 770, quantity: 4, canRotate: false },
      ],
    },
  ],
};

interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PartInstance {
  pieceId: string;
  partId: string;
  label: string;
  widthMm: number;
  heightMm: number;
  canRotate: boolean;
}

interface MutableSheet {
  placements: PanelCutPlacement[];
  free: FreeRect[];
  cutLengthMm: number;
}

type SortOrder = "area" | "maxSide" | "perimeter" | "width" | "height";
type SplitRule = "shorterAxis" | "longerAxis";
type FitRule = "bssf" | "baf";

const EPSILON = 1e-9;
const MAX_INSTANCES = 400;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function canFitRect(
  part: PartInstance,
  rect: FreeRect,
  allowGlobalRotation: boolean,
): Array<{ w: number; h: number; rotated: boolean; shortSideFit: number; longSideFit: number; areaFit: number }> {
  const orientations: Array<{ w: number; h: number; rotated: boolean; shortSideFit: number; longSideFit: number; areaFit: number }> = [];
  if (part.widthMm <= rect.w + EPSILON && part.heightMm <= rect.h + EPSILON) {
    const dw = rect.w - part.widthMm;
    const dh = rect.h - part.heightMm;
    orientations.push({
      w: part.widthMm,
      h: part.heightMm,
      rotated: false,
      shortSideFit: Math.min(dw, dh),
      longSideFit: Math.max(dw, dh),
      areaFit: Math.max(0, rect.w * rect.h - part.widthMm * part.heightMm),
    });
  }
  const canRotateHere = allowGlobalRotation && part.canRotate;
  if (
    canRotateHere &&
    Math.abs(part.widthMm - part.heightMm) > EPSILON &&
    part.heightMm <= rect.w + EPSILON &&
    part.widthMm <= rect.h + EPSILON
  ) {
    const dw = rect.w - part.heightMm;
    const dh = rect.h - part.widthMm;
    orientations.push({
      w: part.heightMm,
      h: part.widthMm,
      rotated: true,
      shortSideFit: Math.min(dw, dh),
      longSideFit: Math.max(dw, dh),
      areaFit: Math.max(0, rect.w * rect.h - part.widthMm * part.heightMm),
    });
  }
  return orientations;
}

function splitFreeRect(
  free: FreeRect,
  placedW: number,
  placedH: number,
  kerfMm: number,
  splitRule: SplitRule,
): { children: FreeRect[]; cutLen: number } {
  const remW = Math.max(0, free.w - placedW - kerfMm);
  const remH = Math.max(0, free.h - placedH - kerfMm);
  const splitHorizontal =
    splitRule === "shorterAxis"
      ? free.w <= free.h
      : free.w > free.h;

  const children: FreeRect[] = [];
  if (splitHorizontal) {
    // Horizontal cut along bottom edge of placed part
    if (remW > 1) {
      children.push({
        x: free.x + placedW + kerfMm,
        y: free.y,
        w: remW,
        h: placedH,
      });
    }
    if (remH > 1) {
      children.push({
        x: free.x,
        y: free.y + placedH + kerfMm,
        w: free.w,
        h: remH,
      });
    }
  } else {
    // Vertical cut along right edge of placed part
    if (remW > 1) {
      children.push({
        x: free.x + placedW + kerfMm,
        y: free.y,
        w: remW,
        h: free.h,
      });
    }
    if (remH > 1) {
      children.push({
        x: free.x,
        y: free.y + placedH + kerfMm,
        w: placedW,
        h: remH,
      });
    }
  }

  // Approximate saw travel required to free this rectangle from the parent free rect
  const needsVerticalCut = placedW < free.w - EPSILON ? (splitHorizontal ? placedH : free.h) : 0;
  const needsHorizontalCut = placedH < free.h - EPSILON ? (splitHorizontal ? free.w : placedW) : 0;
  return { children, cutLen: needsVerticalCut + needsHorizontalCut };
}

function mergeFreeRectangles(rects: FreeRect[]): FreeRect[] {
  const result = rects.filter((r) => r.w > 2 && r.h > 2);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < result.length; i += 1) {
      for (let j = i + 1; j < result.length; j += 1) {
        const a = result[i]!;
        const b = result[j]!;
        if (
          Math.abs(a.x - b.x) <= EPSILON &&
          Math.abs(a.w - b.w) <= EPSILON &&
          (Math.abs(a.y + a.h - b.y) <= EPSILON || Math.abs(b.y + b.h - a.y) <= EPSILON)
        ) {
          result[i] = { x: a.x, y: Math.min(a.y, b.y), w: a.w, h: a.h + b.h };
          result.splice(j, 1);
          merged = true;
          break outer;
        }
        if (
          Math.abs(a.y - b.y) <= EPSILON &&
          Math.abs(a.h - b.h) <= EPSILON &&
          (Math.abs(a.x + a.w - b.x) <= EPSILON || Math.abs(b.x + b.w - a.x) <= EPSILON)
        ) {
          result[i] = { x: Math.min(a.x, b.x), y: a.y, w: a.w + b.w, h: a.h };
          result.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return result;
}

function runHeuristicPack(
  instances: PartInstance[],
  usableW: number,
  usableH: number,
  originX: number,
  originY: number,
  kerfMm: number,
  allowRotation: boolean,
  sortOrder: SortOrder,
  splitRule: SplitRule,
  fitRule: FitRule,
): MutableSheet[] {
  const sorted = [...instances].sort((a, b) => {
    if (sortOrder === "maxSide") {
      return Math.max(b.widthMm, b.heightMm) - Math.max(a.widthMm, a.heightMm) ||
        b.widthMm * b.heightMm - a.widthMm * a.heightMm;
    }
    if (sortOrder === "perimeter") {
      return (b.widthMm + b.heightMm) - (a.widthMm + a.heightMm) ||
        b.widthMm * b.heightMm - a.widthMm * a.heightMm;
    }
    if (sortOrder === "width") {
      return b.widthMm - a.widthMm || b.heightMm - a.heightMm;
    }
    if (sortOrder === "height") {
      return b.heightMm - a.heightMm || b.widthMm - a.widthMm;
    }
    return b.widthMm * b.heightMm - a.widthMm * a.heightMm ||
      Math.max(b.widthMm, b.heightMm) - Math.max(a.widthMm, a.heightMm);
  });

  const sheets: MutableSheet[] = [];

  for (const part of sorted) {
    interface PlacementChoice {
      sheetIdx: number;
      freeIdx: number;
      w: number;
      h: number;
      rotated: boolean;
      score: number;
    }
    let bestChoice: PlacementChoice | null = null;

    for (let s = 0; s < sheets.length; s += 1) {
      const sheet = sheets[s]!;
      let sheetBest: PlacementChoice | null = null;
      for (let f = 0; f < sheet.free.length; f += 1) {
        const rect = sheet.free[f]!;
        for (const fit of canFitRect(part, rect, allowRotation)) {
          const score =
            fitRule === "baf"
              ? fit.areaFit * 10 + fit.shortSideFit
              : fit.shortSideFit * 10000 + fit.longSideFit;
          if (!sheetBest || score < sheetBest.score) {
            sheetBest = {
              sheetIdx: s,
              freeIdx: f,
              w: fit.w,
              h: fit.h,
              rotated: fit.rotated,
              score,
            };
          }
        }
      }
      if (sheetBest) {
        // First-fit sheet preference keeps existing stock sheets tightly packed
        bestChoice = sheetBest;
        break;
      }
    }

    if (!bestChoice) {
      const initialFree: FreeRect = { x: originX, y: originY, w: usableW, h: usableH };
      const fits = canFitRect(part, initialFree, allowRotation);
      if (fits.length === 0) continue;
      // Pick orientation leaving larger contiguous remaining strip
      const chosen = fits.sort((a, b) => a.shortSideFit - b.shortSideFit)[0]!;
      const newSheet: MutableSheet = {
        placements: [],
        free: [initialFree],
        cutLengthMm: 0,
      };
      sheets.push(newSheet);
      bestChoice = {
        sheetIdx: sheets.length - 1,
        freeIdx: 0,
        w: chosen.w,
        h: chosen.h,
        rotated: chosen.rotated,
        score: 0,
      };
    }

    const targetSheet = sheets[bestChoice.sheetIdx]!;
    const targetRect = targetSheet.free[bestChoice.freeIdx]!;
    targetSheet.placements.push({
      pieceId: part.pieceId,
      partId: part.partId,
      label: part.label,
      sheetIndex: bestChoice.sheetIdx + 1,
      xMm: targetRect.x,
      yMm: targetRect.y,
      widthMm: bestChoice.w,
      heightMm: bestChoice.h,
      rotated: bestChoice.rotated,
    });

    const split = splitFreeRect(targetRect, bestChoice.w, bestChoice.h, kerfMm, splitRule);
    targetSheet.free.splice(bestChoice.freeIdx, 1, ...split.children);
    targetSheet.free = mergeFreeRectangles(targetSheet.free);
    targetSheet.cutLengthMm += split.cutLen;
  }

  return sheets;
}

export function calculatePanelCutLayout(rawInput: PanelCutInput): PanelCutResult {
  const stockWidthMm = clamp(rawInput.stockWidthMm, 100, 10_000);
  const stockHeightMm = clamp(rawInput.stockHeightMm, 100, 10_000);
  const kerfMm = clamp(rawInput.kerfMm, 0, 20);
  const edgeTrimMm = clamp(rawInput.edgeTrimMm, 0, Math.min(stockWidthMm, stockHeightMm) * 0.25);
  const minReusableOffcutMm = clamp(rawInput.minReusableOffcutMm, 25, 2000);
  const allowRotation = Boolean(rawInput.allowRotation);

  const usableWidthMm = stockWidthMm - 2 * edgeTrimMm;
  const usableHeightMm = stockHeightMm - 2 * edgeTrimMm;

  const input: PanelCutInput = {
    stockWidthMm,
    stockHeightMm,
    kerfMm,
    edgeTrimMm,
    minReusableOffcutMm,
    allowRotation,
    parts: rawInput.parts.map((p) => ({
      ...p,
      widthMm: clamp(p.widthMm, 1, 20_000),
      heightMm: clamp(p.heightMm, 1, 20_000),
      quantity: Number.isSafeInteger(p.quantity) && p.quantity >= 0 ? p.quantity : 0,
      canRotate: p.canRotate !== false,
    })),
  };

  const instances: PartInstance[] = [];
  const unplacedParts: UnplacedPanelPart[] = [];
  const warnings: string[] = [];
  let truncatedInstances = false;

  for (const [index,part] of input.parts.entries()) {
    const raw = rawInput.parts[index]!;
    if (raw.quantity !== part.quantity || raw.widthMm !== part.widthMm || raw.heightMm !== part.heightMm ||
        stockWidthMm !== rawInput.stockWidthMm || stockHeightMm !== rawInput.stockHeightMm ||
        edgeTrimMm !== rawInput.edgeTrimMm || kerfMm !== rawInput.kerfMm) {
      unplacedParts.push({ ...part, partId: part.id, reason: "Check stock, trim, kerf, panel dimensions and whole quantities." });
      continue;
    }
    if (part.quantity === 0) continue;
    const fitsNormal = part.widthMm <= usableWidthMm + EPSILON && part.heightMm <= usableHeightMm + EPSILON;
    const canRotateHere = allowRotation && part.canRotate !== false;
    const fitsRotated =
      canRotateHere && part.heightMm <= usableWidthMm + EPSILON && part.widthMm <= usableHeightMm + EPSILON;

    if (!fitsNormal && !fitsRotated) {
      unplacedParts.push({
        partId: part.id,
        label: part.label,
        widthMm: part.widthMm,
        heightMm: part.heightMm,
        quantity: part.quantity,
        reason: canRotateHere
          ? "Exceeds usable stock sheet dimensions in both orientations."
          : "Exceeds usable stock sheet dimensions with grain direction locked.",
      });
      continue;
    }

    for (let q = 1; q <= part.quantity; q += 1) {
      if (instances.length >= MAX_INSTANCES) {
        truncatedInstances = true;
        unplacedParts.push({ ...part, partId: part.id, quantity: part.quantity - q + 1,
          reason: `Order exceeds the ${MAX_INSTANCES}-panel limit. Split this batch.` });
        break;
      }
      instances.push({
        pieceId: `${part.id}#${q}`,
        partId: part.id,
        label: part.label,
        widthMm: part.widthMm,
        heightMm: part.heightMm,
        canRotate: part.canRotate !== false,
      });
    }
  }

  if (truncatedInstances) {
    warnings.push(`Part instances capped at ${MAX_INSTANCES} to keep interactive 2D nesting responsive.`);
  }

  if (unplacedParts.length > 0) {
    warnings.push(`${unplacedParts.length} part type(s) cannot fit on the selected sheet size.`);
  }

  const strategies: Array<{ sort: SortOrder; split: SplitRule; fit: FitRule; label: string }> = [
    { sort: "area", split: "shorterAxis", fit: "bssf", label: "Area · BSSF · Shorter-Axis" },
    { sort: "maxSide", split: "longerAxis", fit: "bssf", label: "Max-Side · BSSF · Longer-Axis" },
    { sort: "area", split: "shorterAxis", fit: "baf", label: "Area · BAF · Shorter-Axis" },
    { sort: "maxSide", split: "shorterAxis", fit: "baf", label: "Max-Side · BAF · Shorter-Axis" },
    { sort: "perimeter", split: "longerAxis", fit: "baf", label: "Perimeter · BAF · Longer-Axis" },
    { sort: "width", split: "longerAxis", fit: "bssf", label: "Width · BSSF · Longer-Axis" },
    { sort: "height", split: "shorterAxis", fit: "bssf", label: "Height · BSSF · Shorter-Axis" },
    { sort: "perimeter", split: "shorterAxis", fit: "bssf", label: "Perimeter · BSSF · Shorter-Axis" },
  ];

  let bestPack: MutableSheet[] = [];
  let bestWasteScore = Number.POSITIVE_INFINITY;
  let baselineSheets = 0;
  let strategyUsed = strategies[0]!.label;

  if (instances.length > 0) {
    const singleAreaM2 = (stockWidthMm * stockHeightMm) / 1_000_000;
    for (let i = 0; i < strategies.length; i += 1) {
      const strat = strategies[i]!;
      const candidate = runHeuristicPack(
        instances,
        usableWidthMm,
        usableHeightMm,
        edgeTrimMm,
        edgeTrimMm,
        kerfMm,
        allowRotation,
        strat.sort,
        strat.split,
        strat.fit,
      );
      if (i === 0) {
        baselineSheets = candidate.length;
      }
      const totalArea = candidate.length * singleAreaM2;
      const usedArea = candidate.reduce(
        (acc, s) =>
          acc + s.placements.reduce((pAcc, p) => pAcc + (p.widthMm * p.heightMm) / 1_000_000, 0),
        0,
      );
      const score = candidate.length * 1000 + Math.max(0, totalArea - usedArea);
      if (score < bestWasteScore) {
        bestWasteScore = score;
        bestPack = candidate;
        strategyUsed = strat.label;
      }
    }
  }
  const sheetsSavedVsBaseline = Math.max(0, baselineSheets - bestPack.length);

  const singleSheetAreaM2 = (stockWidthMm * stockHeightMm) / 1_000_000;
  const sheets: PanelStockSheetPlan[] = bestPack.map((sheet, idx) => {
    const usedAreaM2 = round(
      sheet.placements.reduce((sum, p) => sum + (p.widthMm * p.heightMm) / 1_000_000, 0),
      3,
    );
    const wasteAreaM2 = round(Math.max(0, singleSheetAreaM2 - usedAreaM2), 3);
    const offcuts: PanelOffcutRect[] = sheet.free.map((rect, oIdx) => {
      const areaM2 = round((rect.w * rect.h) / 1_000_000, 3);
      const reusable = Math.min(rect.w, rect.h) >= minReusableOffcutMm;
      return {
        id: `S${idx + 1}-OFF-${oIdx + 1}`,
        xMm: rect.x,
        yMm: rect.y,
        widthMm: rect.w,
        heightMm: rect.h,
        areaM2,
        reusable,
      };
    });
    const reusableAreaM2 = round(
      offcuts.filter((o) => o.reusable).reduce((sum, o) => sum + o.areaM2, 0),
      3,
    );
    const wastePercent =
      singleSheetAreaM2 > 0 ? round((wasteAreaM2 / singleSheetAreaM2) * 100, 1) : 0;

    return {
      index: idx + 1,
      placements: sheet.placements,
      offcuts,
      usedAreaM2,
      wasteAreaM2,
      reusableAreaM2,
      wastePercent,
    };
  });

  const totalSheets = sheets.length;
  const totalPieces = sheets.reduce((sum, s) => sum + s.placements.length, 0);
  const rotatedPieces = sheets.reduce(
    (sum, s) => sum + s.placements.filter((p) => p.rotated).length,
    0,
  );
  const usedAreaM2 = sheets.reduce((sum, sheet) => sum + sheet.placements.reduce(
    (partSum,p) => partSum + p.widthMm * p.heightMm, 0), 0) / 1e6;
  const totalStockAreaM2 = totalSheets * singleSheetAreaM2;
  const wasteAreaM2 = round(Math.max(0, totalStockAreaM2 - usedAreaM2), 3);
  const wastePercent = totalStockAreaM2 > 0 ? round((wasteAreaM2 / totalStockAreaM2) * 100, 1) : 0;
  const totalCutLengthMm = round(
    bestPack.reduce((sum, s) => sum + s.cutLengthMm + (edgeTrimMm > 0 ? 2 * (stockWidthMm + usableHeightMm) : 0), 0),
    0,
  );

  const reusableOffcuts = sheets.flatMap((s) =>
    s.offcuts.filter((o) => o.reusable).map((o) => ({ ...o, sheetIndex: s.index })),
  );

  const scenarios: PanelCutScenario[] = [
    {
      id: "tight",
      label: "Tight (Exact Nest)",
      sheets: totalSheets,
      wasteNote: "Zero spare sheet for tear-out or miscuts",
    },
    {
      id: "recommended",
      label: "Recommended (+10%)",
      sheets: totalSheets === 0 ? 0 : totalSheets + (totalSheets >= 2 ? purchaseCeil(totalSheets * 0.1) : 0),
      wasteNote: "Includes 10% buffer for shop defects on multi-sheet runs",
    },
    {
      id: "safe",
      label: "Safe (+1–20% Spare)",
      sheets: totalSheets === 0 ? 0 : totalSheets + Math.max(1, purchaseCeil(totalSheets * 0.2)),
      wasteNote: "Guaranteed extra whole sheet for grain matching or miscuts",
    },
  ];

  const mathProof = [
    `Usable sheet area after ${edgeTrimMm} mm edge trim: ${usableWidthMm} × ${usableHeightMm} mm (${round(singleSheetAreaM2, 2)} m² gross).`,
    `Nested ${totalPieces} panel(s) across ${totalSheets} stock sheet(s) using ${strategyUsed} guillotine packing (${kerfMm} mm kerf).`,
    `Net part area = ${round(usedAreaM2, 4)} m² of ${round(totalStockAreaM2, 4)} m² purchased (${wastePercent}% kerf + offcut drop).`,
  ];

  return {
    input,
    usableWidthMm,
    usableHeightMm,
    sheets,
    totalSheets,
    totalPieces,
    rotatedPieces,
    usedAreaM2,
    totalStockAreaM2,
    wasteAreaM2,
    wastePercent,
    totalCutLengthMm,
    reusableOffcuts,
    unplacedParts,
    scenarios,
    strategyUsed,
    baselineSheets,
    sheetsSavedVsBaseline,
    warnings,
    mathProof,
  };
}

export interface PanelGrainComparison {
  lockedSheets: number;
  lockedWastePercent: number;
  freeSheets: number;
  freeWastePercent: number;
  sheetsSaved: number;
}

export function comparePanelGrainRotation(input: PanelCutInput): PanelGrainComparison {
  const locked = calculatePanelCutLayout({ ...input, allowRotation: false });
  const free = calculatePanelCutLayout({ ...input, allowRotation: true });
  return {
    lockedSheets: locked.totalSheets,
    lockedWastePercent: locked.wastePercent,
    freeSheets: free.totalSheets,
    freeWastePercent: free.wastePercent,
    sheetsSaved: Math.max(0, locked.totalSheets - free.totalSheets),
  };
}
