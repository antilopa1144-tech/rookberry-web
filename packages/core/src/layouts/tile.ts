import { angledFit } from "./angled-surface";
import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import { pickOptimalSinglePack } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "../calculators/drywall";
import { SQFT_PER_M2, formatArea, formatMass, formatMm, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type TilePattern = "straight" | "offset-half" | "offset-third" | "diagonal";
export type TileStartMode = "center" | "edge";

export interface TilePreset {
  id: string;
  label: string;
  tileLengthMm: number;
  tileWidthMm: number;
  tileThicknessMm: number;
  defaultGroutMm: number;
  boxCoverageM2: number;
  pricePerBox: number;
}

export interface TileMarketStandard {
  market: MarketStandard;
  tiles: TilePreset[];
  defaultTileId: string;
  adhesiveBagKg: number;
  adhesiveBagLabel: string;
  groutBags: Array<{ weightKg: number; label: string; unitPrice: number }>;
  spacersPackCount: number;
  spacersPackLabel: string;
  defaultPrices: {
    adhesiveBag: number;
    spacersPack: number;
  };
}

export const TILE_STANDARDS: Record<MarketStandard, TileMarketStandard> = {
  us: {
    market: "us",
    tiles: [
      {
        id: "us-12x24",
        label: '12" × 24" Porcelain (Large Format)',
        tileLengthMm: 24 * MM_PER_INCH,
        tileWidthMm: 12 * MM_PER_INCH,
        tileThicknessMm: 9.5,
        defaultGroutMm: 0.125 * MM_PER_INCH, // 1/8"
        boxCoverageM2: 15.5 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-12x12",
        label: '12" × 12" Ceramic Floor Tile',
        tileLengthMm: 12 * MM_PER_INCH,
        tileWidthMm: 12 * MM_PER_INCH,
        tileThicknessMm: 8,
        defaultGroutMm: 0.1875 * MM_PER_INCH, // 3/16"
        boxCoverageM2: 15 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-18x18",
        label: '18" × 18" Square Tile (6/box)',
        tileLengthMm: 18 * MM_PER_INCH,
        tileWidthMm: 18 * MM_PER_INCH,
        tileThicknessMm: 8,
        defaultGroutMm: 0.125 * MM_PER_INCH,
        boxCoverageM2: 13.5 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-8x8",
        label: '8" × 8" Square Tile (27/box)',
        tileLengthMm: 8 * MM_PER_INCH,
        tileWidthMm: 8 * MM_PER_INCH,
        tileThicknessMm: 8,
        defaultGroutMm: 0.125 * MM_PER_INCH,
        boxCoverageM2: 12 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-6x24",
        label: '6" × 24" Plank Tile (12/box)',
        tileLengthMm: 24 * MM_PER_INCH,
        tileWidthMm: 6 * MM_PER_INCH,
        tileThicknessMm: 8,
        defaultGroutMm: 0.125 * MM_PER_INCH,
        boxCoverageM2: 12 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-4x4",
        label: '4" × 4" Square Tile (90/box)',
        tileLengthMm: 4 * MM_PER_INCH,
        tileWidthMm: 4 * MM_PER_INCH,
        tileThicknessMm: 8,
        defaultGroutMm: 0.125 * MM_PER_INCH,
        boxCoverageM2: 10 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-3x6-subway",
        label: '3" × 6" Subway Wall Tile',
        tileLengthMm: 6 * MM_PER_INCH,
        tileWidthMm: 3 * MM_PER_INCH,
        tileThicknessMm: 7.5,
        defaultGroutMm: 0.125 * MM_PER_INCH,
        boxCoverageM2: 12.5 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-6x36-plank",
        label: '6" × 36" Wood-Look Porcelain Plank',
        tileLengthMm: 36 * MM_PER_INCH,
        tileWidthMm: 6 * MM_PER_INCH,
        tileThicknessMm: 9.5,
        defaultGroutMm: 0.125 * MM_PER_INCH,
        boxCoverageM2: 15 / SQFT_PER_M2,
        pricePerBox: 0,
      },
      {
        id: "us-24x24",
        label: '24" × 24" Modern Square Tile',
        tileLengthMm: 24 * MM_PER_INCH,
        tileWidthMm: 24 * MM_PER_INCH,
        tileThicknessMm: 10,
        defaultGroutMm: 0.125 * MM_PER_INCH,
        boxCoverageM2: 1.44,
        pricePerBox: 0,
      },
    ],
    defaultTileId: "us-12x24",
    adhesiveBagKg: 22.68, // 50 lb thinset bag
    adhesiveBagLabel: "50 lb Modified Thinset Bag",
    groutBags: [
      { weightKg: 4.536, label: "10 lb Sanded Grout Bag", unitPrice: 0 },
      { weightKg: 11.34, label: "25 lb Sanded Grout Bag", unitPrice: 0 },
    ],
    spacersPackCount: 250,
    spacersPackLabel: "250-ct Tile Spacers / Clips",
    defaultPrices: {
      adhesiveBag: 0,
      spacersPack: 0,
    },
  },
  uk: {
    market: "uk",
    tiles: [
      {
        id: "uk-300x600",
        label: "300 × 600 mm Porcelain",
        tileLengthMm: 600,
        tileWidthMm: 300,
        tileThicknessMm: 9,
        defaultGroutMm: 3,
        boxCoverageM2: 1.44,
        pricePerBox: 0,
      },
      {
        id: "uk-600x600",
        label: "600 × 600 mm Large Format",
        tileLengthMm: 600,
        tileWidthMm: 600,
        tileThicknessMm: 10,
        defaultGroutMm: 3,
        boxCoverageM2: 1.44,
        pricePerBox: 0,
      },
      {
        id: "uk-100x300",
        label: "100 × 300 mm Metro Wall Tile",
        tileLengthMm: 300,
        tileWidthMm: 100,
        tileThicknessMm: 7.5,
        defaultGroutMm: 2.5,
        boxCoverageM2: 1.0,
        pricePerBox: 0,
      },
      {
        id: "uk-200x1200",
        label: "200 × 1200 mm Wood-Effect Plank",
        tileLengthMm: 1200,
        tileWidthMm: 200,
        tileThicknessMm: 9.5,
        defaultGroutMm: 3,
        boxCoverageM2: 1.44,
        pricePerBox: 0,
      },
    ],
    defaultTileId: "uk-300x600",
    adhesiveBagKg: 20,
    adhesiveBagLabel: "20 kg Flexible Tile Adhesive",
    groutBags: [
      { weightKg: 2.5, label: "2.5 kg Tile Grout Bag", unitPrice: 0 },
      { weightKg: 5, label: "5 kg Tile Grout Bag", unitPrice: 0 },
    ],
    spacersPackCount: 250,
    spacersPackLabel: "250-pk Tile Spacers",
    defaultPrices: {
      adhesiveBag: 0,
      spacersPack: 0,
    },
  },
  eu: {
    market: "eu",
    tiles: [
      {
        id: "eu-300x600",
        label: "300 × 600 mm Porcelain Gres",
        tileLengthMm: 600,
        tileWidthMm: 300,
        tileThicknessMm: 9,
        defaultGroutMm: 3,
        boxCoverageM2: 1.44,
        pricePerBox: 0,
      },
      {
        id: "eu-600x600",
        label: "600 × 600 mm Rectified Porcelain",
        tileLengthMm: 600,
        tileWidthMm: 600,
        tileThicknessMm: 10,
        defaultGroutMm: 2,
        boxCoverageM2: 1.44,
        pricePerBox: 0,
      },
      {
        id: "eu-200x1200",
        label: "200 × 1200 mm Timber Plank Gres",
        tileLengthMm: 1200,
        tileWidthMm: 200,
        tileThicknessMm: 9.5,
        defaultGroutMm: 2.5,
        boxCoverageM2: 1.44,
        pricePerBox: 0,
      },
      {
        id: "eu-100x200",
        label: "100 × 200 mm Ceramic Wall Tile",
        tileLengthMm: 200,
        tileWidthMm: 100,
        tileThicknessMm: 7.5,
        defaultGroutMm: 2.5,
        boxCoverageM2: 1.0,
        pricePerBox: 0,
      },
    ],
    defaultTileId: "eu-300x600",
    adhesiveBagKg: 25,
    adhesiveBagLabel: "25 kg C2TE S1 Tile Adhesive",
    groutBags: [
      { weightKg: 2, label: "2 kg Flexible Grout Bag", unitPrice: 0 },
      { weightKg: 5, label: "5 kg Flexible Grout Bag", unitPrice: 0 },
    ],
    spacersPackCount: 250,
    spacersPackLabel: "250-pk Tile Spacers",
    defaultPrices: {
      adhesiveBag: 0,
      spacersPack: 0,
    },
  },
};

export interface TileCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  roomLengthMm: number;
  roomWidthMm: number;
  tilePresetId: string;
  tileLengthMm: number;
  tileWidthMm: number;
  tileThicknessMm: number;
  groutWidthMm: number;
  pattern: TilePattern;
  startMode: TileStartMode;
  boxCoverageM2: number;
  scenario: ScenarioId;
  includeSupplies: boolean;
  includeWaterproofing?: boolean;
  includeLevelingClips?: boolean;
  edgeTrimLengthMm?: number;
  includeSiliconeCaulk?: boolean;
}

