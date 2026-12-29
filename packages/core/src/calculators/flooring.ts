import { purchaseCeil } from "../engine/packaging";
import { angledFit } from "../layouts/angled-surface";
import type { MarketStandard, UnitSystem } from "../types/region";
import type { ScenarioId } from "../engine/scenarios";
import { formatArea, formatMm, MM_PER_FOOT, SQFT_PER_M2 } from "../units/dimension";

export interface FlooringScenario {
  mode: ScenarioId;
  label: string;
  wastePercent: number;
  exactQuantity: number;
  purchaseQuantity: number;
  unitLabel: string;
  assumption: string;
}

export interface FlooringMaterialItem {
  id: string;
  name: string;
  category: string;
  exactQtyLabel: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
  packSizeLabel: string;
  defaultUnitPrice: number;
}

export const US_FLOOR_ROOMS = ([[10, 10], [10, 12], [12, 12], [12, 16], [15, 15]] as const).map(([width, length]) => ({
  label: `${width}×${length} ft`,
  roomWidthMm: width * MM_PER_FOOT,
  roomLengthMm: length * MM_PER_FOOT,
}));

export type FlooringMaterialType = "lvp" | "laminate" | "hardwood" | "engineered";
export type FlooringPattern = "random" | "third" | "half" | "diagonal" | "herringbone";
export type FlooringRoomShape = "rect" | "l_shape";
export type FlooringDirection = "lengthwise" | "widthwise";

export interface FlooringPreset {
  id: string;
  market: MarketStandard;
  material: FlooringMaterialType;
  label: string;
  shortLabel: string;
  plankWidthMm: number;
  plankLengthMm: number;
  boxCoverageM2: number;
  planksPerBox: number;
  defaultPricePerBox: number;
  defaultUnderlaymentIncluded: boolean;
}

export const FLOORING_PRESETS: FlooringPreset[] = [
  // US Imperial presets
  {
    id: "us-lvp-7x48",
    market: "us",
    material: "lvp",
    label: '7" × 48" SPC Click LVP (20 sq ft/box)',
    shortLabel: '7"×48" LVP (20 ft²)',
    plankWidthMm: 178,
    plankLengthMm: 1219,
    boxCoverageM2: 20 / SQFT_PER_M2,
    planksPerBox: 8,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: false,
  },
  {
    id: "us-lam-75x48",
    market: "us",
    material: "laminate",
    label: '7-1/2" × 48" 12mm AC4 Laminate (19.9 sq ft/box)',
    shortLabel: '7.5"×48" Laminate',
    plankWidthMm: 190,
    plankLengthMm: 1219,
    boxCoverageM2: 19.9 / SQFT_PER_M2,
    planksPerBox: 8,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: true,
  },
  {
    id: "us-hw-325",
    market: "us",
    material: "hardwood",
    label: '3-1/4" Solid White Oak Hardwood (20 sq ft/carton)',
    shortLabel: '3-1/4" Solid Oak',
    plankWidthMm: 83,
    plankLengthMm: 1829,
    boxCoverageM2: 1.858,
    planksPerBox: 12,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: true,
  },
  {
    id: "us-eng-5",
    market: "us",
    material: "engineered",
    label: '5" × 48" Engineered Hardwood (25 sq ft/box)',
    shortLabel: '5"×48" Eng. Oak',
    plankWidthMm: 127,
    plankLengthMm: 1219,
    boxCoverageM2: 2.323,
    planksPerBox: 15,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: true,
  },
  // UK Metric presets
  {
    id: "uk-lvp-180",
    market: "uk",
    material: "lvp",
    label: "180 × 1220 mm Click LVT (2.20 m²/pack)",
    shortLabel: "180×1220 Click LVT",
    plankWidthMm: 180,
    plankLengthMm: 1220,
    boxCoverageM2: 2.196,
    planksPerBox: 10,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: false,
  },
  {
    id: "uk-lam-192",
    market: "uk",
    material: "laminate",
    label: "192 × 1285 mm 12mm AC4 Laminate (1.48 m²/pack)",
    shortLabel: "192×1285 Laminate",
    plankWidthMm: 192,
    plankLengthMm: 1285,
    boxCoverageM2: 1.48,
    planksPerBox: 6,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: true,
  },
  {
    id: "uk-eng-190",
    market: "uk",
    material: "engineered",
    label: "190 × 1900 mm Engineered Oak (2.17 m²/pack)",
    shortLabel: "190×1900 Eng. Oak",
    plankWidthMm: 190,
    plankLengthMm: 1900,
    boxCoverageM2: 2.166,
    planksPerBox: 6,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: true,
  },
  // EU Metric presets
  {
    id: "eu-lvp-180",
    market: "eu",
    material: "lvp",
    label: "180 × 1220 mm Click Vinyl SPC (2.20 m²/pack)",
    shortLabel: "180×1220 Click Vinyl",
    plankWidthMm: 180,
    plankLengthMm: 1220,
    boxCoverageM2: 2.196,
    planksPerBox: 10,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: false,
  },
  {
    id: "eu-lam-193",
    market: "eu",
    material: "laminate",
    label: "193 × 1380 mm AC4 Laminate (2.13 m²/pack)",
    shortLabel: "193×1380 Laminate",
    plankWidthMm: 193,
    plankLengthMm: 1380,
    boxCoverageM2: 2.131,
    planksPerBox: 8,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: true,
  },
  {
    id: "eu-eng-190",
    market: "eu",
    material: "engineered",
    label: "190 × 1900 mm 3-Layer Parquet (2.17 m²/pack)",
    shortLabel: "190×1900 Parquet",
    plankWidthMm: 190,
    plankLengthMm: 1900,
    boxCoverageM2: 2.166,
    planksPerBox: 6,
    defaultPricePerBox: 0,
    defaultUnderlaymentIncluded: true,
  },
];

