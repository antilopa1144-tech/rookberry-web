import { purchaseCeil } from "../engine/packaging";

export type SheetOrientation = "auto" | "horizontal" | "vertical";
export type ResolvedSheetOrientation = Exclude<SheetOrientation, "auto">;
export type SheetStagger = "aligned" | "half";

export interface SheetLayoutInput {
  surfaceWidthMm: number;
  surfaceHeightMm: number;
  sheetWidthMm: number;
  sheetLengthMm: number;
  orientation: SheetOrientation;
  preferredAutoOrientation?: ResolvedSheetOrientation;
  stagger: SheetStagger;
  layers: 1 | 2;
  jointGapMm: number;
  reservePercent: number;
}

export interface SheetPlacement {
  id: string;
  layer: number;
  row: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  whole: boolean;
}

export interface SheetLayerLayout {
  layer: number;
  placements: SheetPlacement[];
}

export interface SheetCutPlacement {
  pieceId: string;
  layer: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface SheetStockPlan {
  index: number;
  cuts: SheetCutPlacement[];
  usedAreaM2: number;
  offcutAreaM2: number;
  largestOffcut?: { widthMm: number; heightMm: number; areaM2: number };
}

export interface SheetOrientationComparison {
  orientation: ResolvedSheetOrientation;
  baseSheets: number;
  cutPieces: number;
  wastePercent: number;
}

export interface SheetLayoutResult {
  input: SheetLayoutInput;
  requestedOrientation: SheetOrientation;
  orientation: ResolvedSheetOrientation;
  orientedSheetWidthMm: number;
  orientedSheetHeightMm: number;
  layers: SheetLayerLayout[];
  stock: SheetStockPlan[];
  surfaceAreaM2: number;
  coveredAreaM2: number;
  netMaterialAreaM2: number;
  sheetAreaM2: number;
  layoutPieces: number;
  wholePlacements: number;
  cutPieces: number;
  baseSheets: number;
  reserveSheets: number;
  purchaseSheets: number;
  offcutAreaM2: number;
  wastePercent: number;
  comparisons: SheetOrientationComparison[];
  warnings: string[];
  notes: string[];
}

const EPSILON = 1e-9;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function visibleSegments(
  total: number,
  unit: number,
  offset: number,
  gap: number,
): Array<{ start: number; size: number }> {
  const segments: Array<{ start: number; size: number }> = [];
  let cursor = -offset;
  let guard = 0;
  while (cursor < total - EPSILON && guard < 10_000) {
    const start = Math.max(0, cursor);
    const end = Math.min(total, cursor + unit);
    if (end - start > EPSILON) {
      segments.push({ start, size: end - start });
    }
    cursor += unit + gap;
    guard += 1;
  }
  return segments;
}

function buildLayers(
  input: SheetLayoutInput,
  sheetWidth: number,
  sheetHeight: number,
): SheetLayerLayout[] {
  return Array.from({ length: input.layers }, (_, layerIndex) => {
    const layer = layerIndex + 1;
    const layerXShift = layerIndex === 0 ? 0 : sheetWidth / 2;
    const layerYShift =
      layerIndex === 0 || input.surfaceHeightMm <= sheetHeight
        ? 0
        : Math.min(406.4, sheetHeight / 2);
    const rows = visibleSegments(input.surfaceHeightMm, sheetHeight, layerYShift, input.jointGapMm);
    const placements: SheetPlacement[] = [];

    rows.forEach((row, rowIndex) => {
      const rowShift = input.stagger === "half" && rowIndex % 2 === 1 ? sheetWidth / 2 : 0;
      const xShift = (rowShift + layerXShift) % (sheetWidth + input.jointGapMm);
      const columns = visibleSegments(input.surfaceWidthMm, sheetWidth, xShift, input.jointGapMm);

      columns.forEach((column, columnIndex) => {
        const whole =
          Math.abs(column.size - sheetWidth) <= 0.5 &&
          Math.abs(row.size - sheetHeight) <= 0.5;
        placements.push({
          id: `L${layer}-R${rowIndex + 1}-P${columnIndex + 1}`,
          layer,
          row: rowIndex + 1,
          xMm: column.start,
          yMm: row.start,
          widthMm: column.size,
          heightMm: row.size,
          whole,
        });
      });
    });

    return { layer, placements };
  });
}

interface FreeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface MutableBin {
  cuts: SheetCutPlacement[];
  free: FreeRect[];
  usedArea: number;
}

function mergeFreeRectangles(rectangles: FreeRect[]): FreeRect[] {
  const result = rectangles.filter((rect) => rect.width > EPSILON && rect.height > EPSILON);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let a = 0; a < result.length; a += 1) {
      for (let b = a + 1; b < result.length; b += 1) {
        const first = result[a]!;
        const second = result[b]!;
        if (
          Math.abs(first.x - second.x) <= EPSILON &&
          Math.abs(first.width - second.width) <= EPSILON &&
          (Math.abs(first.y + first.height - second.y) <= EPSILON ||
            Math.abs(second.y + second.height - first.y) <= EPSILON)
        ) {
          result[a] = {
            x: first.x,
            y: Math.min(first.y, second.y),
            width: first.width,
            height: first.height + second.height,
          };
          result.splice(b, 1);
          merged = true;
          break outer;
        }
        if (
          Math.abs(first.y - second.y) <= EPSILON &&
          Math.abs(first.height - second.height) <= EPSILON &&
          (Math.abs(first.x + first.width - second.x) <= EPSILON ||
            Math.abs(second.x + second.width - first.x) <= EPSILON)
        ) {
          result[a] = {
            x: Math.min(first.x, second.x),
            y: first.y,
            width: first.width + second.width,
            height: first.height,
          };
          result.splice(b, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return result;
}

function placeIntoFreeRect(free: FreeRect, width: number, height: number): FreeRect[] {
  const remainingW = free.width - width;
  const remainingH = free.height - height;
  if (remainingW <= remainingH) {
    return [
      { x: free.x + width, y: free.y, width: remainingW, height },
      { x: free.x, y: free.y + height, width: free.width, height: remainingH },
    ];
  }
  return [
    { x: free.x + width, y: free.y, width: remainingW, height: free.height },
    { x: free.x, y: free.y + height, width, height: remainingH },
  ];
}

function packPieces(
  pieces: SheetPlacement[],
  sheetWidth: number,
  sheetHeight: number,
  sortMode: "area" | "height" | "width" = "area",
): SheetStockPlan[] {
  const sorted = [...pieces].sort((a, b) => {
    if (sortMode === "height") return b.heightMm - a.heightMm || b.widthMm - a.widthMm;
    if (sortMode === "width") return b.widthMm - a.widthMm || b.heightMm - a.heightMm;
    return (
      b.widthMm * b.heightMm - a.widthMm * a.heightMm ||
      Math.max(b.widthMm, b.heightMm) - Math.max(a.widthMm, a.heightMm)
    );
  });

  const bins: MutableBin[] = [];

  for (const piece of sorted) {
    let best: { bin: number; free: number; score: number } | undefined;
    bins.forEach((bin, binIndex) => {
      bin.free.forEach((free, freeIndex) => {
        if (piece.widthMm <= free.width + EPSILON && piece.heightMm <= free.height + EPSILON) {
          const score = free.width * free.height - piece.widthMm * piece.heightMm;
          if (!best || score < best.score) {
            best = { bin: binIndex, free: freeIndex, score };
          }
        }
      });
    });

    if (!best) {
      bins.push({
        cuts: [],
        free: [{ x: 0, y: 0, width: sheetWidth, height: sheetHeight }],
        usedArea: 0,
      });
      best = {
        bin: bins.length - 1,
        free: 0,
        score: sheetWidth * sheetHeight - piece.widthMm * piece.heightMm,
      };
    }

    const bin = bins[best.bin]!;
    const free = bin.free[best.free]!;
    bin.cuts.push({
      pieceId: piece.id,
      layer: piece.layer,
      xMm: round(free.x, 2),
      yMm: round(free.y, 2),
      widthMm: piece.widthMm,
      heightMm: piece.heightMm,
    });
    bin.usedArea += piece.widthMm * piece.heightMm;
    bin.free.splice(best.free, 1, ...placeIntoFreeRect(free, piece.widthMm, piece.heightMm));
    bin.free = mergeFreeRectangles(bin.free);
  }

  const sheetAreaMm2 = sheetWidth * sheetHeight;
  return bins.map((bin, index) => {
    const largest = [...bin.free].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return {
      index: index + 1,
      cuts: bin.cuts,
      usedAreaM2: round(bin.usedArea / 1_000_000, 3),
      offcutAreaM2: round((sheetAreaMm2 - bin.usedArea) / 1_000_000, 3),
      largestOffcut: largest
        ? {
            widthMm: round(largest.width, 1),
            heightMm: round(largest.height, 1),
            areaM2: round((largest.width * largest.height) / 1_000_000, 3),
          }
        : undefined,
    };
  });
}

interface OrientationCalculation {
  orientation: ResolvedSheetOrientation;
  sheetWidth: number;
  sheetHeight: number;
  layers: SheetLayerLayout[];
  stock: SheetStockPlan[];
  wholePlacements: number;
  cutPieces: number;
  wastePercent: number;
}

function calculateOrientation(
  input: SheetLayoutInput,
  orientation: ResolvedSheetOrientation,
): OrientationCalculation {
  const shortSide = Math.min(input.sheetWidthMm, input.sheetLengthMm);
  const longSide = Math.max(input.sheetWidthMm, input.sheetLengthMm);
  const sheetWidth = orientation === "vertical" ? shortSide : longSide;
  const sheetHeight = orientation === "vertical" ? longSide : shortSide;

  const layers = buildLayers(input, sheetWidth, sheetHeight);
  const pieces = layers.flatMap((layer) => layer.placements);
  const stock = (["area", "height", "width"] as const)
    .map((mode) => packPieces(pieces, sheetWidth, sheetHeight, mode))
    .sort((a, b) => a.length - b.length)[0]!;

  const coveredArea = pieces.reduce((sum, piece) => sum + piece.widthMm * piece.heightMm, 0);
  const purchasedArea = stock.length * sheetWidth * sheetHeight;

  return {
    orientation,
    sheetWidth,
    sheetHeight,
    layers,
    stock,
    wholePlacements: pieces.filter((piece) => piece.whole).length,
    cutPieces: pieces.filter((piece) => !piece.whole).length,
    wastePercent: purchasedArea > 0 ? ((purchasedArea - coveredArea) / purchasedArea) * 100 : 0,
  };
}

export function calculateSheetLayout(raw: SheetLayoutInput): SheetLayoutResult {
  const input: SheetLayoutInput = {
    surfaceWidthMm: clamp(raw.surfaceWidthMm, 300, 30_000),
    surfaceHeightMm: clamp(raw.surfaceHeightMm, 300, 30_000),
    sheetWidthMm: clamp(raw.sheetWidthMm, 300, 3_000),
    sheetLengthMm: clamp(raw.sheetLengthMm, 600, 6_000),
    orientation:
      raw.orientation === "horizontal" || raw.orientation === "vertical"
        ? raw.orientation
        : "auto",
    preferredAutoOrientation: raw.preferredAutoOrientation ?? "horizontal",
    stagger: raw.stagger === "aligned" ? "aligned" : "half",
    layers: raw.layers === 2 ? 2 : 1,
    jointGapMm: clamp(raw.jointGapMm, 0, 20),
    reservePercent: round(clamp(raw.reservePercent, 0, 30), 1),
  };

  const horizontal = calculateOrientation(input, "horizontal");
  const vertical = calculateOrientation(input, "vertical");
  const candidates = [horizontal, vertical];
  const pref = input.preferredAutoOrientation ?? "horizontal";

  const selected =
    input.orientation === "auto"
      ? [...candidates].sort((a, b) => {
          return (
            a.stock.length - b.stock.length ||
            (a.orientation === pref ? -1 : b.orientation === pref ? 1 : 0) ||
            a.wastePercent - b.wastePercent ||
            a.cutPieces - b.cutPieces
          );
        })[0]!
      : candidates.find((c) => c.orientation === input.orientation)!;

  const surfaceAreaM2 = (input.surfaceWidthMm * input.surfaceHeightMm) / 1_000_000;
  const coveredAreaM2 = surfaceAreaM2 * input.layers;
  const netMaterialAreaM2 = selected.layers
    .flatMap((l) => l.placements)
    .reduce((sum, p) => sum + (p.widthMm * p.heightMm) / 1_000_000, 0);
  const sheetAreaM2 = (input.sheetWidthMm * input.sheetLengthMm) / 1_000_000;
  const baseSheets = selected.stock.length;
  const reserveSheets = baseSheets > 0 ? purchaseCeil((baseSheets * input.reservePercent) / 100) : 0;
  const offcutAreaM2 = baseSheets * sheetAreaM2 - netMaterialAreaM2;

  const warnings: string[] = [];
  const narrowPieces = selected.layers
    .flatMap((l) => l.placements)
    .filter((p) => p.widthMm < 150 || p.heightMm < 150);

  if (narrowPieces.length > 0) {
    warnings.push(
      "Layout contains narrow strips under 6\" (150 mm). Adjust the starting seam or wall length if possible to avoid fragile slivers.",
    );
  }
  if (input.stagger === "aligned") {
    warnings.push(
      "Butt joints align in a straight grid. Stagger joints by half a sheet to reduce hairline cracking.",
    );
  }

  const notes = [
    "Cut pieces retain their long-axis orientation so tapered factory edges remain aligned.",
    selected.orientation === "horizontal"
      ? "Horizontal hanging reduces standing butt joints and bridges across multiple framing studs."
      : "Vertical hanging aligns tapered vertical seams along framing studs or metal profiles.",
    "Ensure every unsupported butt seam is backed by framing or nailers.",
  ];

  return {
    input,
    requestedOrientation: input.orientation,
    orientation: selected.orientation,
    orientedSheetWidthMm: selected.sheetWidth,
    orientedSheetHeightMm: selected.sheetHeight,
    layers: selected.layers,
    stock: selected.stock,
    surfaceAreaM2: round(surfaceAreaM2, 3),
    coveredAreaM2: round(coveredAreaM2, 3),
    netMaterialAreaM2: round(netMaterialAreaM2, 3),
    sheetAreaM2: round(sheetAreaM2, 3),
    layoutPieces: selected.layers.reduce((sum, l) => sum + l.placements.length, 0),
    wholePlacements: selected.wholePlacements,
    cutPieces: selected.cutPieces,
    baseSheets,
    reserveSheets,
    purchaseSheets: baseSheets + reserveSheets,
    offcutAreaM2: round(Math.max(0, offcutAreaM2), 3),
    wastePercent: round(selected.wastePercent, 1),
    comparisons: candidates.map((c) => ({
      orientation: c.orientation,
      baseSheets: c.stock.length,
      cutPieces: c.cutPieces,
      wastePercent: round(c.wastePercent, 1),
    })),
    warnings,
    notes,
  };
}
