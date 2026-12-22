import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { purchaseCeil } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "../calculators/drywall";
import { formatArea, formatLinear, formatMm, MM_PER_FOOT } from "../units/dimension";

export type LightingRoomType = "kitchen" | "living" | "bathroom" | "office" | "bedroom" | "garage";
export type LightingPattern = "grid" | "staggered";

export const ROOM_LUX_TARGETS: Record<LightingRoomType, { label: string; targetLux: number }> = {
  kitchen: { label: "Kitchen / Task Prep (400 lx)", targetLux: 400 },
  living: { label: "Living / Dining Room (150 lx)", targetLux: 150 },
  bathroom: { label: "Bathroom / Vanity (300 lx)", targetLux: 300 },
  office: { label: "Home Office / Study (350 lx)", targetLux: 350 },
  bedroom: { label: "Bedroom Ambient (150 lx)", targetLux: 150 },
  garage: { label: "Garage / Workshop (500 lx)", targetLux: 500 },
};

export interface LightingCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  roomLengthMm: number;
  roomWidthMm: number;
  ceilingHeightMm: number;
  roomType: LightingRoomType;
  fixtureLumens: number;
  beamAngleDeg: number;
  pattern: LightingPattern;
  columnsOverride?: number | null;
  rowsOverride?: number | null;
  includeDimmerSwitch?: boolean;
  includeWiringRomex?: boolean;
}

export interface LightFixturePoint {
  id: string;
  row: number;
  column: number;
  xMm: number;
  yMm: number;
}

export interface LightingCalculatorResult {
  input: LightingCalculatorInput;
  roomAreaM2: number;
  recommendedCount: number;
  columns: number;
  rows: number;
  actualCount: number;
  points: LightFixturePoint[];
  spacingXmm: number;
  spacingYmm: number;
  wallOffsetXmm: number;
  wallOffsetYmm: number;
  beamConeDiameterMm: number;
  achievedLux: number;
  achievedFootCandles: number;
  targetLux: number;
  layoutConflict: boolean;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round(v: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round((v + Number.EPSILON) * f) / f;
}

export function createDefaultLightingInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): LightingCalculatorInput {
  const isUs = marketStandard === "us";
  return {
    marketStandard,
    unitSystem,
    roomLengthMm: isUs ? 14 * MM_PER_FOOT : 4500,
    roomWidthMm: isUs ? 12 * MM_PER_FOOT : 3600,
    ceilingHeightMm: isUs ? 8 * MM_PER_FOOT : 2600,
    roomType: "kitchen",
    fixtureLumens: 800,
    beamAngleDeg: 100,
    pattern: "grid",
    columnsOverride: null,
    rowsOverride: null,
    includeDimmerSwitch: true,
    includeWiringRomex: true,
  };
}

