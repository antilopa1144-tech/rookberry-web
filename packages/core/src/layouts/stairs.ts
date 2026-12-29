import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import { pickOptimalSinglePack, purchaseCeil } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "../calculators/drywall";
import { formatMm, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type StairMountType = "flush" | "dropped";

export interface StairCodeRuleSet {
  codeName: string;
  maxRiserMm: number;
  minRiserMm: number;
  minTreadRunMm: number;
  minComfortMm: number; // 2R + T
  maxComfortMm: number;
  minThroatMm: number;
  maxPitchDeg: number;
}

export interface StairMarketStandard {
  market: MarketStandard;
  rules: StairCodeRuleSet;
  defaultTargetRiserMm: number;
  defaultTreadRunMm: number;
  defaultTreadThicknessMm: number;
  defaultStringerStockWidthMm: number;
  stringerStockLabel: string;
  stockLengthsMm: number[];
  defaultStringerSpacingMm: number;
  treadBoardLabel: string;
  treadBoardLengthMm: number;
  riserBoardLabel: string;
  defaultPrices: {
    stringerBoard: number;
    treadBoard: number;
    riserBoard: number;
    hanger: number;
    screwBox: number;
  };
}

export const STAIR_STANDARDS: Record<MarketStandard, StairMarketStandard> = {
  us: {
    market: "us",
    rules: {
      codeName: "2021 IRC R311.7 + planning checks",
      maxRiserMm: 7.75 * MM_PER_INCH, // 196.85 mm
      minRiserMm: 4 * MM_PER_INCH,
      minTreadRunMm: 10 * MM_PER_INCH, // 254 mm
      minComfortMm: 24 * MM_PER_INCH,
      maxComfortMm: 25.5 * MM_PER_INCH,
      minThroatMm: 3.5 * MM_PER_INCH, // 88.9 mm
      maxPitchDeg: 42,
    },
    defaultTargetRiserMm: 7.25 * MM_PER_INCH,
    defaultTreadRunMm: 10.5 * MM_PER_INCH,
    defaultTreadThicknessMm: 1.0 * MM_PER_INCH, // 5/4x6 deck board
    defaultStringerStockWidthMm: 11.25 * MM_PER_INCH, // 2x12 actual = 11-1/4"
    stringerStockLabel: '2×12 Treated Stringer (11-1/4" actual)',
    stockLengthsMm: [8 * MM_PER_FOOT, 10 * MM_PER_FOOT, 12 * MM_PER_FOOT, 16 * MM_PER_FOOT],
    defaultStringerSpacingMm: 16 * MM_PER_INCH,
    treadBoardLabel: '5/4×6 Decking Treads (2 boards/step, 12\')',
    treadBoardLengthMm: 12 * MM_PER_FOOT,
    riserBoardLabel: "1×8 Riser Trim Boards (12')",
    defaultPrices: {
      stringerBoard: 0,
      treadBoard: 0,
      riserBoard: 0,
      hanger: 0,
      screwBox: 0,
    },
  },
  uk: {
    market: "uk",
    rules: {
      codeName: "England Part K private stairs",
      maxRiserMm: 220,
      minRiserMm: 150,
      minTreadRunMm: 220,
      minComfortMm: 550,
      maxComfortMm: 700,
      minThroatMm: 85,
      maxPitchDeg: 42,
    },
    defaultTargetRiserMm: 190,
    defaultTreadRunMm: 250,
    defaultTreadThicknessMm: 28,
    defaultStringerStockWidthMm: 250,
    stringerStockLabel: "47×250 mm C24 Timber Stringer",
    stockLengthsMm: [2400, 3000, 3600, 4800],
    defaultStringerSpacingMm: 400,
    treadBoardLabel: "28×145 mm Decking Treads (3.6 m)",
    treadBoardLengthMm: 3600,
    riserBoardLabel: "22×200 mm Riser Boards (3.6 m)",
    defaultPrices: {
      stringerBoard: 0,
      treadBoard: 0,
      riserBoard: 0,
      hanger: 0,
      screwBox: 0,
    },
  },
  eu: {
    market: "eu",
    rules: {
      codeName: "Metric planning preset",
      maxRiserMm: 200,
      minRiserMm: 140,
      minTreadRunMm: 260,
      minComfortMm: 590,
      maxComfortMm: 650,
      minThroatMm: 85,
      maxPitchDeg: 40,
    },
    defaultTargetRiserMm: 185,
    defaultTreadRunMm: 270,
    defaultTreadThicknessMm: 30,
    defaultStringerStockWidthMm: 280,
    stringerStockLabel: "50×280 mm KVH Timber Stringer",
    stockLengthsMm: [2500, 3000, 4000, 5000],
    defaultStringerSpacingMm: 400,
    treadBoardLabel: "26×140 mm Step Treads (4.0 m)",
    treadBoardLengthMm: 4000,
    riserBoardLabel: "20×190 mm Riser Boards (4.0 m)",
    defaultPrices: {
      stringerBoard: 0,
      treadBoard: 0,
      riserBoard: 0,
      hanger: 0,
      screwBox: 0,
    },
  },
};

export interface StairCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  totalRiseMm: number;
  stairWidthMm: number;
  targetRiserMm: number;
  stepCountOverride?: number | null;
  treadRunMm: number;
  treadThicknessMm: number;
  stringerStockWidthMm: number;
  mountType: StairMountType;
  stringerSpacingMm: number;
  closedRisers: boolean;
  scenario: ScenarioId;
  includeHandrail?: boolean;
  handrailSides?: 1 | 2;
  includeLandingPad?: boolean;
}

