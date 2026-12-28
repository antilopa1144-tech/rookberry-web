import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatLinear, formatMm, MM_PER_FOOT, MM_PER_INCH, SQFT_PER_M2 } from "../units/dimension";

export type RoofType = "gable" | "shed" | "hip";
export type RoofMaterialType = "shingles" | "metal" | "tiles";

export interface RoofingMarketStandard {
  market: MarketStandard;
  shingleBundleCoverageM2: number;
  shingleBundleLabel: string;
  metalPanelCoverWidthMm: number;
  tilesPerM2: number;
  underlaymentRollM2: number;
  underlaymentRollLabel: string;
  iceShieldRollM2: number;
  iceShieldRollLabel: string;
  dripEdgeLengthMm: number;
  dripEdgeLabel: string;
  ridgeCapCoverageM: number;
  ridgeCapLabel: string;
  defaultPrices: {
    shingleBundle: number;
    metalSheetPerM2: number;
    tileEach: number;
    underlaymentRoll: number;
    iceShieldRoll: number;
    dripEdge: number;
    ridgeCapBundle: number;
    nailsBox: number;
  };
}

export const ROOFING_STANDARDS: Record<MarketStandard, RoofingMarketStandard> = {
  us: {
    market: "us",
    shingleBundleCoverageM2: 9.290304 / 3, // 33.33 sq ft (3 bundles = 1 square)
    shingleBundleLabel: "Architectural Shingle Bundle (33.3 sq ft)",
    metalPanelCoverWidthMm: 914.4, // 36" rib metal coverage
    tilesPerM2: 10.76,
    underlaymentRollM2: 92.9, // 1000 sq ft synthetic roll
    underlaymentRollLabel: "Synthetic Underlayment Roll (10 sq)",
    iceShieldRollM2: 18.58, // 200 sq ft
    iceShieldRollLabel: "Ice & Water Shield Roll (200 sq ft)",
    dripEdgeLengthMm: 10 * MM_PER_FOOT,
    dripEdgeLabel: "10' Aluminum Drip Edge",
    ridgeCapCoverageM: 6.096, // 20 lf bundle
    ridgeCapLabel: "Hip & Ridge Cap Bundle (20 lf)",
    defaultPrices: {
      shingleBundle: 0,
      metalSheetPerM2: 0,
      tileEach: 0,
      underlaymentRoll: 0,
      iceShieldRoll: 0,
      dripEdge: 0,
      ridgeCapBundle: 0,
      nailsBox: 0,
    },
  },
  uk: {
    market: "uk",
    shingleBundleCoverageM2: 3.0,
    shingleBundleLabel: "Bitumen Shingle Pack (3.0 m²)",
    metalPanelCoverWidthMm: 1000,
    tilesPerM2: 10,
    underlaymentRollM2: 75, // 1.5m x 50m breathable membrane
    underlaymentRollLabel: "Breathable Felt Membrane (1.5×50 m)",
    iceShieldRollM2: 20,
    iceShieldRollLabel: "Eaves Support / Barrier Roll (20 m²)",
    dripEdgeLengthMm: 2500,
    dripEdgeLabel: "2.5 m Eaves Drip Tray / Fascia Trim",
    ridgeCapCoverageM: 6.0,
    ridgeCapLabel: "Ridge Tile / Cap Pack (6 m)",
    defaultPrices: {
      shingleBundle: 0,
      metalSheetPerM2: 0,
      tileEach: 0,
      underlaymentRoll: 0,
      iceShieldRoll: 0,
      dripEdge: 0,
      ridgeCapBundle: 0,
      nailsBox: 0,
    },
  },
  eu: {
    market: "eu",
    shingleBundleCoverageM2: 3.0,
    shingleBundleLabel: "Bitumen Shingle Pack (3.0 m²)",
    metalPanelCoverWidthMm: 1050,
    tilesPerM2: 10,
    underlaymentRollM2: 75,
    underlaymentRollLabel: "Roof Membrane Roll (1.5×50 m)",
    iceShieldRollM2: 20,
    iceShieldRollLabel: "Eaves Protection Membrane (20 m²)",
    dripEdgeLengthMm: 2500,
    dripEdgeLabel: "2.5 m Metal Drip Flashing",
    ridgeCapCoverageM: 6.0,
    ridgeCapLabel: "Ridge Cap Set (6 m)",
    defaultPrices: {
      shingleBundle: 0,
      metalSheetPerM2: 0,
      tileEach: 0,
      underlaymentRoll: 0,
      iceShieldRoll: 0,
      dripEdge: 0,
      ridgeCapBundle: 0,
      nailsBox: 0,
    },
  },
};