export function computeLighting(raw: LightingCalculatorInput, netAreaM2?: number): LightingCalculatorResult {
  const isUs = raw.marketStandard === "us";
  const roomLengthMm = clamp(raw.roomLengthMm, 1200, 30_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 1200, 30_000);
  const ceilingHeightMm = clamp(raw.ceilingHeightMm, 2000, 6_000);
  const fixtureLumens = clamp(raw.fixtureLumens, 300, 3000);
  const beamAngleDeg = clamp(raw.beamAngleDeg, 30, 140);

  const roomAreaM2 = netAreaM2 ?? (roomLengthMm * roomWidthMm) / 1_000_000;
  const includeDimmerSwitch = raw.includeDimmerSwitch ?? true;
  const includeWiringRomex = raw.includeWiringRomex ?? true;
  const targetLux = ROOM_LUX_TARGETS[raw.roomType].targetLux;
  const utilizationFactor = 0.72;
  const recommendedCount = Math.max(2, purchaseCeil((roomAreaM2 * targetLux) / (fixtureLumens * utilizationFactor)));

  // Pick closest grid aspect ratio to roomLength / roomWidth
  let autoCols = Math.max(1, Math.round(Math.sqrt((recommendedCount * roomLengthMm) / roomWidthMm)));
  let autoRows = Math.max(1, purchaseCeil(recommendedCount / autoCols));
  while (autoCols * autoRows < recommendedCount) {
    if (roomLengthMm / autoCols >= roomWidthMm / autoRows) autoCols += 1;
    else autoRows += 1;
  }

  const columns =
    raw.columnsOverride && raw.columnsOverride >= 1
      ? Math.round(clamp(raw.columnsOverride, 1, 16))
      : autoCols;
  const rows =
    raw.rowsOverride && raw.rowsOverride >= 1
      ? Math.round(clamp(raw.rowsOverride, 1, 16))
      : autoRows;

  // Classic architectural half-spacing rule: wall offset = spacing / 2
  const spacingXmm = roomLengthMm / columns;
  const spacingYmm = roomWidthMm / rows;
  const wallOffsetXmm = spacingXmm / 2;
  const wallOffsetYmm = spacingYmm / 2;

  const points: LightFixturePoint[] = [];
  for (let r = 0; r < rows; r += 1) {
    const shifted = raw.pattern === "staggered" && r % 2 === 1 && columns > 1;
    const rowShift = shifted ? spacingXmm * 0.25 : 0;
    const minEdgeMargin = Math.min(250, spacingXmm * 0.2);
    for (let c = 0; c < columns; c += 1) {
      const xMm = Math.min(
        roomLengthMm - minEdgeMargin,
        Math.max(minEdgeMargin, wallOffsetXmm + c * spacingXmm - rowShift),
      );
      const yMm = wallOffsetYmm + r * spacingYmm;
      points.push({
        id: `light-${r + 1}-${c + 1}`,
        row: r + 1,
        column: c + 1,
        xMm: round(xMm, 1),
        yMm: round(yMm, 1),
      });
    }
  }

  const actualCount = points.length;
  const achievedLux = Math.round((actualCount * fixtureLumens * utilizationFactor) / roomAreaM2);
  const achievedFootCandles = round(achievedLux / 10.764, 1);

  const workingPlaneDistMm = Math.max(800, ceilingHeightMm - 750);
  const halfAngleRad = ((beamAngleDeg / 2) * Math.PI) / 180;
  const beamConeDiameterMm = round(2 * workingPlaneDistMm * Math.tan(halfAngleRad), 0);

  // Wiring estimate: chain across rows + switch drop
  const wireRunM = ((columns * rows * Math.max(spacingXmm, spacingYmm)) / 1000 + 8) * 1.15;
  const wireRollM = isUs ? 76.2 : 50; // 250 ft Romex or 50 m coil
  const wireRolls = Math.max(1, purchaseCeil(wireRunM / wireRollM));

  const materials: MaterialLineItem[] = [
    {
      id: "light-fixtures",
      category: "sheets",
      name: isUs ? '6" Recessed LED Wafer Downlights' : "LED Recessed Downlights (Cutout 90 mm)",
      subtitle: `${fixtureLumens} lm each · ${achievedLux} lx (${achievedFootCandles} fc)`,
      exactQtyLabel: `${actualCount} fixtures (${columns} × ${rows})`,
      purchaseCount: actualCount,
      purchaseUnitLabel: actualCount === 1 ? "fixture" : "fixtures",
      packSizeLabel: `${fixtureLumens} lm LED`,
      defaultUnitPrice: 0,
      affiliateQuery: "6 inch led recessed wafer light",
    },
  ];

  if (includeWiringRomex) {
    materials.push({
      id: "light-wire",
      category: "framing",
      name: isUs
        ? "14/2 NM-B (Romex) Cable Roll (250 ft)"
        : raw.marketStandard === "uk"
          ? "1.5 mm² Twin & Earth Cable (50 m)"
          : "NYM-J 3×1.5 mm² Installation Cable (50 m)",
      subtitle: "Daisy-chain ceiling runs + switch leg (+15%)",
      exactQtyLabel: formatLinear(wireRunM, raw.unitSystem),
      purchaseCount: wireRolls,
      purchaseUnitLabel: wireRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "250 ft coil" : "50 m coil",
      defaultUnitPrice: 0,
      affiliateQuery: "14/2 nm-b electrical wire",
    });
  }

  if (includeDimmerSwitch) {
    materials.push({
      id: "light-dimmer",
      category: "fasteners",
      name: "LED-Compatible Wall Dimmer Switch",
      subtitle: "ELV / Triac dimmer rated for LED array",
      exactQtyLabel: "1 switch",
      purchaseCount: 1,
      purchaseUnitLabel: "switch",
      packSizeLabel: "Single pole / 3-way",
      defaultUnitPrice: 0,
      affiliateQuery: "led dimmer wall switch",
    });
  }

  const warnings: string[] = [];
  const minClearanceMm = 250;
  const maxSafeCols = Math.max(1, Math.floor(roomLengthMm / minClearanceMm));
  const maxSafeRows = Math.max(1, Math.floor(roomWidthMm / minClearanceMm));
  const layoutConflict = spacingXmm < minClearanceMm || spacingYmm < minClearanceMm;
  if (layoutConflict) {
    warnings.push(
      `Grid spacing (${round(spacingXmm, 0)} × ${round(spacingYmm, 0)} mm) is below ${minClearanceMm} mm minimum fixture cutout spacing. Reduce grid to at most ${maxSafeCols} cols × ${maxSafeRows} rows or use higher-lumen fixtures.`,
    );
  }
  const maxRecommendedSpacing = workingPlaneDistMm * 1.6;
  if (Math.max(spacingXmm, spacingYmm) > maxRecommendedSpacing) {
    warnings.push(
      `Fixture spacing (${formatMm(Math.max(spacingXmm, spacingYmm), raw.unitSystem)}) may leave dim shadows between lights at this ceiling height. Try adding 1 column or row.`,
    );
  }
  if (Math.min(wallOffsetXmm, wallOffsetYmm) < 300) {
    warnings.push(
      "Fixtures are under 12\" (300 mm) from walls, which can create harsh scalloped wall glare.",
    );
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Total lumens required",
      formula: `${formatArea(roomAreaM2, raw.unitSystem)} × ${targetLux} lx ÷ ${utilizationFactor} UF`,
      result: `${Math.round((roomAreaM2 * targetLux) / utilizationFactor).toLocaleString("en-US")} lm`,
    },
    {
      step: "2. Layout grid & wall clearance",
      formula: `${columns} cols × ${rows} rows (Half-spacing wall offset)`,
      result: `${actualCount} lights · ${achievedLux} lx (${achievedFootCandles} fc)`,
    },
  ];

  return {
    input: {
      ...raw,
      roomLengthMm,
      roomWidthMm,
      ceilingHeightMm,
      fixtureLumens,
      beamAngleDeg,
      includeDimmerSwitch,
      includeWiringRomex,
    },
    roomAreaM2: round(roomAreaM2, 2),
    recommendedCount,
    columns,
    rows,
    actualCount,
    points,
    spacingXmm: round(spacingXmm, 1),
    spacingYmm: round(spacingYmm, 1),
    wallOffsetXmm: round(wallOffsetXmm, 1),
    wallOffsetYmm: round(wallOffsetYmm, 1),
    beamConeDiameterMm,
    achievedLux,
    achievedFootCandles,
    targetLux,
    layoutConflict,
    materials,
    mathProof,
    warnings,
  };
}