export interface StairCodeCheck {
  id: string;
  label: string;
  passed: boolean;
  actualLabel: string;
  ruleLabel: string;
}

export interface StairStepPoint {
  index: number;
  xMm: number;
  yMm: number;
}

export interface StairCalculatorResult {
  input: StairCalculatorInput;
  codeName: string;
  riserCount: number;
  treadCount: number;
  actualRiserMm: number;
  bottomRiserCutMm: number;
  totalRunMm: number;
  slopeAngleDeg: number;
  stringerLengthMm: number;
  recommendedStockLengthMm: number;
  throatDepthMm: number;
  stringerCount: number;
  layoutIntervalMm: number;
  comfortValueMm: number;
  handrailLengthMm: number;
  landingPadBags: number;
  codeChecks: StairCodeCheck[];
  allCodesPassed: boolean;
  steps: StairStepPoint[];
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

export interface StairPreset {
  id: string;
  label: string;
  totalRiseMm: number;
  stairWidthMm: number;
  treadRunMm: number;
  mountType: StairMountType;
}

export const STAIR_PRESETS: Record<MarketStandard, StairPreset[]> = {
  us: [
    {
      id: "us-deck-36",
      label: '36" Deck Steps (4\' wide)',
      totalRiseMm: 36 * MM_PER_INCH,
      stairWidthMm: 4 * MM_PER_FOOT,
      treadRunMm: 10.5 * MM_PER_INCH,
      mountType: "flush",
    },
    {
      id: "us-porch-24",
      label: '24" Porch Steps (3\' wide)',
      totalRiseMm: 24 * MM_PER_INCH,
      stairWidthMm: 3 * MM_PER_FOOT,
      treadRunMm: 10.5 * MM_PER_INCH,
      mountType: "flush",
    },
    {
      id: "us-basement-9",
      label: "9' Basement Stairs (36\" wide)",
      totalRiseMm: 9 * MM_PER_FOOT,
      stairWidthMm: 36 * MM_PER_INCH,
      treadRunMm: 10 * MM_PER_INCH,
      mountType: "flush",
    },
  ],
  uk: [
    {
      id: "uk-deck-900",
      label: "900 mm Garden Deck Steps (1.2 m)",
      totalRiseMm: 900,
      stairWidthMm: 1200,
      treadRunMm: 250,
      mountType: "flush",
    },
    {
      id: "uk-floor-2600",
      label: "2.6 m Interior Flight (900 mm)",
      totalRiseMm: 2600,
      stairWidthMm: 900,
      treadRunMm: 240,
      mountType: "flush",
    },
  ],
  eu: [
    {
      id: "eu-terrace-920",
      label: "920 mm Terrace Stairs (1.2 m)",
      totalRiseMm: 920,
      stairWidthMm: 1200,
      treadRunMm: 270,
      mountType: "flush",
    },
    {
      id: "eu-floor-2750",
      label: "2.75 m Interior Flight (1.0 m)",
      totalRiseMm: 2750,
      stairWidthMm: 1000,
      treadRunMm: 265,
      mountType: "flush",
    },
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

export function createDefaultStairInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): StairCalculatorInput {
  const std = STAIR_STANDARDS[marketStandard];
  const preset = STAIR_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    totalRiseMm: preset.totalRiseMm,
    stairWidthMm: preset.stairWidthMm,
    targetRiserMm: std.defaultTargetRiserMm,
    stepCountOverride: null,
    treadRunMm: preset.treadRunMm,
    treadThicknessMm: std.defaultTreadThicknessMm,
    stringerStockWidthMm: std.defaultStringerStockWidthMm,
    mountType: preset.mountType,
    stringerSpacingMm: std.defaultStringerSpacingMm,
    closedRisers: false,
    scenario: "recommended",
    includeHandrail: true,
    handrailSides: 2,
    includeLandingPad: true,
  };
}

export function computeStairs(raw: StairCalculatorInput): StairCalculatorResult {
  const std = STAIR_STANDARDS[raw.marketStandard];
  const totalRiseMm = clamp(raw.totalRiseMm, 300, 6_000);
  const stairWidthMm = clamp(raw.stairWidthMm, 450, 4_000);
  const targetRiserMm = clamp(raw.targetRiserMm || std.defaultTargetRiserMm, 110, 240);
  const treadRunMm = clamp(raw.treadRunMm, 180, 450);
  const treadThicknessMm = clamp(raw.treadThicknessMm, 15, 75);
  const stringerStockWidthMm = clamp(raw.stringerStockWidthMm, 180, 360);
  const stringerSpacingMm = clamp(raw.stringerSpacingMm || std.defaultStringerSpacingMm, 150, 650);
  const includeHandrail = raw.includeHandrail ?? true;
  const handrailSides = (raw.handrailSides === 1 ? 1 : 2) as 1 | 2;
  const includeLandingPad = raw.includeLandingPad ?? true;

  const riserCount =
    raw.stepCountOverride && raw.stepCountOverride >= 2
      ? Math.round(clamp(raw.stepCountOverride, 2, 30))
      : Math.max(2, Math.round(totalRiseMm / targetRiserMm));

  const actualRiserMm = totalRiseMm / riserCount;
  const treadCount = raw.mountType === "flush" ? Math.max(1, riserCount - 1) : riserCount;
  const totalRunMm = treadCount * treadRunMm;
  const slopeAngleDeg = Math.atan(actualRiserMm / treadRunMm) * (180 / Math.PI);
  const stepHypotenuseMm = Math.sqrt(actualRiserMm ** 2 + treadRunMm ** 2);

  // Stringer length includes upper-end vertical plumb cut extension
  const stringerLengthMm = Math.sqrt((treadCount * actualRiserMm) ** 2 + totalRunMm ** 2) + 250;
  const recommendedStockLengthMm =
    std.stockLengthsMm.find((len) => len >= stringerLengthMm) ??
    std.stockLengthsMm[std.stockLengthsMm.length - 1]!;

  const notchDepthMm = (actualRiserMm * treadRunMm) / stepHypotenuseMm;
  const throatDepthMm = stringerStockWidthMm - notchDepthMm;
  const bottomRiserCutMm = Math.max(20, actualRiserMm - treadThicknessMm);
  const comfortValueMm = 2 * actualRiserMm + treadRunMm;

  const r = std.rules;
  const codeChecks: StairCodeCheck[] = [
    {
      id: "riser",
      label: "Riser Height",
      passed: actualRiserMm <= r.maxRiserMm + 1e-9 && actualRiserMm >= r.minRiserMm - 1e-9,
      actualLabel: formatMm(actualRiserMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" }),
      ruleLabel: `${formatMm(r.minRiserMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} – ${formatMm(r.maxRiserMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
    },
    {
      id: "tread",
      label: "Tread Run",
      passed: treadRunMm >= r.minTreadRunMm && (raw.marketStandard !== "uk" || treadRunMm <= 300),
      actualLabel: formatMm(treadRunMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" }),
      ruleLabel: raw.marketStandard === "uk" ? "220–300 mm" : `≥ ${formatMm(r.minTreadRunMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
    },
    {
      id: "throat",
      label: "Stringer Throat",
      passed: throatDepthMm >= r.minThroatMm,
      actualLabel: formatMm(throatDepthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" }),
      ruleLabel: `≥ ${formatMm(r.minThroatMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
    },
    {
      id: "comfort",
      label: "2R + T Ergonomics",
      passed: comfortValueMm >= r.minComfortMm && comfortValueMm <= r.maxComfortMm,
      actualLabel: formatMm(comfortValueMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" }),
      ruleLabel: `${formatMm(r.minComfortMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} – ${formatMm(r.maxComfortMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
    },
  ];

  if (raw.marketStandard === "uk") codeChecks.push({
    id: "pitch", label: "Private stair pitch", passed: slopeAngleDeg <= 42,
    actualLabel: `${round(slopeAngleDeg, 2)}°`, ruleLabel: "≤ 42°",
  });
  const stockFits = stringerLengthMm <= recommendedStockLengthMm && stairWidthMm <= std.treadBoardLengthMm;
  const allCodesPassed = stockFits && codeChecks.every((c) => c.passed);
  const stringerCount = Math.max(3, purchaseCeil(stairWidthMm / stringerSpacingMm) + 1);
  const layoutIntervalMm = stairWidthMm / (stringerCount - 1);
  const extraStringer = raw.scenario === "safe" ? 1 : 0;
  const boardsPerStringer = Math.max(1, purchaseCeil(stringerLengthMm / recommendedStockLengthMm));
  const totalStringerBoards = (stringerCount + extraStringer) * boardsPerStringer;

  const steps: StairStepPoint[] = Array.from({ length: treadCount }, (_, idx) => ({
    index: idx + 1,
    xMm: round(idx * treadRunMm, 1),
    yMm: round((idx + 1) * actualRiserMm, 1),
  }));

  // 2 deck boards per tread step
  const treadTotalMm = treadCount * stairWidthMm * 2 * (1 + SCENARIOS[raw.scenario].wastePercent / 100);
  const piecesPerBoard = Math.max(1, Math.floor((std.treadBoardLengthMm + 3) / (stairWidthMm + 3)));
  const treadBoards = Math.max(purchaseCeil(treadCount * 2 / piecesPerBoard), purchaseCeil(treadTotalMm / std.treadBoardLengthMm));

  const materials: MaterialLineItem[] = [
    {
      id: "stair-stringers",
      category: "framing",
      name: `${std.stringerStockLabel} (${formatMm(recommendedStockLengthMm, raw.unitSystem, { metricUnit: "m" })})`,
      subtitle: `${stringerCount} stringers across full width, ${formatMm(stringerSpacingMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} spacing limit`,
      exactQtyLabel: `${stringerCount} stringers (${formatMm(stringerLengthMm, raw.unitSystem)} each)`,
      purchaseCount: totalStringerBoards,
      purchaseUnitLabel: totalStringerBoards === 1 ? "board" : "boards",
      packSizeLabel: formatMm(recommendedStockLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "2x12 treated lumber stringer",
    },
    {
      id: "stair-treads",
      category: "sheets",
      name: std.treadBoardLabel,
      subtitle: `${treadCount} steps × 2 boards wide (${SCENARIOS[raw.scenario].label})`,
      exactQtyLabel: `${treadCount * 2} cuts × ${formatMm(stairWidthMm, raw.unitSystem)}`,
      purchaseCount: treadBoards,
      purchaseUnitLabel: treadBoards === 1 ? "board" : "boards",
      packSizeLabel: formatMm(std.treadBoardLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "decking board stair tread",
    },
    {
      id: "stair-hangers",
      category: "fasteners",
      name: "Concealed Stringer Hanger Brackets",
      subtitle: "1 structural connector per stringer top attachment",
      exactQtyLabel: `${stringerCount} pcs`,
      purchaseCount: stringerCount,
      purchaseUnitLabel: stringerCount === 1 ? "pc" : "pcs",
      packSizeLabel: "1 each",
      defaultUnitPrice: 0,
      affiliateQuery: "stair stringer connector bracket",
    },
  ];

  if (raw.closedRisers) {
    const riserBoards = Math.max(purchaseCeil(riserCount / piecesPerBoard), purchaseCeil((riserCount * stairWidthMm * 1.1) / std.treadBoardLengthMm));
    materials.push({
      id: "stair-risers",
      category: "finishing",
      name: std.riserBoardLabel,
      subtitle: `${riserCount} closed risers (+10% trim allowance)`,
      exactQtyLabel: `${riserCount} cuts × ${formatMm(stairWidthMm, raw.unitSystem)}`,
      purchaseCount: riserBoards,
      purchaseUnitLabel: riserBoards === 1 ? "board" : "boards",
      packSizeLabel: formatMm(std.treadBoardLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "1x8 stair riser board",
    });
  }

  const screwsNeeded = treadCount * stringerCount * 4 + stringerCount * 10;
  const screwPack = pickOptimalSinglePack(screwsNeeded, [{ size: 250, label: "250-ct Structural Screw Box" }]);
  materials.push({
    id: "stair-screws",
    category: "fasteners",
    name: "Exterior Structural & Tread Screws",
    subtitle: "4 screws per tread-to-stringer joint + hanger fasteners",
    exactQtyLabel: `${screwsNeeded} pcs`,
    purchaseCount: Math.max(1, screwPack.count),
    purchaseUnitLabel: screwPack.count === 1 ? "box" : "boxes",
    packSizeLabel: screwPack.option.label,
    defaultUnitPrice: 0,
    affiliateQuery: "structural stair screws",
  });

  const singleSlopeLenMm = Math.sqrt(totalRiseMm ** 2 + totalRunMm ** 2) + 300;
  const handrailLengthMm = includeHandrail ? round(singleSlopeLenMm * handrailSides, 0) : 0;
  if (includeHandrail) {
    const railStockLenMm = std.treadBoardLengthMm;
    const railBoards = Math.max(2, purchaseCeil((handrailLengthMm * 2 * 1.1) / railStockLenMm));
    const postsCount = handrailSides * (stringerLengthMm > 3000 ? 3 : 2);
    const balusterCount = purchaseCeil(handrailLengthMm / 135);
    materials.push({
      id: "stair-handrail",
      category: "finishing",
      name: `Sloped Stair Handrail Kit (${handrailSides} Side${handrailSides === 1 ? "" : "s"})`,
      subtitle: `${postsCount} 4×4 newel posts · ${railBoards} rails · ${balusterCount} balusters (<4" gap)`,
      exactQtyLabel: `${(handrailLengthMm / 1000).toFixed(1)} m`,
      purchaseCount: handrailSides,
      purchaseUnitLabel: handrailSides === 1 ? "run" : "runs",
      packSizeLabel: `${postsCount} posts + ${balusterCount} balusters`,
      defaultUnitPrice: 0,
      affiliateQuery: "exterior deck stair handrail baluster kit",
    });
  }

  // Poured concrete footing landing pad at bottom of stringers (width x 915 mm x 100 mm)
  const padVolumeM3 = (stairWidthMm * 915 * 100) / 1_000_000_000;
  const bagYieldM3 = raw.marketStandard === "us" ? 0.60 * (MM_PER_FOOT / 1000) ** 3 : 0.0125;
  const landingPadBags = includeLandingPad ? Math.max(2, purchaseCeil((padVolumeM3 * 1.1) / bagYieldM3)) : 0;
  if (includeLandingPad) {
    materials.push({
      id: "stair-landing-pad",
      category: "framing",
      name:
        raw.marketStandard === "us"
          ? 'Concrete Stair Landing Pad Mix (80 lb Bags)'
          : "25 kg Concrete Footing Landing Pad Mix",
      subtitle: `4" (100 mm) frost/rot-break pad at stair foot (${formatMm(stairWidthMm, raw.unitSystem)} × ${raw.marketStandard === "us" ? "3'" : "0.9 m"})`,
      exactQtyLabel: `${padVolumeM3.toFixed(2)} m³`,
      purchaseCount: landingPadBags,
      purchaseUnitLabel: landingPadBags === 1 ? "bag" : "bags",
      packSizeLabel: raw.marketStandard === "us" ? "80 lb bag" : "25 kg bag",
      defaultUnitPrice: 0,
      affiliateQuery: "concrete mix 80 lb bag stair landing pad",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Divide total rise into equal risers",
      formula: `${formatMm(totalRiseMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} ÷ ${riserCount} risers`,
      result: `${formatMm(actualRiserMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} each (Bottom drop cut: ${formatMm(bottomRiserCutMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })})`,
    },
    {
      step: "2. Total horizontal run & slope",
      formula: `${treadCount} treads × ${formatMm(treadRunMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}`,
      result: `${formatMm(totalRunMm, raw.unitSystem)} (${slopeAngleDeg.toFixed(1)}°)`,
    },
    {
      step: "3. Stringer diagonal & throat check",
      formula: `${treadCount} × √(Riser² + Tread²) + 250 mm allowance · Throat = Stock ${formatMm(stringerStockWidthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} - Notch`,
      result: `${formatMm(stringerLengthMm, raw.unitSystem)} (${formatMm(throatDepthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} throat)`,
    },
    {
      step: "4. Stringers across the full stair width",
      formula: `max(3, ceil(${formatMm(stairWidthMm, raw.unitSystem)} ÷ ${formatMm(stringerSpacingMm, raw.unitSystem)}) + 1)`,
      result: `${stringerCount} stringers including both ends, ${stringerCount - 1} equal intervals`,
    },
  ];

  const warnings: string[] = [];
  warnings.push("Geometry only. Check headroom, clear width, nosings, framing and local rules separately. Tread stock assumes a 3 mm cut.");
  if (!stockFits) {
    materials.length = 0;
    warnings.push("A continuous stringer or tread exceeds stock length. No shopping list available.");
  }
  if (!allCodesPassed) {
    warnings.push(
      `One or more measurements fall outside ${r.codeName} guidelines. Adjust step count, tread run, or stringer stock width.`,
    );
  }
  if (stringerLengthMm > recommendedStockLengthMm) {
    warnings.push(
      `Calculated stringer length (${formatMm(stringerLengthMm, raw.unitSystem)}) exceeds standard single-board stock; arrange a structural review before ordering.`,
    );
  }

  return {
    input: {
      ...raw,
      totalRiseMm,
      stairWidthMm,
      targetRiserMm,
      treadRunMm,
      treadThicknessMm,
      stringerStockWidthMm,
      stringerSpacingMm,
      includeHandrail,
      handrailSides,
      includeLandingPad,
    },
    codeName: r.codeName,
    riserCount,
    treadCount,
    actualRiserMm: round(actualRiserMm, 2),
    bottomRiserCutMm: round(bottomRiserCutMm, 2),
    totalRunMm: round(totalRunMm, 1),
    slopeAngleDeg: round(slopeAngleDeg, 1),
    stringerLengthMm: round(stringerLengthMm, 1),
    recommendedStockLengthMm,
    throatDepthMm: round(throatDepthMm, 1),
    stringerCount,
    layoutIntervalMm,
    comfortValueMm: round(comfortValueMm, 1),
    handrailLengthMm,
    landingPadBags,
    codeChecks,
    allCodesPassed,
    steps,
    materials,
    mathProof,
    warnings,
  };
}