export interface TilePreviewCell {
  rowIndex: number;
  id: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  whole: boolean;
}

export interface DiagonalPreviewCell {
  id: string;
  cx: number;
  cy: number;
  whole: boolean;
}

export interface TileScenarioSummary {
  id: ScenarioId;
  label: string;
  effectiveWastePercent: number;
  purchaseTiles: number;
  purchaseBoxes: number;
  purchasedAreaM2: number;
}

export interface TileCalculatorResult {
  input: TileCalculatorInput;
  tilePreset: TilePreset;
  roomAreaM2: number;
  singleTileAreaM2: number;
  wholeTiles: number;
  cutTiles: number;
  baseTiles: number;
  cutEdges: {
    leftMm: number;
    rightMm: number;
    topMm: number;
    bottomMm: number;
  };
  hasNarrowSliver: boolean;
  previewCells: TilePreviewCell[];
  diagonalPreview: { halfDiagMm: number; cells: DiagonalPreviewCell[] } | null;
  previewTruncated: boolean;
  scenarios: Record<ScenarioId, TileScenarioSummary>;
  activeScenario: TileScenarioSummary;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

export interface TileRoomPreset {
  id: string;
  label: string;
  roomLengthMm: number;
  roomWidthMm: number;
}

export const TILE_ROOM_PRESETS: Record<MarketStandard, TileRoomPreset[]> = {
  us: [
    { id: "us-bath-5x8", label: "5×8 Bathroom Floor", roomLengthMm: 8 * MM_PER_FOOT, roomWidthMm: 5 * MM_PER_FOOT },
    { id: "us-kitchen-10x12", label: "10×12 Kitchen Floor", roomLengthMm: 12 * MM_PER_FOOT, roomWidthMm: 10 * MM_PER_FOOT },
    { id: "us-foyer-6x8", label: "6×8 Entry Foyer", roomLengthMm: 8 * MM_PER_FOOT, roomWidthMm: 6 * MM_PER_FOOT },
  ],
  uk: [
    { id: "uk-bath-24x18", label: "2.4×1.8 m Bathroom", roomLengthMm: 2400, roomWidthMm: 1800 },
    { id: "uk-kitchen-4x3", label: "4.0×3.0 m Kitchen", roomLengthMm: 4000, roomWidthMm: 3000 },
  ],
  eu: [
    { id: "eu-bath-25x20", label: "2.5×2.0 m Bathroom", roomLengthMm: 2500, roomWidthMm: 2000 },
    { id: "eu-kitchen-4x32", label: "4.0×3.2 m Kitchen", roomLengthMm: 4000, roomWidthMm: 3200 },
  ],
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round(v: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((v + Number.EPSILON) * f) / f;
}

export function tileAxisSegments(
  total: number,
  tileSize: number,
  gap: number,
  startMode: TileStartMode,
  rowShiftFraction = 0,
): Array<{ start: number; size: number; whole: boolean }> {
  const step = tileSize + gap;
  let offset = (rowShiftFraction * step) % step;
  if (startMode === "center") {
    // Center the fewest tiles that span the room, with grout only between tiles.
    const count = purchaseCeil((total + gap) / step);
    const centerShift = (total + gap - count * step) / 2;
    offset = (centerShift + rowShiftFraction * step) % step;
  }

  let cursor = offset;
  while (cursor > 1e-7) cursor -= step;

  const segs: Array<{ start: number; size: number; whole: boolean }> = [];
  let guard = 0;
  while (cursor < total - 1e-7 && guard < 2000) {
    const s = Math.max(0, cursor);
    const e = Math.min(total, cursor + tileSize);
    if (e - s > 1e-7) {
      const size = e - s;
      const whole = Math.abs(size - tileSize) < 1e-7;
      segs.push({ start: s, size, whole });
    }
    cursor += step;
    guard += 1;
  }
  return segs;
}

export function createDefaultTileInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): TileCalculatorInput {
  const std = TILE_STANDARDS[marketStandard];
  const tile = std.tiles.find((t) => t.id === std.defaultTileId) ?? std.tiles[0]!;
  const room = TILE_ROOM_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    roomLengthMm: room.roomLengthMm,
    roomWidthMm: room.roomWidthMm,
    tilePresetId: tile.id,
    tileLengthMm: tile.tileLengthMm,
    tileWidthMm: tile.tileWidthMm,
    tileThicknessMm: tile.tileThicknessMm,
    groutWidthMm: tile.defaultGroutMm,
    pattern: "offset-half",
    startMode: "center",
    boxCoverageM2: tile.boxCoverageM2,
    scenario: "recommended",
    includeSupplies: true,
    includeWaterproofing: false,
    includeLevelingClips: Math.max(tile.tileLengthMm, tile.tileWidthMm) >= 380,
    edgeTrimLengthMm: 0,
    includeSiliconeCaulk: true,
  };
}