export interface RoofingCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  roofType: RoofType;
  buildingLengthMm: number;
  buildingWidthMm: number;
  overhangMm: number;
  pitchRisePer12: number;
  materialType: RoofMaterialType;
  scenario: ScenarioId;
  includeUnderlayment: boolean;
  includeFlashing: boolean;
  includeDecking?: boolean;
  includeStarterStrip?: boolean;
  includeRidgeVent?: boolean;
  includePipeBoots?: number;
}

export interface RoofingScenarioSummary {
  id: ScenarioId;
  label: string;
  wastePercent: number;
  areaM2: number;
  squares: number;
  bundlesOrUnits: number;
}

export interface RoofingCalculatorResult {
  input: RoofingCalculatorInput;
  footprintAreaM2: number;
  roofAreaM2: number;
  roofSquares: number;
  pitchAngleDeg: number;
  slopeFactor: number;
  ridgeHeightMm: number;
  rafterLengthMm: number;
  scenarios: Record<ScenarioId, RoofingScenarioSummary>;
  activeScenario: RoofingScenarioSummary;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

export interface RoofingPreset {
  id: string;
  label: string;
  roofType: RoofType;
  buildingLengthMm: number;
  buildingWidthMm: number;
  overhangMm: number;
  pitchRisePer12: number;
}

export const ROOFING_PRESETS: Record<MarketStandard, RoofingPreset[]> = {
  us: [
    {
      id: "us-ranch-28x44",
      label: "28×44 Ranch Gable (6:12)",
      roofType: "gable",
      buildingLengthMm: 44 * MM_PER_FOOT,
      buildingWidthMm: 28 * MM_PER_FOOT,
      overhangMm: 16 * MM_PER_INCH,
      pitchRisePer12: 6,
    },
    {
      id: "us-garage-24x24",
      label: "24×24 Garage Gable (5:12)",
      roofType: "gable",
      buildingLengthMm: 24 * MM_PER_FOOT,
      buildingWidthMm: 24 * MM_PER_FOOT,
      overhangMm: 12 * MM_PER_INCH,
      pitchRisePer12: 5,
    },
    {
      id: "us-shed-12x16",
      label: "12×16 Lean-To Shed (4:12)",
      roofType: "shed",
      buildingLengthMm: 16 * MM_PER_FOOT,
      buildingWidthMm: 12 * MM_PER_FOOT,
      overhangMm: 12 * MM_PER_INCH,
      pitchRisePer12: 4,
    },
  ],
  uk: [
    {
      id: "uk-house-10x7",
      label: "10×7 m Gable Roof (35°)",
      roofType: "gable",
      buildingLengthMm: 10000,
      buildingWidthMm: 7000,
      overhangMm: 300,
      pitchRisePer12: 8.4,
    },
    {
      id: "uk-extension-5x4",
      label: "5×4 m Lean-To Extension (18°)",
      roofType: "shed",
      buildingLengthMm: 5000,
      buildingWidthMm: 4000,
      overhangMm: 250,
      pitchRisePer12: 4,
    },
  ],
  eu: [
    {
      id: "eu-house-12x8",
      label: "12×8 m Gable Roof (30°)",
      roofType: "gable",
      buildingLengthMm: 12000,
      buildingWidthMm: 8000,
      overhangMm: 400,
      pitchRisePer12: 7,
    },
    {
      id: "eu-hip-11x9",
      label: "11×9 m Hip Roof (26°)",
      roofType: "hip",
      buildingLengthMm: 11000,
      buildingWidthMm: 9000,
      overhangMm: 500,
      pitchRisePer12: 6,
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

export function createDefaultRoofingInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): RoofingCalculatorInput {
  const preset = ROOFING_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    roofType: preset.roofType,
    buildingLengthMm: preset.buildingLengthMm,
    buildingWidthMm: preset.buildingWidthMm,
    overhangMm: preset.overhangMm,
    pitchRisePer12: preset.pitchRisePer12,
    materialType: marketStandard === "us" ? "shingles" : "tiles",
    scenario: "recommended",
    includeUnderlayment: true,
    includeFlashing: true,
    includeDecking: false,
    includeStarterStrip: true,
    includeRidgeVent: marketStandard !== "uk" && preset.roofType !== "shed",
    includePipeBoots: 2,
  };
}

/** A measured roof face already includes slope and overhang. */
export function shingleTakeoff(areaM2: number, market: MarketStandard, wastePercent: number) {
  const coverage = ROOFING_STANDARDS[market].shingleBundleCoverageM2;
  const surface = Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  return {
    squares: surface * SQFT_PER_M2 / 100,
    netBundles: purchaseCeil(surface / coverage),
    orderBundles: purchaseCeil(surface * (1 + wastePercent / 100) / coverage),
  };
}

export function computeRoofing(raw: RoofingCalculatorInput): RoofingCalculatorResult {
  const std = ROOFING_STANDARDS[raw.marketStandard];
  const buildingLengthMm = clamp(raw.buildingLengthMm, 1000, 60_000);
  const buildingWidthMm = clamp(raw.buildingWidthMm, 1000, 40_000);
  const overhangMm = clamp(raw.overhangMm, 0, 1_500);
  const pitchRisePer12 = clamp(raw.pitchRisePer12, 1, 18);
  const includeDecking = raw.includeDecking ?? false;
  const includeStarterStrip = raw.includeStarterStrip ?? (raw.includeFlashing && raw.materialType === "shingles");
  const includeRidgeVent = raw.includeRidgeVent ?? (raw.roofType !== "shed");
  const includePipeBoots = Math.max(0, Math.min(20, Math.round(raw.includePipeBoots ?? 2)));

  const footprintW = buildingWidthMm + 2 * overhangMm;
  const footprintL = buildingLengthMm + 2 * overhangMm;
  const footprintAreaM2 = (footprintW * footprintL) / 1_000_000;

  const slopeFactor = Math.sqrt(1 + (pitchRisePer12 / 12) ** 2);
  const pitchAngleDeg = Math.atan(pitchRisePer12 / 12) * (180 / Math.PI);
  const roofAreaM2 = footprintAreaM2 * slopeFactor;
  const roofSquares = (roofAreaM2 * SQFT_PER_M2) / 100;

  const spanHalf = raw.roofType === "shed" ? footprintW : (raw.roofType === "hip" ? Math.min(footprintW, footprintL) : footprintW) / 2;
  const ridgeHeightMm = spanHalf * (pitchRisePer12 / 12);
  const rafterLengthMm = Math.sqrt(spanHalf ** 2 + ridgeHeightMm ** 2);

  const hipExtraWaste = raw.roofType === "hip" ? 5 : 0;

  const scenarios = (["tight", "recommended", "safe"] as const).reduce(
    (acc, id) => {
      const wastePercent = SCENARIOS[id].wastePercent + hipExtraWaste;
      const areaM2 = roofAreaM2 * (1 + wastePercent / 100);
      const squares = (areaM2 * SQFT_PER_M2) / 100;
      const bundlesOrUnits =
        raw.materialType === "shingles"
          ? shingleTakeoff(roofAreaM2, raw.marketStandard, wastePercent).orderBundles
          : raw.materialType === "tiles"
            ? Math.max(1, purchaseCeil(areaM2 * std.tilesPerM2))
            : Math.max(1, purchaseCeil(areaM2));
      acc[id] = {
        id,
        label:
          hipExtraWaste > 0
            ? `${id === "tight" ? "Tight" : id === "recommended" ? "Recommended" : "Safe"} (+${wastePercent}%)`
            : SCENARIOS[id].label,
        wastePercent,
        areaM2: round(areaM2, 2),
        squares: round(squares, 2),
        bundlesOrUnits,
      };
      return acc;
    },
    {} as Record<ScenarioId, RoofingScenarioSummary>,
  );

  const activeScenario = scenarios[raw.scenario];
  const materials: MaterialLineItem[] = [];

  if (raw.materialType === "shingles") {
    materials.push({
      id: "roof-shingles",
      category: "sheets",
      name: std.shingleBundleLabel,
      subtitle: `${activeScenario.squares.toFixed(1)} squares (${formatArea(activeScenario.areaM2, raw.unitSystem)})`,
      exactQtyLabel: formatArea(roofAreaM2, raw.unitSystem),
      purchaseCount: activeScenario.bundlesOrUnits,
      purchaseUnitLabel: activeScenario.bundlesOrUnits === 1 ? "bundle" : "bundles",
      packSizeLabel: "3 bundles / square",
      defaultUnitPrice: 0,
      affiliateQuery: "architectural asphalt shingles bundle",
    });
  } else if (raw.materialType === "tiles") {
    materials.push({
      id: "roof-tiles",
      category: "sheets",
      name: "Interlocking Concrete / Clay Roof Tiles",
      subtitle: `~${std.tilesPerM2} tiles/m² (${activeScenario.label})`,
      exactQtyLabel: formatArea(roofAreaM2, raw.unitSystem),
      purchaseCount: activeScenario.bundlesOrUnits,
      purchaseUnitLabel: "tiles",
      packSizeLabel: `${std.tilesPerM2}/m²`,
      defaultUnitPrice: 0,
      affiliateQuery: "interlocking roof tiles",
    });
  } else {
    const numPanels = purchaseCeil(footprintL / std.metalPanelCoverWidthMm) * (raw.roofType === "shed" ? 1 : 2);
    materials.push({
      id: "roof-metal",
      category: "sheets",
      name: "Standing Seam Metal Roofing",
      subtitle: raw.roofType === "hip" ? "Area only. Obtain a hip panel cutting plan." : `~${numPanels} panels cut to ${formatMm(rafterLengthMm, raw.unitSystem)} slope run`,
      exactQtyLabel: formatArea(roofAreaM2, raw.unitSystem),
      purchaseCount: activeScenario.bundlesOrUnits,
      purchaseUnitLabel: "m²",
      packSizeLabel: `Rafter run: ${formatMm(rafterLengthMm, raw.unitSystem)}`,
      defaultUnitPrice: 0,
      affiliateQuery: "standing seam metal roofing panel",
    });
  }

  if (raw.includeUnderlayment) {
    const underlayRolls = Math.max(1, purchaseCeil((roofAreaM2 * 1.1) / std.underlaymentRollM2));
    materials.push({
      id: "roof-underlayment",
      category: "finishing",
      name: std.underlaymentRollLabel,
      subtitle: "Full deck waterproof secondary barrier (+10% overlap)",
      exactQtyLabel: formatArea(roofAreaM2, raw.unitSystem),
      purchaseCount: underlayRolls,
      purchaseUnitLabel: underlayRolls === 1 ? "roll" : "rolls",
      packSizeLabel: formatArea(std.underlaymentRollM2, raw.unitSystem),
      defaultUnitPrice: 0,
      affiliateQuery: "synthetic roofing underlayment roll",
    });

    const eavesLengthM = (raw.roofType === "shed" ? footprintL : footprintL * 2) / 1000;
    const iceAreaM2 = eavesLengthM * 0.9144; // 36" eave strip
    const iceRolls = Math.max(1, purchaseCeil(iceAreaM2 / std.iceShieldRollM2));
    materials.push({
      id: "roof-ice-shield",
      category: "finishing",
      name: std.iceShieldRollLabel,
      subtitle: "Self-adhering membrane along roof eaves",
      exactQtyLabel: formatArea(iceAreaM2, raw.unitSystem),
      purchaseCount: iceRolls,
      purchaseUnitLabel: iceRolls === 1 ? "roll" : "rolls",
      packSizeLabel: formatArea(std.iceShieldRollM2, raw.unitSystem),
      defaultUnitPrice: 0,
      affiliateQuery: "ice and water shield roofing",
    });
  }

  if (raw.includeFlashing) {
    const perimeterMm =
      raw.roofType === "hip"
        ? 2 * (footprintL + footprintW)
        : 2 * footprintL + (raw.roofType === "shed" ? 2 * rafterLengthMm : 4 * rafterLengthMm);
    const dripEdges = Math.max(1, purchaseCeil((perimeterMm * 1.05) / std.dripEdgeLengthMm));
    materials.push({
      id: "roof-drip-edge",
      category: "framing",
      name: std.dripEdgeLabel,
      subtitle: "Covers eaves and rake perimeter (+5%)",
      exactQtyLabel: formatLinear(perimeterMm / 1000, raw.unitSystem),
      purchaseCount: dripEdges,
      purchaseUnitLabel: dripEdges === 1 ? "piece" : "pieces",
      packSizeLabel: formatMm(std.dripEdgeLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "roofing drip edge flashing",
    });

    if (raw.roofType !== "shed") {
      const ridgeM =
        raw.roofType === "gable"
          ? footprintL / 1000
          : (Math.abs(footprintL - footprintW) +
              4 * Math.hypot(spanHalf, spanHalf, ridgeHeightMm)) /
            1000;
      const ridgeBundles = Math.max(1, purchaseCeil((ridgeM * 1.1) / std.ridgeCapCoverageM));
      materials.push({
        id: "roof-ridge-cap",
        category: "sheets",
        name: std.ridgeCapLabel,
        subtitle: raw.roofType === "hip" ? "Main ridge + 4 hip ridges" : "Main gable ridge",
        exactQtyLabel: formatLinear(ridgeM, raw.unitSystem),
        purchaseCount: ridgeBundles,
        purchaseUnitLabel: ridgeBundles === 1 ? "pack" : "packs",
        packSizeLabel: formatLinear(std.ridgeCapCoverageM, raw.unitSystem),
        defaultUnitPrice: 0,
        affiliateQuery: "hip and ridge cap shingles",
      });
    }

    const nailBoxes = Math.max(1, purchaseCeil(activeScenario.squares / 3.5));
    materials.push({
      id: "roof-nails",
      category: "fasteners",
      name: '1-1/4" Galvanized Coil Roofing Nails (5 lb / 7,200 ct)',
      subtitle: "~4–6 nails per shingle/panel",
      exactQtyLabel: `${activeScenario.squares.toFixed(1)} squares`,
      purchaseCount: nailBoxes,
      purchaseUnitLabel: nailBoxes === 1 ? "box" : "boxes",
      packSizeLabel: "~3.5 squares/box",
      defaultUnitPrice: 0,
      affiliateQuery: "coil roofing nails",
    });

    if (includeStarterStrip && raw.materialType === "shingles") {
      const eaveRakeM =
        raw.roofType === "hip"
          ? (2 * (footprintL + footprintW)) / 1000
          : (raw.roofType === "shed" ? footprintL + 2 * rafterLengthMm : 2 * footprintL + 4 * rafterLengthMm) / 1000;
      const starterCoverageM = raw.marketStandard === "us" ? 32.0 : 25.0; // ~105 lf bundle
      const starterBundles = Math.max(1, purchaseCeil((eaveRakeM * 1.05) / starterCoverageM));
      materials.push({
        id: "roof-starter-strip",
        category: "sheets",
        name: raw.marketStandard === "us" ? "Starter Strip Shingle Bundle (105 lf)" : "Eaves Starter Course Roll / Strip (25 m)",
        subtitle: `Seals wind uplift along eaves & rakes (${formatLinear(eaveRakeM, raw.unitSystem)})`,
        exactQtyLabel: formatLinear(eaveRakeM, raw.unitSystem),
        purchaseCount: starterBundles,
        purchaseUnitLabel: starterBundles === 1 ? "bundle" : "bundles",
        packSizeLabel: raw.marketStandard === "us" ? "105 lf/bundle" : "25 m",
        defaultUnitPrice: 0,
        affiliateQuery: "starter strip shingles bundle",
      });
    }

    if (includeRidgeVent && raw.roofType !== "shed" && (raw.roofType !== "hip" || footprintL !== footprintW)) {
      const ventRunM =
        raw.roofType === "gable"
          ? (footprintL - 600) / 1000
          : Math.abs(footprintL - footprintW) / 1000;
      const stickM = raw.marketStandard === "us" ? 1.219 : 1.0; // 4' rigid / 1 m metric vent
      const ventSticks = Math.max(1, purchaseCeil(ventRunM / stickM));
      materials.push({
        id: "roof-ridge-vent",
        category: "finishing",
        name: raw.marketStandard === "us" ? 'Continuous Shingle-Over Ridge Vent (4\' Stick)' : "Continuous Ridge Ventilation Roll / Kit (1 m)",
        subtitle: `Balanced attic exhaust along ${formatLinear(ventRunM, raw.unitSystem)} ridge`,
        exactQtyLabel: formatLinear(ventRunM, raw.unitSystem),
        purchaseCount: ventSticks,
        purchaseUnitLabel: ventSticks === 1 ? "stick" : "sticks",
        packSizeLabel: raw.marketStandard === "us" ? "4 ft / pc" : "1 m / pc",
        defaultUnitPrice: 0,
        affiliateQuery: "ridge vent 4ft shingle over",
      });
    }

    if (includePipeBoots > 0) {
      materials.push({
        id: "roof-pipe-boots",
        category: "fasteners",
        name: "Neoprene Plumbing Vent Pipe Flashing Boots",
        subtitle: `${includePipeBoots} roof penetration${includePipeBoots === 1 ? "" : "s"} + step flashing`,
        exactQtyLabel: `${includePipeBoots} boots`,
        purchaseCount: includePipeBoots,
        purchaseUnitLabel: includePipeBoots === 1 ? "boot" : "boots",
        packSizeLabel: "1 each",
        defaultUnitPrice: 0,
        affiliateQuery: "roof vent pipe boot flashing",
      });
    }
  }

  if (includeDecking) {
    const sheetAreaM2 = raw.marketStandard === "us" ? 2.9729 : 2.9768; // 4x8 ft vs 1220x2440
    const deckSheets = Math.max(1, purchaseCeil((roofAreaM2 * 1.1) / sheetAreaM2));
    materials.push({
      id: "roof-decking",
      category: "framing",
      name: raw.marketStandard === "us" ? '1/2" CDX / OSB Structural Roof Decking (4×8\')' : "15 mm Structural OSB3 Roof Sheathing",
      subtitle: `Covers ${formatArea(roofAreaM2, raw.unitSystem)} sloped deck (+10% rake cuts)`,
      exactQtyLabel: formatArea(roofAreaM2, raw.unitSystem),
      purchaseCount: deckSheets,
      purchaseUnitLabel: deckSheets === 1 ? "sheet" : "sheets",
      packSizeLabel: raw.marketStandard === "us" ? "4×8 ft" : "1220×2440 mm",
      defaultUnitPrice: 0,
      affiliateQuery: "osb plywood roof sheathing panel",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Horizontal footprint (with overhang)",
      formula: `${formatMm(footprintL, raw.unitSystem)} × ${formatMm(footprintW, raw.unitSystem)}`,
      result: formatArea(footprintAreaM2, raw.unitSystem),
    },
    {
      step: "2. Apply pitch slope multiplier",
      formula: `${formatArea(footprintAreaM2, raw.unitSystem)} × ${slopeFactor.toFixed(3)} (${pitchRisePer12}:12 / ${pitchAngleDeg.toFixed(1)}°)`,
      result: `${formatArea(roofAreaM2, raw.unitSystem)} (${roofSquares.toFixed(2)} sq)`,
    },
    {
      step: "3. Add waste allowance",
      formula: `${formatArea(roofAreaM2, raw.unitSystem)} × ${(1 + activeScenario.wastePercent / 100).toFixed(2)} (${activeScenario.label})`,
      result: `${formatArea(activeScenario.areaM2, raw.unitSystem)}`,
    },
  ];

  const warnings: string[] = [];
  if (raw.materialType === "shingles" && pitchRisePer12 < 4) {
    if (pitchRisePer12 < 2) {
      materials.length = 0;
      warnings.push("Below 2:12. Shingle order withheld. Select a roof system approved for this slope.");
    } else {
      warnings.push("Low slope (2:12 to below 4:12). Check product-specific underlayment requirements before ordering. The standard roll allowance excludes any extra layer.");
    }
  }
  if (pitchRisePer12 >= 8) {
    warnings.push(
      `Steep slope (${pitchRisePer12}:12 / ${pitchAngleDeg.toFixed(1)}°): roof brackets/jacks and fall arrest harness are strongly recommended.`,
    );
  }

  return {
    input: {
      ...raw,
      buildingLengthMm,
      buildingWidthMm,
      overhangMm,
      pitchRisePer12,
      includeDecking,
      includeStarterStrip,
      includeRidgeVent,
      includePipeBoots,
    },
    footprintAreaM2: round(footprintAreaM2, 2),
    roofAreaM2: round(roofAreaM2, 2),
    roofSquares: round(roofSquares, 2),
    pitchAngleDeg: round(pitchAngleDeg, 1),
    slopeFactor: round(slopeFactor, 4),
    ridgeHeightMm: round(ridgeHeightMm, 1),
    rafterLengthMm: round(rafterLengthMm, 1),
    scenarios,
    activeScenario,
    materials,
    mathProof,
    warnings,
  };
}
