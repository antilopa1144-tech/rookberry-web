import type { MarketStandard } from "../types/region";
import { purchaseCeil } from "../engine/packaging";
import { MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export interface LinearCutPartInput {
  id: string;
  label: string;
  lengthMm: number;
  quantity: number;
}

export interface LinearCutLayoutInput {
  stockLengthMm: number;
  sawKerfMm: number;
  miterKerfExtraMm?: number;
  reusableOffcutMm: number;
  parts: LinearCutPartInput[];
}

export interface LinearCutPlacement {
  id: string;
  partId: string;
  label: string;
  xMm: number;
  lengthMm: number;
  kerfBeforeMm: number;
}

export interface LinearStockPlan {
  index: number;
  placements: LinearCutPlacement[];
  usedMm: number;
  offcutMm: number;
  reusable: boolean;
}

export interface LinearCutLayoutResult {
  input: LinearCutLayoutInput;
  stock: LinearStockPlan[];
  stockCount: number;
  partCount: number;
  exactLengthM: number;
  purchasedLengthM: number;
  offcutLengthM: number;
  reusableOffcuts: number;
  salvageableOffcutList: Array<{ stockIndex: number; lengthMm: number }>;
  wastePercent: number;
  errors: string[];
  notes: string[];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((value + Number.EPSILON) * f) / f;
}

/**
 * 1D Linear Cut-List Optimizer using Best-Fit Decreasing bin packing
 * with blade kerf accounting and reusable offcut tracking. All internals in mm.
 */
export function calculateLinearCutLayout(raw: LinearCutLayoutInput): LinearCutLayoutResult {
  const stockLengthMm = clamp(raw.stockLengthMm, 100, 20_000);
  const miterExtra = round(clamp(raw.miterKerfExtraMm ?? 0, 0, 20), 2);
  const sawKerfMm = clamp(raw.sawKerfMm, 0, 35) + miterExtra;
  const reusableOffcutMm = round(clamp(raw.reusableOffcutMm, 0, stockLengthMm), 2);

  const parts = raw.parts
    .slice(0, 60)
    .map((part, index) => ({
      id: part.id || `part-${index + 1}`,
      label: part.label.trim().slice(0, 48) || `Part ${index + 1}`,
      lengthMm: clamp(part.lengthMm, 1, 50_000),
      quantity: Math.round(clamp(part.quantity, 0, 500)),
    }))
    .filter((part) => part.quantity > 0);

  const errors: string[] = [];
  if (raw.parts.length > 60 || parts.reduce((sum,p)=>sum+p.quantity,0) > 1000 ||
      raw.parts.some(p => p.quantity > 500)) {
    errors.push("Order exceeds the limit of 60 rows, 500 pieces per row or 1,000 pieces total. Split the order.");
  }
  if (stockLengthMm !== raw.stockLengthMm || !Number.isFinite(raw.sawKerfMm) || raw.sawKerfMm < 0 ||
      raw.sawKerfMm > 35 || raw.parts.some(p => !Number.isInteger(p.quantity) || p.quantity < 0 ||
      (p.quantity && (!Number.isFinite(p.lengthMm) || p.lengthMm < 1)))) {
    errors.push("Check stock, blade width, piece dimensions and whole quantities.");
  }
  const oversized = parts.filter((part) => part.lengthMm > stockLengthMm);
  if (oversized.length > 0) {
    errors.push(
      `Exceeds stock length: ${oversized.map((p) => p.label).join(", ")}. Increase stock length or split pieces.`,
    );
  }

  const expanded = (errors.length ? [] : parts)
    .filter((part) => part.lengthMm <= stockLengthMm)
    .flatMap((part) =>
      Array.from({ length: part.quantity }, (_, index) => ({
        ...part,
        instanceId: `${part.id}__${index + 1}`,
      })),
    )
    .slice(0, 1000)
    .sort((a, b) => b.lengthMm - a.lengthMm || a.label.localeCompare(b.label, "en"));

  const bfdBins: Array<{ cursor: number; placements: LinearCutPlacement[] }> = [];

  for (const part of expanded) {
    let bestIndex = -1;
    let bestRemain = Number.POSITIVE_INFINITY;

    bfdBins.forEach((bin, index) => {
      const kerfBefore = bin.placements.length > 0 ? sawKerfMm : 0;
      const remain = stockLengthMm - bin.cursor - kerfBefore - part.lengthMm;
      if (remain >= -1e-9 && remain < bestRemain) {
        bestIndex = index;
        bestRemain = remain;
      }
    });

    if (bestIndex < 0) {
      bfdBins.push({ cursor: 0, placements: [] });
      bestIndex = bfdBins.length - 1;
    }

    const bin = bfdBins[bestIndex]!;
    const kerfBeforeMm = bin.placements.length > 0 ? sawKerfMm : 0;
    const xMm = bin.cursor + kerfBeforeMm;
    bin.placements.push({
      id: part.instanceId,
      partId: part.id,
      label: part.label,
      xMm: xMm,
      lengthMm: part.lengthMm,
      kerfBeforeMm,
    });
    bin.cursor = xMm + part.lengthMm;
  }

  let bins = bfdBins;

  // Exact Branch-and-Bound for small cutting orders when BFD exceeds theoretical lower bound
  const exactTotalMm = expanded.reduce((sum, p) => sum + p.lengthMm, 0);
  const theoreticalLowerBound =
    expanded.length === 0
      ? 0
      : Math.max(
          1,
          purchaseCeil((exactTotalMm + expanded.length * sawKerfMm) / (stockLengthMm + sawKerfMm)),
        );

  if (expanded.length > 0 && expanded.length <= 28 && bfdBins.length > theoreticalLowerBound) {
    type SearchItem = (typeof expanded)[number];
    const items = expanded;
    const n = items.length;
    const suffixWeighted = new Array<number>(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      suffixWeighted[i] = suffixWeighted[i + 1]! + items[i]!.lengthMm + sawKerfMm;
    }
    const minItemLen = items[n - 1]!.lengthMm;

    let bestGroups: SearchItem[][] | null = null;
    let bestCount = bfdBins.length;
    const curCursors: number[] = [];
    const curGroups: SearchItem[][] = [];
    let nodes = 0;
    const MAX_NODES = 20_000;

    const dfs = (idx: number, deadWasteWeighted: number, placedWeighted: number): void => {
      if (nodes >= MAX_NODES || bestCount <= theoreticalLowerBound) return;
      nodes += 1;

      if (idx === n) {
        if (curGroups.length < bestCount) {
          bestCount = curGroups.length;
          bestGroups = curGroups.map((g) => g.slice());
        }
        return;
      }

      const item = items[idx]!;
      const minTotalNeeded = Math.ceil(
        (placedWeighted + suffixWeighted[idx]! + deadWasteWeighted) / (stockLengthMm + sawKerfMm) -
          1e-9,
      );
      if (minTotalNeeded >= bestCount || curGroups.length >= bestCount) return;

      const triedCursors = new Set<number>();
      for (let b = 0; b < curGroups.length; b++) {
        const prevCursor = curCursors[b]!;
        if (triedCursors.has(prevCursor)) continue;
        const kerf = sawKerfMm;
        const nextCursor = prevCursor + kerf + item.lengthMm;
        if (nextCursor <= stockLengthMm + 1e-9) {
          triedCursors.add(prevCursor);
          const prevRemain = Math.max(0, stockLengthMm - prevCursor);
          const nextRemain = Math.max(0, stockLengthMm - nextCursor);
          const wasDead = prevRemain < sawKerfMm + minItemLen - 1e-9;
          const isDead = nextRemain < sawKerfMm + minItemLen - 1e-9;
          let addedDead = 0;
          if (!wasDead && isDead) {
            addedDead = nextRemain;
          } else if (wasDead && isDead) {
            addedDead = nextRemain - prevRemain;
          }

          curCursors[b] = nextCursor;
          curGroups[b]!.push(item);
          dfs(idx + 1, deadWasteWeighted + addedDead, placedWeighted + item.lengthMm + sawKerfMm);
          curGroups[b]!.pop();
          curCursors[b] = prevCursor;
          if (bestCount <= theoreticalLowerBound) return;
        }
      }

      if (curGroups.length + 1 < bestCount) {
        const nextRemain = Math.max(0, stockLengthMm - item.lengthMm);
        const addedDead = nextRemain < sawKerfMm + minItemLen - 1e-9 ? nextRemain : 0;
        curCursors.push(item.lengthMm);
        curGroups.push([item]);
        dfs(idx + 1, deadWasteWeighted + addedDead, placedWeighted + item.lengthMm + sawKerfMm);
        curGroups.pop();
        curCursors.pop();
      }
    };

    dfs(0, 0, 0);

    if (bestGroups && (bestGroups as SearchItem[][]).length < bfdBins.length) {
      bins = (bestGroups as SearchItem[][]).map((group) => {
        let cursor = 0;
        const placements: LinearCutPlacement[] = group.map((part, i) => {
          const kerfBeforeMm = i > 0 ? sawKerfMm : 0;
          const xMm = cursor + kerfBeforeMm;
          cursor = xMm + part.lengthMm;
          return {
            id: part.instanceId,
            partId: part.id,
            label: part.label,
            xMm: xMm,
            lengthMm: part.lengthMm,
            kerfBeforeMm,
          };
        });
        return { cursor, placements };
      });
    }
  }

  const stock: LinearStockPlan[] = bins.map((bin, index) => {
    const rawOffcut = Math.max(0, stockLengthMm - bin.cursor);
    const offcutMm = Math.max(0, rawOffcut - sawKerfMm);
    return {
      index: index + 1,
      placements: bin.placements,
      usedMm: bin.cursor,
      offcutMm,
      reusable: reusableOffcutMm > 0 && offcutMm >= reusableOffcutMm,
    };
  });

  const exactMm = expanded.reduce((sum, part) => sum + part.lengthMm, 0);
  const purchasedMm = stock.length * stockLengthMm;
  const offcutMm = stock.reduce((sum, item) => sum + item.offcutMm, 0);

  const salvageableOffcutList = stock
    .filter((item) => item.offcutMm >= Math.max(300, reusableOffcutMm))
    .map((item) => ({ stockIndex: item.index, lengthMm: item.offcutMm }))
    .sort((a, b) => b.lengthMm - a.lengthMm);

  return {
    input: { stockLengthMm, sawKerfMm: clamp(raw.sawKerfMm, 0, 35), miterKerfExtraMm: miterExtra, reusableOffcutMm, parts },
    stock,
    stockCount: stock.length,
    partCount: expanded.length,
    exactLengthM: round(exactMm / 1000, 3),
    purchasedLengthM: round(purchasedMm / 1000, 3),
    offcutLengthM: round(offcutMm / 1000, 3),
    reusableOffcuts: stock.filter((item) => item.reusable).length,
    salvageableOffcutList,
    wastePercent: purchasedMm > 0 ? round(((purchasedMm - exactMm) / purchasedMm) * 100, 1) : 0,
    errors,
    notes: [
      "Parts are sorted longest-first using Best-Fit Decreasing, with a bounded search for improvements on orders up to 28 cuts.",
      "Saw kerf is deducted between adjacent cuts on every board.",
      "Allow extra length if factory ends need squaring or if defects/knots must be trimmed out.",
    ],
  };
}

export interface LinearCutStarterProject {
  id: string;
  label: string;
  stockPresetId: string;
  parts: LinearCutPartInput[];
}

export const LINEAR_CUT_STARTERS: Record<MarketStandard, LinearCutStarterProject[]> = {
  us: [
    {
      id: "us-wall-framing",
      label: "8' Wall & Door Framing",
      stockPresetId: "us-2x4-8",
      parts: [
        { id: "studs", label: "Full Studs (92-5/8\")", lengthMm: 92.625 * MM_PER_INCH, quantity: 9 },
        { id: "king", label: "King Studs", lengthMm: 92.625 * MM_PER_INCH, quantity: 2 },
        { id: "jack", label: "Jack Studs (80\")", lengthMm: 80 * MM_PER_INCH, quantity: 2 },
        { id: "header", label: "Door Header (39\")", lengthMm: 39 * MM_PER_INCH, quantity: 2 },
        { id: "cripple", label: "Header Cripples (11-1/8\")", lengthMm: 11.125 * MM_PER_INCH, quantity: 3 },
        { id: "blocking", label: "Mid-span Blocking (14-1/2\")", lengthMm: 14.5 * MM_PER_INCH, quantity: 8 },
      ],
    },
    {
      id: "us-baseboard",
      label: "Bedroom Baseboard Trim",
      stockPresetId: "us-trim-12",
      parts: [
        { id: "w1", label: "North Wall", lengthMm: 12 * MM_PER_FOOT, quantity: 1 },
        { id: "w2", label: "South Wall", lengthMm: (11 * 12 + 8.5) * MM_PER_INCH, quantity: 1 },
        { id: "w3", label: "East Wall (to Door)", lengthMm: (7 * 12 + 4.25) * MM_PER_INCH, quantity: 1 },
        { id: "w4", label: "Closet Return", lengthMm: 38.75 * MM_PER_INCH, quantity: 2 },
        { id: "w5", label: "Hall Jamb Return", lengthMm: 22.5 * MM_PER_INCH, quantity: 2 },
      ],
    },
    {
      id: "us-workbench",
      label: "Garage Workbench Frame",
      stockPresetId: "us-2x4-8",
      parts: [
        { id: "rails", label: "Front/Back Rails (72\")", lengthMm: 72 * MM_PER_INCH, quantity: 4 },
        { id: "legs", label: "Corner Legs (34-1/2\")", lengthMm: 34.5 * MM_PER_INCH, quantity: 4 },
        { id: "stretchers", label: "Cross Stretchers (21\")", lengthMm: 21 * MM_PER_INCH, quantity: 6 },
      ],
    },
  ],
  uk: [
    {
      id: "uk-stud-wall",
      label: "CLS Partition Wall",
      stockPresetId: "uk-cls-2400",
      parts: [
        { id: "studs", label: "Vertical Studs", lengthMm: 2324, quantity: 7 },
        { id: "nogs", label: "Horizontal Noggins", lengthMm: 562, quantity: 8 },
        { id: "cripple", label: "Door Head Cripples", lengthMm: 340, quantity: 3 },
      ],
    },
    {
      id: "uk-skirting",
      label: "Living Room Skirting",
      stockPresetId: "uk-skirting-4200",
      parts: [
        { id: "w1", label: "Main Wall", lengthMm: 4120, quantity: 1 },
        { id: "w2", label: "Window Wall", lengthMm: 3680, quantity: 1 },
        { id: "w3", label: "Chimney Breast", lengthMm: 1450, quantity: 1 },
        { id: "w4", label: "Alcoves", lengthMm: 980, quantity: 2 },
        { id: "w5", label: "Door Returns", lengthMm: 420, quantity: 2 },
      ],
    },
  ],
  eu: [
    {
      id: "eu-cw-frame",
      label: "CW Partition Frame",
      stockPresetId: "eu-cw-3000",
      parts: [
        { id: "cw1", label: "CW Vertical Studs", lengthMm: 2680, quantity: 8 },
        { id: "cw2", label: "Door Lintel Profile", lengthMm: 1050, quantity: 2 },
        { id: "cw3", label: "Short Door Studs", lengthMm: 580, quantity: 2 },
      ],
    },
    {
      id: "eu-terrace",
      label: "Terrace Decking Run",
      stockPresetId: "eu-deck-4000",
      parts: [
        { id: "d1", label: "Full Span Boards", lengthMm: 3850, quantity: 6 },
        { id: "d2", label: "Step Landing", lengthMm: 1420, quantity: 4 },
        { id: "d3", label: "Side Fascia", lengthMm: 2150, quantity: 2 },
      ],
    },
  ],
};
