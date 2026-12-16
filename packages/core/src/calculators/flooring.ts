import type { MarketStandard, UnitSystem } from "../types/region";
import type { ScenarioId } from "../engine/scenarios";
import { formatArea, formatMm } from "../units/dimension";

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
    boxCoverageM2: 1.858,
    planksPerBox: 8,
    defaultPricePerBox: 64,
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
    boxCoverageM2: 1.849,
    planksPerBox: 8,
    defaultPricePerBox: 46,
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
    defaultPricePerBox: 112,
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
    defaultPricePerBox: 118,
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
    defaultPricePerBox: 58,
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
    defaultPricePerBox: 34,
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
    defaultPricePerBox: 98,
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
    defaultPricePerBox: 64,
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
    defaultPricePerBox: 36,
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
    defaultPricePerBox: 108,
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

function generateFlooringPieces(input: FlooringInput): FlooringPiece[] {
  const MAX_PIECES = 2400;
  const gap = Math.max(0, input.expansionGapMm);
  const L = input.roomLengthMm;
  const W = input.roomWidthMm;
  const minX = gap;
  const maxX = Math.max(minX + 100, L - gap);
  const minY = gap;
  const maxY = Math.max(minY + 100, W - gap);

  const isL = input.roomShape === "l_shape" && input.cutoutLengthMm > 0 && input.cutoutWidthMm > 0;
  const cutX = L - input.cutoutLengthMm;
  const cutY = W - input.cutoutWidthMm;

  const insideRoom = (x: number, y: number): boolean => {
    if (x < minX - 0.5 || x > maxX + 0.5 || y < minY - 0.5 || y > maxY + 0.5) return false;
    if (isL && x > cutX + 0.5 && y > cutY + 0.5) return false;
    return true;
  };

  const pieces: FlooringPiece[] = [];
  let id = 0;

  if (input.pattern === "diagonal" || input.pattern === "herringbone") {
    const pLen = input.pattern === "herringbone" ? Math.min(input.plankLengthMm, 620) : input.plankLengthMm;
    const pWid = input.pattern === "herringbone" ? Math.min(input.plankWidthMm, 130) : input.plankWidthMm;
    const diagSpan = Math.hypot(L, W);
    const cx0 = L / 2;
    const cy0 = W / 2;
    const angle45 = Math.PI / 4;
    const cosA = Math.cos(angle45);
    const sinA = Math.sin(angle45);

    if (input.pattern === "diagonal") {
      let row = 0;
      for (let v = -diagSpan / 2; v <= diagSpan / 2 && pieces.length < MAX_PIECES; v += pWid) {
        const stagger = ((row * 37) % 100) / 100 * pLen;
        for (let u = -diagSpan / 2 - stagger; u <= diagSpan / 2 && pieces.length < MAX_PIECES; u += pLen) {
          const uMid = u + pLen / 2;
          const vMid = v + pWid / 2;
          const rx = cx0 + uMid * cosA - vMid * sinA;
          const ry = cy0 + uMid * sinA + vMid * cosA;
          if (!insideRoom(rx, ry)) continue;
          // Check all 4 corners to classify whole vs cut
          const corners = [
            [u, v],
            [u + pLen, v],
            [u + pLen, v + pWid],
            [u, v + pWid],
          ];
          const allInside = corners.every(([cu, cv]) =>
            insideRoom(cx0 + cu! * cosA - cv! * sinA, cy0 + cu! * sinA + cv! * cosA),
          );
          pieces.push({
            id: id++,
            cxMm: rx,
            cyMm: ry,
            lengthMm: pLen,
            widthMm: pWid,
            rotationRad: angle45,
            whole: allInside,
            rowIndex: row,
          });
        }
        row += 1;
      }
      return pieces;
    }

    // Classic 90-degree interlocking Herringbone rotated 45 degrees in room space
    const step = pWid;
    const ratio = Math.max(3, Math.round(pLen / pWid));
    const effLen = ratio * step;
    const cols = Math.ceil(diagSpan / step) + 2;
    for (let i = -Math.floor(cols / 2); i <= Math.floor(cols / 2) && pieces.length < MAX_PIECES; i += 1) {
      for (let j = -Math.floor(cols / 2); j <= Math.floor(cols / 2) && pieces.length < MAX_PIECES; j += ratio) {
        // Horizontal block A in local herringbone grid
        const uA = (j + (i % ratio)) * step + effLen / 2;
        const vA = i * step + step / 2;
        const rxA = cx0 + uA * cosA - vA * sinA;
        const ryA = cy0 + uA * sinA + vA * cosA;
        if (insideRoom(rxA, ryA)) {
          const whole =
            insideRoom(rxA - (effLen * 0.45) * cosA, ryA - (effLen * 0.45) * sinA) &&
            insideRoom(rxA + (effLen * 0.45) * cosA, ryA + (effLen * 0.45) * sinA);
          pieces.push({
            id: id++,
            cxMm: rxA,
            cyMm: ryA,
            lengthMm: effLen,
            widthMm: step,
            rotationRad: angle45,
            whole,
            rowIndex: i,
          });
        }
        // Perpendicular block B
        const uB = (j + (i % ratio)) * step + step / 2;
        const vB = (i + 1) * step + effLen / 2;
        const rxB = cx0 + uB * cosA - vB * sinA;
        const ryB = cy0 + uB * sinA + vB * cosA;
        if (insideRoom(rxB, ryB) && pieces.length < MAX_PIECES) {
          const whole =
            insideRoom(rxB + (effLen * 0.45) * sinA, ryB - (effLen * 0.45) * cosA) &&
            insideRoom(rxB - (effLen * 0.45) * sinA, ryB + (effLen * 0.45) * cosA);
          pieces.push({
            id: id++,
            cxMm: rxB,
            cyMm: ryB,
            lengthMm: effLen,
            widthMm: step,
            rotationRad: -angle45,
            whole,
            rowIndex: i,
          });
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

  for (let a0 = acrossStart; a0 < acrossEnd - 0.5 && pieces.length < MAX_PIECES; a0 += pWid) {
    const a1 = Math.min(acrossEnd, a0 + pWid);
    const segW = a1 - a0;
    const widthClipped = segW < pWid - 1.5;

    let stagger = 0;
    if (input.pattern === "half") {
      stagger = (rowIdx % 2) * (pLen * 0.5);
    } else if (input.pattern === "third") {
      stagger = (rowIdx % 3) * (pLen / 3);
    } else {
      // Realistic installer running-offcut stagger keeping end joints >= 300 mm apart
      stagger = runningOffset;
      const remainder = (runEnd - runStart + stagger) % pLen;
      runningOffset = remainder >= 300 && remainder <= pLen - 300
        ? remainder
        : ((rowIdx + 1) * 387) % Math.max(300, Math.round(pLen - 250));
    }

    for (let r0 = runStart - stagger; r0 < runEnd - 0.5 && pieces.length < MAX_PIECES; r0 += pLen) {
      const clippedR0 = Math.max(runStart, r0);
      const clippedR1 = Math.min(runEnd, r0 + pLen);
      if (clippedR1 - clippedR0 < 15) continue;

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
        if (finalW < 15 || finalH < 15) continue;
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
      const lenClipped = segLen < pLen - 1.5;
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
    roomLengthMm: market === "us" ? 4877 : 5000, // 16 ft or 5.0 m
    roomWidthMm: market === "us" ? 3658 : 3800, // 12 ft or 3.8 m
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
  const coursesCount = Math.ceil(exactCourses);
  const remainderMm = effectiveSpanMm - Math.floor(exactCourses) * plankWidthMm;
  const lastRowWidthMm = remainderMm < 0.5 ? plankWidthMm : remainderMm;
  const narrowRipWarning = lastRowWidthMm < 50 && input.pattern !== "diagonal" && input.pattern !== "herringbone";

  const wCfg = FLOORING_PATTERN_WASTE[input.pattern];
  const makeScenario = (
    mode: ScenarioId,
    label: string,
    wastePercent: number,
    assumption: string,
  ): FlooringScenario => {
    const grossWithWasteM2 = netAreaM2 * (1 + wastePercent / 100);
    const boxes = Math.max(1, Math.ceil(grossWithWasteM2 / boxCoverageM2));
    return {
      mode,
      label,
      wastePercent,
      exactQuantity: Number(grossWithWasteM2.toFixed(2)),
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
    ? Math.max(1, Math.ceil((netAreaM2 * 1.05) / underlaymentRollM2))
    : 0;

  // Transition strips (T-molding / reducer per doorway)
  const transitionStrips = doorwayCount;

  // Quarter-round / shoe molding around perimeter minus doorways (~0.9 m each)
  const trimLinearM = Math.max(0, perimeterM - doorwayCount * 0.9) * 1.1;
  const trimStickLengthM = raw.marketStandard === "us" ? 2.438 : 2.4; // 8 ft or 2.4 m
  const quarterRoundSticks = input.includeQuarterRound
    ? Math.max(1, Math.ceil(trimLinearM / trimStickLengthM))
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
      defaultUnitPrice: preset.defaultPricePerBox,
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
      defaultUnitPrice: isUs ? 38 : 29,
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
      defaultUnitPrice: isUs ? 34 : 18,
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
      defaultUnitPrice: isUs ? 12 : 7,
    });
  }

  if (includeVaporBarrier) {
    const polyRollM2 = isUs ? 9.29 : 15; // 100 sq ft vs 15 m2 6-mil poly
    const polyRolls = Math.max(1, Math.ceil((netAreaM2 * 1.1) / polyRollM2));
    materials.push({
      id: "flooring-vapor-barrier",
      name: isUs ? "6-mil Poly Concrete Moisture Vapor Barrier (100 sq ft)" : "0.2 mm PE Subfloor Damp-Proof Membrane (15 m²)",
      category: "Subfloor Prep",
      exactQtyLabel: formatArea(netAreaM2 * 1.1, input.unitSystem),
      purchaseCount: polyRolls,
      purchaseUnitLabel: polyRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "100 sq ft roll" : "15 m² roll",
      defaultUnitPrice: isUs ? 26 : 22,
    });
  }

  if (includeSelfLeveler) {
    // 50 lb / 20 kg self-leveler pours ~1.5 m² at 6 mm average skim depth + primer
    const bagsNeeded = Math.max(1, Math.ceil(netAreaM2 / 1.5));
    materials.push({
      id: "flooring-self-leveler",
      name: isUs ? "Self-Leveling Underlayment Compound (50 lb Bag) + Primer" : "Self-Leveling Floor Screed Compound (20 kg Bag) + Primer",
      subtitle: "",
      exactQtyLabel: `${formatArea(netAreaM2, input.unitSystem)} @ ~6 mm fill`,
      purchaseCount: bagsNeeded,
      purchaseUnitLabel: bagsNeeded === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? "50 lb bag (~16 sq ft @ 1/4\")" : "20 kg bag (~1.5 m²)",
      defaultUnitPrice: isUs ? 38 : 32,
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
      defaultUnitPrice: isUs ? 44 : 26,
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
    `Row Layout: ${coursesCount} plank rows across ${formatMm(effectiveSpanMm, input.unitSystem)} net span (after 2 × ${expansionGapMm} mm expansion gap); final row width = ${formatMm(lastRowWidthMm, input.unitSystem)}${
      narrowRipWarning ? " — rip first row narrower to balance border width." : "."
    }`,
  ];

  const pieces = generateFlooringPieces(input);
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