export function computeTile(raw: TileCalculatorInput): TileCalculatorResult {
  const std = TILE_STANDARDS[raw.marketStandard];
  const tilePreset = std.tiles.find((t) => t.id === raw.tilePresetId) ?? std.tiles[0]!;

  const roomLengthMm = clamp(raw.roomLengthMm, 300, 30_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 300, 30_000);
  const tileLengthMm = clamp(raw.tileLengthMm, 50, 2_400);
  const tileWidthMm = clamp(raw.tileWidthMm, 50, 2_400);
  const tileThicknessMm = clamp(raw.tileThicknessMm, 3, 30);
  const groutWidthMm = clamp(raw.groutWidthMm, 0, 20);
  const boxCoverageM2 = clamp(raw.boxCoverageM2, 0.1, 20);
  const includeWaterproofing = raw.includeWaterproofing ?? false;
  const includeLevelingClips =
    raw.includeLevelingClips ?? (Math.max(tileLengthMm, tileWidthMm) >= 380);
  const edgeTrimLengthMm = clamp(raw.edgeTrimLengthMm ?? 0, 0, 50_000);
  const includeSiliconeCaulk = raw.includeSiliconeCaulk ?? true;

  const roomAreaM2 = (roomLengthMm * roomWidthMm) / 1_000_000;
  const singleTileAreaM2 = (tileLengthMm * tileWidthMm) / 1_000_000;

  let wholeTiles = 0;
  let cutTiles = 0;
  let baseTiles = 0;
  const previewCells: TilePreviewCell[] = [];
  let diagonalPreview: { halfDiagMm: number; cells: DiagonalPreviewCell[] } | null = null;
  let previewTruncated = false;

  let leftEdgeMin = tileLengthMm;
  let rightEdgeMin = tileLengthMm;
  let topEdgeMin = tileWidthMm;
  let bottomEdgeMin = tileWidthMm;

  if (raw.pattern === "diagonal") {
    // Rotate the two independent pitches. A rectangular tile remains rectangular.
    const pitchU = tileLengthMm + groutWidthMm;
    const pitchV = tileWidthMm + groutWidthMm;
    const cells: DiagonalPreviewCell[] = [];
    const first = Math.floor(-roomLengthMm * Math.SQRT1_2 / pitchV);
    const last = Math.ceil(roomWidthMm * Math.SQRT1_2 / pitchV);
    const cols = Math.ceil((roomLengthMm + roomWidthMm) * Math.SQRT1_2 / pitchU);
    for (let r = first; r <= last; r++) {
      for (let c = 0; c <= cols; c++) {
        const cx = (c * pitchU - r * pitchV) * Math.SQRT1_2;
        const cy = (c * pitchU + r * pitchV) * Math.SQRT1_2;
        const fit = angledFit(cx, cy, tileLengthMm, tileWidthMm, roomLengthMm, roomWidthMm);
        if (fit === "outside") continue;
        const whole = fit === "whole";
        if (whole) wholeTiles++;
        else cutTiles++;
        if (cells.length < 700) cells.push({ id: `d-${r}-${c}`, cx, cy, whole });
        else previewTruncated = true;
      }
    }
    diagonalPreview = { halfDiagMm: Math.hypot(tileLengthMm, tileWidthMm) / 2, cells };
    baseTiles = purchaseCeil((roomAreaM2 / singleTileAreaM2) * 1.05);
    // Angled cuts have no common straight border width.
    leftEdgeMin = rightEdgeMin = topEdgeMin = bottomEdgeMin = 0;
  } else {
    const rowSegs = tileAxisSegments(roomWidthMm, tileWidthMm, groutWidthMm, raw.startMode, 0);
    if (rowSegs.length > 0) {
      topEdgeMin = rowSegs[0]!.size;
      bottomEdgeMin = rowSegs[rowSegs.length - 1]!.size;
    }

    let cutAreaReuseSum = 0;
    rowSegs.forEach((rowSeg, rIdx) => {
      const shiftFrac =
        raw.pattern === "offset-half"
          ? (rIdx % 2) * 0.5
          : raw.pattern === "offset-third"
            ? ((rIdx % 3) / 3)
            : 0;
      const colSegs = tileAxisSegments(roomLengthMm, tileLengthMm, groutWidthMm, raw.startMode, shiftFrac);
      if (colSegs.length > 0) {
        leftEdgeMin = Math.min(leftEdgeMin, colSegs[0]!.size);
        rightEdgeMin = Math.min(rightEdgeMin, colSegs[colSegs.length - 1]!.size);
      }

      colSegs.forEach((colSeg, cIdx) => {
        const isWhole = rowSeg.whole && colSeg.whole;
        if (isWhole) {
          wholeTiles += 1;
        } else {
          cutTiles += 1;
          cutAreaReuseSum += (colSeg.size * rowSeg.size) / (tileLengthMm * tileWidthMm);
        }
        if (previewCells.length < 900) {
          previewCells.push({
            id: `t-${rIdx}-${cIdx}`,
            rowIndex: rIdx,
            xMm: colSeg.start,
            yMm: rowSeg.start,
            widthMm: colSeg.size,
            heightMm: rowSeg.size,
            whole: isWhole,
          });
        } else {
          previewTruncated = true;
        }
      });
    });

    // Cut pieces < 50% of a tile often waste the remainder; conservative whole+half-reuse rule
    baseTiles = Math.max(1, wholeTiles + purchaseCeil(Math.max(cutAreaReuseSum * 1.15, cutTiles * 0.6)));
  }

  const patternExtraWaste = raw.pattern === "diagonal" ? 5 : 0;

  const scenarios = (["tight", "recommended", "safe"] as const).reduce(
    (acc, id) => {
      const wastePct = SCENARIOS[id].wastePercent + patternExtraWaste;
      const purchaseTiles = Math.max(1, purchaseCeil(baseTiles * (1 + wastePct / 100)));
      const purchaseAreaM2 = purchaseTiles * singleTileAreaM2;
      const purchaseBoxes = Math.max(1, purchaseCeil(purchaseAreaM2 / boxCoverageM2));
      acc[id] = {
        id,
        label:
          patternExtraWaste > 0
            ? `${SCENARIOS[id].id === "tight" ? "Tight" : SCENARIOS[id].id === "recommended" ? "Recommended" : "Safe"} (+${wastePct}%)`
            : SCENARIOS[id].label,
        effectiveWastePercent: wastePct,
        purchaseTiles,
        purchaseBoxes,
        purchasedAreaM2: round(purchaseBoxes * boxCoverageM2, 2),
      };
      return acc;
    },
    {} as Record<ScenarioId, TileScenarioSummary>,
  );

  if (scenarios.recommended.purchaseBoxes < scenarios.tight.purchaseBoxes) {
    scenarios.recommended.purchaseBoxes = scenarios.tight.purchaseBoxes;
  }
  if (scenarios.safe.purchaseBoxes < scenarios.recommended.purchaseBoxes) {
    scenarios.safe.purchaseBoxes = scenarios.recommended.purchaseBoxes;
  }

  const activeScenario = scenarios[raw.scenario];
  const hasNarrowSliver =
    raw.pattern !== "diagonal" &&
    (leftEdgeMin < 50 || rightEdgeMin < 50 || topEdgeMin < 50 || bottomEdgeMin < 50);

  const materials: MaterialLineItem[] = [
    {
      id: "tile-boxes",
      category: "sheets",
      name: tilePreset.label,
      subtitle: `${activeScenario.purchaseTiles} tiles (~${formatArea(activeScenario.purchasedAreaM2, raw.unitSystem)}) · ${activeScenario.label}`,
      exactQtyLabel: `${baseTiles} tiles (${formatArea(roomAreaM2, raw.unitSystem)})`,
      purchaseCount: activeScenario.purchaseBoxes,
      purchaseUnitLabel: activeScenario.purchaseBoxes === 1 ? "box" : "boxes",
      packSizeLabel: `${formatArea(boxCoverageM2, raw.unitSystem)}/box`,
      defaultUnitPrice: 0,
      affiliateQuery: `${tilePreset.label} floor tile`,
    },
  ];

  if (raw.includeSupplies) {
    const isLargeFormat = Math.max(tileLengthMm, tileWidthMm) > 350;
    const adhesiveKgPerM2 = isLargeFormat ? 6.5 : 4.5;
    const adhesiveKg = roomAreaM2 * adhesiveKgPerM2 * 1.1;
    const adhesiveBags = Math.max(1, purchaseCeil(adhesiveKg / std.adhesiveBagKg));

    const groutFraction =
      ((tileLengthMm + tileWidthMm + groutWidthMm) * groutWidthMm) /
      ((tileLengthMm + groutWidthMm) * (tileWidthMm + groutWidthMm));
    const groutKg = roomAreaM2 * groutFraction * tileThicknessMm * 1.6 * 1.15;
    const groutPlan = pickOptimalSinglePack(
      groutKg,
      std.groutBags.map((g) => ({ size: g.weightKg, label: g.label, unitPrice: g.unitPrice })),
    );

    const spacersNeeded = Math.max(50, (wholeTiles + cutTiles) * 4);
    const spacerPacks = Math.max(1, purchaseCeil(spacersNeeded / std.spacersPackCount));

    materials.push(
      {
        id: "tile-adhesive",
        category: "finishing",
        name: std.adhesiveBagLabel,
        subtitle: isLargeFormat
          ? "Large-format trowel + back-buttering rate (~6.5 kg/m² +10%)"
          : "Standard notched trowel coverage (~4.5 kg/m² +10%)",
        exactQtyLabel: formatMass(adhesiveKg, raw.marketStandard),
        purchaseCount: adhesiveBags,
        purchaseUnitLabel: adhesiveBags === 1 ? "bag" : "bags",
        packSizeLabel: formatMass(std.adhesiveBagKg, raw.marketStandard),
        defaultUnitPrice: 0,
        affiliateQuery: std.adhesiveBagLabel,
      },
      {
        id: "tile-grout",
        category: "finishing",
        name: groutPlan.option.label,
        subtitle: `Joint width ${formatMm(groutWidthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}, ${tileThicknessMm} mm depth (+15%)`,
        exactQtyLabel: formatMass(groutKg, raw.marketStandard),
        purchaseCount: Math.max(1, groutPlan.count),
        purchaseUnitLabel: groutPlan.count === 1 ? "bag" : "bags",
        packSizeLabel: groutPlan.option.label,
        defaultUnitPrice: 0,
        affiliateQuery: "tile grout bag",
      },
      {
        id: "tile-spacers",
        category: "fasteners",
        name: std.spacersPackLabel,
        subtitle: `~4 spacers per tile joint`,
        exactQtyLabel: `${spacersNeeded.toLocaleString("en-US")} pcs`,
        purchaseCount: spacerPacks,
        purchaseUnitLabel: spacerPacks === 1 ? "pack" : "packs",
        packSizeLabel: `${std.spacersPackCount} pcs/pack`,
        defaultUnitPrice: 0,
        affiliateQuery: "tile spacers leveling clips",
      },
    );

    if (includeLevelingClips) {
      const clipPlan = Math.max(1, purchaseCeil(spacersNeeded / 100));
      const wedgeCount = Math.max(100, Math.min(250, purchaseCeil(spacersNeeded * 0.35)));
      materials.push({
        id: "tile-leveling-clips",
        category: "fasteners",
        name: "Tile Lippage Leveling Clips (100-ct) + Wedges",
        subtitle: `Anti-lippage flat clips (~${spacersNeeded.toLocaleString("en-US")} clips + ${wedgeCount} reusable wedges)`,
        exactQtyLabel: `${spacersNeeded.toLocaleString("en-US")} clips`,
        purchaseCount: clipPlan,
        purchaseUnitLabel: clipPlan === 1 ? "bag" : "bags",
        packSizeLabel: "100 clips/bag",
        defaultUnitPrice: 0,
        affiliateQuery: "tile leveling system clips wedges",
      });
    }

    if (includeSiliconeCaulk) {
      const perimeterM = (2 * (roomLengthMm + roomWidthMm)) / 1000;
      const caulkTubes = Math.max(1, purchaseCeil(perimeterM / 9));
      materials.push({
        id: "tile-silicone",
        category: "finishing",
        name: "100% Silicone Perimeter Movement Sealant (Match Grout)",
        subtitle: `Flexible expansion joint caulk around ${perimeterM.toFixed(1)} m wall/tub perimeter`,
        exactQtyLabel: `${perimeterM.toFixed(1)} m`,
        purchaseCount: caulkTubes,
        purchaseUnitLabel: caulkTubes === 1 ? "tube" : "tubes",
        packSizeLabel: "10.1 oz / 300 ml",
        defaultUnitPrice: 0,
        affiliateQuery: "100 silicone sanded tile caulk",
      });
    }
  }

  if (includeWaterproofing) {
    const rollM2 = raw.marketStandard === "us" ? 5.0 : 5.0; // 54 sq ft / 5 m2 Ditra or RedGard gallon
    const membraneUnits = Math.max(1, purchaseCeil((roomAreaM2 * 1.1) / rollM2));
    materials.push({
      id: "tile-waterproofing",
      category: "finishing",
      name: raw.marketStandard === "us"
        ? "Uncoupling & Waterproofing Membrane (54 sq ft / 5 m² Roll)"
        : "Tank / Uncoupling Waterproofing Membrane (5 m² Roll)",
      subtitle: `Crack-isolation & wet-area barrier (+10% seams)`,
      exactQtyLabel: formatArea(roomAreaM2 * 1.1, raw.unitSystem),
      purchaseCount: membraneUnits,
      purchaseUnitLabel: membraneUnits === 1 ? "roll" : "rolls",
      packSizeLabel: raw.marketStandard === "us" ? "54 sq ft roll" : "5.0 m² roll",
      defaultUnitPrice: 0,
      affiliateQuery: "tile uncoupling waterproofing membrane roll",
    });
  }

  if (edgeTrimLengthMm > 0) {
    const stickMm = raw.marketStandard === "us" ? 2438 : 2500; // 8 ft Schluter profile or 2.5 m EU trim
    const trimPieces = Math.max(1, purchaseCeil((edgeTrimLengthMm * 1.08) / stickMm));
    materials.push({
      id: "tile-edge-trim",
      category: "finishing",
      name: `Brushed Aluminum Tile Edge Trim Profile (${tileThicknessMm >= 10 ? "12 mm" : "10 mm"})`,
      subtitle: `Exposed edges + miter cuts (${(edgeTrimLengthMm / 1000).toFixed(1)} m +8%)`,
      exactQtyLabel: formatMm(edgeTrimLengthMm, raw.unitSystem, { metricUnit: "m" }),
      purchaseCount: trimPieces,
      purchaseUnitLabel: trimPieces === 1 ? "profile" : "profiles",
      packSizeLabel: raw.marketStandard === "us" ? "8 ft strip" : "2.5 m strip",
      defaultUnitPrice: 0,
      affiliateQuery: "brushed aluminum tile edge trim profile",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Net surface area",
      formula: `${formatMm(roomLengthMm, raw.unitSystem)} × ${formatMm(roomWidthMm, raw.unitSystem)}`,
      result: formatArea(roomAreaM2, raw.unitSystem),
    },
    {
      step: "2. Layout grid & cut pieces",
      formula: raw.pattern === "diagonal"
        ? `${wholeTiles} whole and ${cutTiles} cut pieces at 45°. Base estimate = ceil(room area ÷ tile area × 1.05) before scenario waste.`
        : `${wholeTiles} whole + ${cutTiles} cut pieces (${raw.pattern}, ${raw.startMode} start). Base allows for offcut reuse.`,
      result: `${baseTiles} base tiles`,
    },
    {
      step: "3. Add pattern waste & round to store boxes",
      formula: `${baseTiles} × ${(1 + activeScenario.effectiveWastePercent / 100).toFixed(2)} = ${activeScenario.purchaseTiles} tiles × ${formatArea(singleTileAreaM2, raw.unitSystem)}/tile ÷ ${formatArea(boxCoverageM2, raw.unitSystem)}/box`,
      result: `${activeScenario.purchaseBoxes} boxes`,
    },
  ];

  const warnings: string[] = [];
  if (hasNarrowSliver) {
    warnings.push(
      raw.startMode === "edge"
        ? `Narrow border cut under 2" (50 mm) detected along a wall. Switch to "Balanced Center" start to split edge cuts evenly.`
        : `Edge cut is under 2" (50 mm). Try shifting your start line by half a tile width to avoid fragile slivers.`,
    );
  }
  if ((raw.pattern === "offset-half") && Math.max(tileLengthMm, tileWidthMm) >= 600 && tileLengthMm / tileWidthMm >= 2.5) {
    warnings.push(
      "Long plank tiles (≥24\" / 600 mm) often have slight bow — use 1/3 stagger instead of 50% brick offset to prevent lippage.",
    );
  }

  return {
    input: {
      ...raw,
      roomLengthMm,
      roomWidthMm,
      tileLengthMm,
      tileWidthMm,
      tileThicknessMm,
      groutWidthMm,
      boxCoverageM2,
      includeWaterproofing,
      includeLevelingClips,
      edgeTrimLengthMm,
      includeSiliconeCaulk,
    },
    tilePreset,
    roomAreaM2,
    singleTileAreaM2,
    wholeTiles,
    cutTiles,
    baseTiles,
    cutEdges: {
      leftMm: round(leftEdgeMin, 1),
      rightMm: round(rightEdgeMin, 1),
      topMm: round(topEdgeMin, 1),
      bottomMm: round(bottomEdgeMin, 1),
    },
    hasNarrowSliver,
    previewCells,
    diagonalPreview,
    previewTruncated,
    scenarios,
    activeScenario,
    materials,
    mathProof,
    warnings,
  };
}