export const FLOORING_PATTERN_WASTE: Record<
  FlooringPattern,
  { label: string; tight: number; recommended: number; safe: number; description: string }
> = {
  random: {
    label: "Random / Running Stagger",
    tight: 5,
    recommended: 10,
    safe: 15,
    description: "Start next row with previous row offcut (≥ 12\" / 300 mm). Lowest waste.",
  },
  third: {
    label: "1/3 Ashlar Stagger",
    tight: 7,
    recommended: 10,
    safe: 15,
    description: "Clean architectural joint rhythm; ideal for wide click LVP and laminate.",
  },
  half: {
    label: "1/2 Brick Bond",
    tight: 8,
    recommended: 12,
    safe: 17,
    description: "Classic 50% stagger; avoid on uneven subfloors or long warped boards.",
  },
  diagonal: {
    label: "45° Diagonal Layout",
    tight: 12,
    recommended: 15,
    safe: 20,
    description: "Angled border cuts on every wall increase offcut waste.",
  },
  herringbone: {
    label: "Herringbone Pattern",
    tight: 15,
    recommended: 20,
    safe: 25,
    description: "Requires A/B click planks or tongue-and-groove; heavy perimeter trimming.",
  },
};

export interface FlooringInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  presetId: string;
  roomShape: FlooringRoomShape;
  roomLengthMm: number;
  roomWidthMm: number;
  cutoutLengthMm: number;
  cutoutWidthMm: number;
  plankWidthMm: number;
  plankLengthMm: number;
  boxCoverageM2: number;
  pattern: FlooringPattern;
  layDirection: FlooringDirection;
  expansionGapMm: number;
  balanceEdges?: boolean;
  includeUnderlayment: boolean;
  includeQuarterRound: boolean;
  doorwayCount: number;
  wasteMode: ScenarioId;
  includeSelfLeveler?: boolean;
  includeVaporBarrier?: boolean;
  stairNosingCount?: number;
}

export interface FlooringPiece {
  id: number;
  cxMm: number;
  cyMm: number;
  lengthMm: number;
  widthMm: number;
  rotationRad: number;
  whole: boolean;
  rowIndex: number;
}

export interface FlooringResult {
  input: FlooringInput;
  preset: FlooringPreset;
  netAreaM2: number;
  perimeterM: number;
  coursesCount: number;
  lastRowWidthMm: number;
  narrowRipWarning: boolean;
  pieces: FlooringPiece[];
  previewTruncated: boolean;
  wholePiecesCount: number;
  cutPiecesCount: number;
  scenarios: Record<ScenarioId, FlooringScenario>;
  activeScenario: FlooringScenario;
  boxesToOrder: number;
  totalCoverageM2: number;
  underlaymentRolls: number;
  transitionStrips: number;
  quarterRoundSticks: number;
  materials: FlooringMaterialItem[];
  proofSteps: string[];
  estimatedCost: number;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

const PREVIEW_LIMIT = 2400;
function generateFlooringPieces(input: FlooringInput, firstRowWidthMm: number): FlooringPiece[] {
  const MAX_PIECES = PREVIEW_LIMIT + 1;
  const gap = Math.max(0, input.expansionGapMm);
  const L = input.roomLengthMm;
  const W = input.roomWidthMm;
  const minX = gap;
  const maxX = Math.max(minX + 100, L - gap);
  const minY = gap;
  const maxY = Math.max(minY + 100, W - gap);

  const isL = input.roomShape === "l_shape" && input.cutoutLengthMm > 0 && input.cutoutWidthMm > 0;
  const cutX = maxX - input.cutoutLengthMm;
  const cutY = maxY - input.cutoutWidthMm;

  const pieces: FlooringPiece[] = [];
  let id = 0;

  if (input.pattern === "diagonal" || input.pattern === "herringbone") {
    const len = input.plankLengthMm;
    const wid = input.plankWidthMm;
    const add = (cxMm: number, cyMm: number, rowIndex: number, across = false) => {
      const fit = angledFit(cxMm, cyMm, across ? wid : len, across ? len : wid,
        L, W, gap, input.cutoutLengthMm, input.cutoutWidthMm);
      if (fit === "outside" || pieces.length >= MAX_PIECES) return;
      pieces.push({
        id: id++, cxMm, cyMm, lengthMm: len, widthMm: wid,
        rotationRad: across ? -Math.PI / 4 : Math.PI / 4, whole: fit === "whole", rowIndex,
      });
    };
    if (input.pattern === "diagonal") {
      // Project the room onto the along-board and across-board axes.
      for (let row = 0, v = -L * Math.SQRT1_2; v < W * Math.SQRT1_2 && pieces.length < MAX_PIECES; row++, v += wid) {
        const shift = ((row * 37) % 100) / 100 * len;
        for (let u = -shift; u < (L + W) * Math.SQRT1_2; u += len) {
          add((u + len / 2 - v - wid / 2) * Math.SQRT1_2,
              (u + len / 2 + v + wid / 2) * Math.SQRT1_2, row);
        }
      }
    } else {
      // One interlocking A/B pair repeats every √2 widths across and √2 lengths down.
      const dx = Math.SQRT2 * wid;
      const dy = Math.SQRT2 * len;
      const reach = (len + wid) * Math.SQRT1_2 / 2;
      for (let row = 0, y = -dy; y < W + reach && pieces.length < MAX_PIECES; row++, y += dy) {
        for (let x = -reach; x < L + reach; x += dx) {
          add(x, y, row);
          add(x + dx / 2, y + dy / 2, row, true);
        }
      }
    }
    return pieces;
  }

  // Orthogonal staggered rows: random, third, half (lengthwise or widthwise)
  const lengthwise = input.layDirection === "lengthwise";
  const pLen = input.plankLengthMm;
  const pWid = input.plankWidthMm;
  const runStart = lengthwise ? minX : minY;
  const runEnd = lengthwise ? maxX : maxY;
  const acrossStart = lengthwise ? minY : minX;
  const acrossEnd = lengthwise ? maxY : maxX;

  let rowIdx = 0;
  let runningOffset = 0;

  let a0 = acrossStart;
  while (a0 < acrossEnd - 1e-7 && pieces.length < MAX_PIECES) {
    const a1 = Math.min(acrossEnd, a0 + (rowIdx === 0 ? firstRowWidthMm : pWid));
    const segW = a1 - a0;
    const widthClipped = segW < pWid - 1e-7;

    let stagger = 0;
    if (input.pattern === "half") {
      stagger = (rowIdx % 2) * (pLen * 0.5);
    } else if (input.pattern === "third") {
      stagger = (rowIdx % 3) * (pLen / 3);
    } else {
      // Prefer an offcut only if it leaves useful ends and separates adjacent joints.
      const run = runEnd - runStart;
      const previous = runningOffset;
      const target = Math.min(300, pLen / 4);
      let best = -1;
      const reuse = (run + previous) % pLen;
      for (let k = 0; k <= 32; k++) {
        const shift = k === 0 ? (rowIdx ? reuse : 0) : ((k * 17 + rowIdx * 11) % 32) * pLen / 32;
        const diff = Math.abs(previous - shift);
        const separation = rowIdx ? Math.min(diff, pLen - diff) : pLen;
        const tail = (run + shift) % pLen;
        const score = Math.min(pLen - shift, tail < 1e-7 ? pLen : tail, separation);
        if (score > best) { best = score; stagger = shift; }
        if (best >= target) break;
      }
      runningOffset = stagger;
    }

    for (let r0 = runStart - stagger; r0 < runEnd - 1e-7 && pieces.length < MAX_PIECES; r0 += pLen) {
      const clippedR0 = Math.max(runStart, r0);
      const clippedR1 = Math.min(runEnd, r0 + pLen);
      if (clippedR1 - clippedR0 < 1e-7) continue;

      const x0 = lengthwise ? clippedR0 : a0;
      const x1 = lengthwise ? clippedR1 : a1;
      const y0 = lengthwise ? a0 : clippedR0;
      const y1 = lengthwise ? a1 : clippedR1;

      if (isL && x1 > cutX && y1 > cutY) {
        // Plank overlaps L-shape cutout: clip cleanly or skip if fully inside notch
        if (x0 >= cutX && y0 >= cutY) continue;
        const subX1 = y0 >= cutY ? Math.min(x1, cutX) : x1;
        const subY1 = x0 >= cutX ? Math.min(y1, cutY) : y1;
        const finalW = subX1 - x0;
        const finalH = subY1 - y0;
        if (finalW < 1e-7 || finalH < 1e-7) continue;
        pieces.push({
          id: id++,
          cxMm: (x0 + subX1) / 2,
          cyMm: (y0 + subY1) / 2,
          lengthMm: lengthwise ? finalW : finalH,
          widthMm: lengthwise ? finalH : finalW,
          rotationRad: lengthwise ? 0 : Math.PI / 2,
          whole: false,
          rowIndex: rowIdx,
        });
        continue;
      }

      const segLen = clippedR1 - clippedR0;
      const lenClipped = segLen < pLen - 1e-7;
      pieces.push({
        id: id++,
        cxMm: (x0 + x1) / 2,
        cyMm: (y0 + y1) / 2,
        lengthMm: segLen,
        widthMm: segW,
        rotationRad: lengthwise ? 0 : Math.PI / 2,
        whole: !lenClipped && !widthClipped,
        rowIndex: rowIdx,
      });
    }
    a0 = a1;
    rowIdx += 1;
  }

  return pieces;
}

export function getFlooringPresetsForMarket(market: MarketStandard): FlooringPreset[] {
  return FLOORING_PRESETS.filter((p) => p.market === market);
}

export function createDefaultFlooringInput(
  market: MarketStandard,
  unitSystem: UnitSystem,
): FlooringInput {
  const preset = getFlooringPresetsForMarket(market)[0] ?? FLOORING_PRESETS[0]!;
  return {
    marketStandard: market,
    unitSystem,
    presetId: preset.id,
    roomShape: "rect",
    roomLengthMm: market === "us" ? 16 * MM_PER_FOOT : 5000, // 16 ft or 5.0 m
    roomWidthMm: market === "us" ? 12 * MM_PER_FOOT : 3800, // 12 ft or 3.8 m
    cutoutLengthMm: market === "us" ? 1524 : 1600,
    cutoutWidthMm: market === "us" ? 1219 : 1200,
    plankWidthMm: preset.plankWidthMm,
    plankLengthMm: preset.plankLengthMm,
    boxCoverageM2: preset.boxCoverageM2,
    pattern: "random",
    layDirection: "lengthwise",
    expansionGapMm: market === "us" ? 9.5 : 10,
    includeUnderlayment: preset.defaultUnderlaymentIncluded,
    includeQuarterRound: true,
    doorwayCount: 2,
    wasteMode: "recommended",
    includeSelfLeveler: false,
    includeVaporBarrier: false,
    stairNosingCount: 0,
  };
}

export function computeFlooring(raw: FlooringInput): FlooringResult {
  const preset =
    FLOORING_PRESETS.find((p) => p.id === raw.presetId) ??
    getFlooringPresetsForMarket(raw.marketStandard)[0] ??
    FLOORING_PRESETS[0]!;

  const roomLengthMm = clamp(raw.roomLengthMm, 900, 30000);
  const roomWidthMm = clamp(raw.roomWidthMm, 900, 30000);
  const cutoutLengthMm =
    raw.roomShape === "l_shape" ? clamp(raw.cutoutLengthMm, 300, roomLengthMm - 600) : 0;
  const cutoutWidthMm =
    raw.roomShape === "l_shape" ? clamp(raw.cutoutWidthMm, 300, roomWidthMm - 600) : 0;
  const plankWidthMm = clamp(raw.plankWidthMm, 50, 400);
  const plankLengthMm = clamp(raw.plankLengthMm, 300, 3000);
  const boxCoverageM2 = clamp(raw.boxCoverageM2, 0.5, 10);
  const expansionGapMm = clamp(raw.expansionGapMm, 0, 20);
  const doorwayCount = Math.round(clamp(raw.doorwayCount, 0, 12));
  const includeSelfLeveler = raw.includeSelfLeveler ?? false;
  const includeVaporBarrier = raw.includeVaporBarrier ?? false;
  const stairNosingCount = Math.max(0, Math.min(40, Math.round(raw.stairNosingCount ?? 0)));

  const input: FlooringInput = {
    ...raw,
    presetId: preset.id,
    roomLengthMm,
    roomWidthMm,
    cutoutLengthMm,
    cutoutWidthMm,
    plankWidthMm,
    plankLengthMm,
    boxCoverageM2,
    expansionGapMm,
    doorwayCount,
    includeSelfLeveler,
    includeVaporBarrier,
    stairNosingCount,
  };

  // Net floor area & perimeter (L-shape perimeter equals bounding rectangle perimeter)
  const grossAreaM2 = (roomLengthMm * roomWidthMm) / 1_000_000;
  const cutoutAreaM2 = (cutoutLengthMm * cutoutWidthMm) / 1_000_000;
  const netAreaM2 = Math.max(0.5, grossAreaM2 - cutoutAreaM2);
  const perimeterM = (2 * (roomLengthMm + roomWidthMm)) / 1000;

  // Courses across the span perpendicular to plank run
  const spanAcrossMm =
    (input.layDirection === "lengthwise" ? roomWidthMm : roomLengthMm) - 2 * expansionGapMm;
  const effectiveSpanMm = Math.max(plankWidthMm, spanAcrossMm);
  const exactCourses = effectiveSpanMm / plankWidthMm;
  const coursesCount = purchaseCeil(exactCourses);
  const straight = input.pattern !== "diagonal" && input.pattern !== "herringbone";
  const remainderMm = Math.min(plankWidthMm, effectiveSpanMm - (coursesCount - 1) * plankWidthMm);
  const balanced = input.balanceEdges && straight && coursesCount > 1;
  const lastRowWidthMm = balanced ? (plankWidthMm + remainderMm) / 2 : remainderMm;
  const narrowRipWarning = straight && lastRowWidthMm < 50;

  const wCfg = FLOORING_PATTERN_WASTE[input.pattern];
  const makeScenario = (
    mode: ScenarioId,
    label: string,
    wastePercent: number,
    assumption: string,
  ): FlooringScenario => {
    const grossWithWasteM2 = netAreaM2 * (1 + wastePercent / 100);
    const boxes = Math.max(1, purchaseCeil(grossWithWasteM2 / boxCoverageM2));
    return {
      mode,
      label,
      wastePercent,
      exactQuantity: grossWithWasteM2,
      purchaseQuantity: boxes,
      unitLabel: raw.marketStandard === "us" ? "boxes" : "packs",
      assumption,
    };
  };

  const scenarios: Record<ScenarioId, FlooringScenario> = {
    tight: makeScenario(
      "tight",
      "Tight",
      wCfg.tight,
      `Minimal offcut reserve (+${wCfg.tight}%). Reuse every end cut ≥ 12" (300 mm).`,
    ),
    recommended: makeScenario(
      "recommended",
      "Recommended",
      wCfg.recommended,
      `Standard ${wCfg.label} allowance (+${wCfg.recommended}%) for starter/end rips and 1 spare plank.`,
    ),
    safe: makeScenario(
      "safe",
      "Safe",
      wCfg.safe,
      `Extra dye-lot / repair reserve (+${wCfg.safe}%) for closets, irregular walls, or future board swaps.`,
    ),
  };

  const activeScenario = scenarios[input.wasteMode];
  const boxesToOrder = activeScenario.purchaseQuantity;
  const totalCoverageM2 = boxesToOrder * boxCoverageM2;

  // Underlayment rolls
  const underlaymentRollM2 = raw.marketStandard === "us" ? 9.29 : 15; // 100 sq ft or 15 m²
  const underlaymentRolls = input.includeUnderlayment
    ? Math.max(1, purchaseCeil((netAreaM2 * 1.05) / underlaymentRollM2))
    : 0;

  // Transition strips (T-molding / reducer per doorway)
  const transitionStrips = doorwayCount;

  // Quarter-round / shoe molding around perimeter minus doorways (~0.9 m each)
  const trimLinearM = Math.max(0, perimeterM - doorwayCount * 0.9) * 1.1;
  const trimStickLengthM = raw.marketStandard === "us" ? 2.438 : 2.4; // 8 ft or 2.4 m
  const quarterRoundSticks = input.includeQuarterRound
    ? Math.max(1, purchaseCeil(trimLinearM / trimStickLengthM))
    : 0;

  const isUs = raw.marketStandard === "us";
  const boxUnit = isUs ? "boxes" : "packs";
  const materials: FlooringMaterialItem[] = [
    {
      id: "flooring-boxes",
      name: preset.label,
      category: "Flooring",
      exactQtyLabel: `${formatArea(activeScenario.exactQuantity, input.unitSystem)} req.`,
      purchaseCount: boxesToOrder,
      purchaseUnitLabel: boxUnit,
      packSizeLabel: `${formatArea(boxCoverageM2, input.unitSystem)} / ${isUs ? "box" : "pack"}`,
      defaultUnitPrice: 0,
    },
  ];

  if (underlaymentRolls > 0) {
    materials.push({
      id: "flooring-underlayment",
      name: isUs
        ? "Acoustic / Moisture Barrier Underlayment (100 sq ft roll)"
        : "Acoustic Foam / Fibre Underlayment (15 m² roll)",
      category: "Subfloor Prep",
      exactQtyLabel: `${formatArea(netAreaM2 * 1.05, input.unitSystem)} (+5% overlap)`,
      purchaseCount: underlaymentRolls,
      purchaseUnitLabel: "rolls",
      packSizeLabel: isUs ? "100 sq ft roll" : "15 m² roll",
      defaultUnitPrice: 0,
    });
  }

  if (transitionStrips > 0) {
    materials.push({
      id: "flooring-transitions",
      name: isUs
        ? "Coordinating T-Molding / Doorway Transition Strip (72\")"
        : "Doorway Threshold / T-Bar Profile (900 mm)",
      category: "Trim & Transitions",
      exactQtyLabel: `${doorwayCount} doorway${doorwayCount === 1 ? "" : "s"}`,
      purchaseCount: transitionStrips,
      purchaseUnitLabel: "strips",
      packSizeLabel: isUs ? '72" length' : "900 mm bar",
      defaultUnitPrice: 0,
    });
  }

  if (quarterRoundSticks > 0) {
    materials.push({
      id: "flooring-quarter-round",
      name: isUs
        ? "Matching Quarter-Round / Shoe Molding (8 ft)"
        : "Matching Scotia Beading / Perimeter Trim (2.4 m)",
      category: "Trim & Transitions",
      exactQtyLabel: `${trimLinearM.toFixed(1)} m (+10% miters)`,
      purchaseCount: quarterRoundSticks,
      purchaseUnitLabel: "sticks",
      packSizeLabel: isUs ? "8 ft length" : "2.4 m length",
      defaultUnitPrice: 0,
    });
  }

  if (includeVaporBarrier) {
    const polyRollM2 = isUs ? 9.29 : 15; // 100 sq ft vs 15 m2 6-mil poly
    const polyRolls = Math.max(1, purchaseCeil((netAreaM2 * 1.1) / polyRollM2));
    materials.push({
      id: "flooring-vapor-barrier",
      name: isUs ? "6-mil Poly Concrete Moisture Vapor Barrier (100 sq ft)" : "0.2 mm PE Subfloor Damp-Proof Membrane (15 m²)",
      category: "Subfloor Prep",
      exactQtyLabel: formatArea(netAreaM2 * 1.1, input.unitSystem),
      purchaseCount: polyRolls,
      purchaseUnitLabel: polyRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "100 sq ft roll" : "15 m² roll",
      defaultUnitPrice: 0,
    });
  }

  if (includeSelfLeveler) {
    // 50 lb / 20 kg self-leveler pours ~1.5 m² at 6 mm average skim depth + primer
    const bagsNeeded = Math.max(1, purchaseCeil(netAreaM2 / 1.5));
    materials.push({
      id: "flooring-self-leveler",
      name: isUs ? "Self-Leveling Underlayment Compound (50 lb Bag) + Primer" : "Self-Leveling Floor Screed Compound (20 kg Bag) + Primer",
      subtitle: "",
      exactQtyLabel: `${formatArea(netAreaM2, input.unitSystem)} @ ~6 mm fill`,
      purchaseCount: bagsNeeded,
      purchaseUnitLabel: bagsNeeded === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? "50 lb bag (~16 sq ft @ 1/4\")" : "20 kg bag (~1.5 m²)",
      defaultUnitPrice: 0,
    } as unknown as FlooringMaterialItem);
  }

  if (stairNosingCount > 0) {
    materials.push({
      id: "flooring-stair-nosings",
      name: isUs ? 'Flush Overlapping Stair Nosing Strip (94")' : "Coordinating Aluminum / Laminate Stair Nosing (900 mm)",
      category: "Trim & Transitions",
      exactQtyLabel: `${stairNosingCount} step${stairNosingCount === 1 ? "" : "s"}`,
      purchaseCount: stairNosingCount,
      purchaseUnitLabel: stairNosingCount === 1 ? "strip" : "strips",
      packSizeLabel: isUs ? '94" length' : "900 mm",
      defaultUnitPrice: 0,
    });
  }

  const estimatedCost = materials.reduce(
    (sum, m) => sum + m.purchaseCount * m.defaultUnitPrice,
    0,
  );

  const proofSteps: string[] = [
    `Net Floor Area: ${formatMm(roomLengthMm, input.unitSystem)} × ${formatMm(roomWidthMm, input.unitSystem)}${
      input.roomShape === "l_shape"
        ? ` − cutout (${formatMm(cutoutLengthMm, input.unitSystem)} × ${formatMm(cutoutWidthMm, input.unitSystem)})`
        : ""
    } = ${formatArea(netAreaM2, input.unitSystem)}.`,
    `Pattern Waste (${wCfg.label}, ${activeScenario.label} +${activeScenario.wastePercent}%): ${formatArea(netAreaM2, input.unitSystem)} × ${(1 + activeScenario.wastePercent / 100).toFixed(2)} = ${formatArea(activeScenario.exactQuantity, input.unitSystem)}.`,
    `Carton Rounding: ceil(${activeScenario.exactQuantity.toFixed(2)} m² ÷ ${boxCoverageM2.toFixed(3)} m²/${isUs ? "box" : "pack"}) = ${boxesToOrder} ${boxUnit} (${formatArea(totalCoverageM2, input.unitSystem)} delivered).`,
    straight ? `Row Layout: ${coursesCount} plank rows across ${formatMm(effectiveSpanMm, input.unitSystem)} net span (after 2 × ${expansionGapMm} mm expansion gap); final row width = ${formatMm(lastRowWidthMm, input.unitSystem)}${
      narrowRipWarning ? " — rip first row narrower to balance border width." : "."
    }` : `Angled layout with a ${formatMm(expansionGapMm, input.unitSystem)} perimeter gap. Check border cuts on site.`,
  ];

  const pieces = generateFlooringPieces(input, balanced ? lastRowWidthMm : plankWidthMm);
  const previewTruncated = pieces.length > PREVIEW_LIMIT;
  if (previewTruncated) pieces.pop();
  const wholePiecesCount = pieces.filter((p) => p.whole).length;
  const cutPiecesCount = pieces.length - wholePiecesCount;

  return {
    input,
    preset,
    netAreaM2,
    perimeterM,
    coursesCount,
    lastRowWidthMm,
    narrowRipWarning,
    pieces,
    previewTruncated,
    wholePiecesCount,
    cutPiecesCount,
    scenarios,
    activeScenario,
    boxesToOrder,
    totalCoverageM2,
    underlaymentRolls,
    transitionStrips,
    quarterRoundSticks,
    materials,
    proofSteps,
    estimatedCost,
  };
}
