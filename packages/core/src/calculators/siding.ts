import { purchaseCeil } from "../engine/packaging";
import { type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatLinear, formatMm, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type SidingMaterialType =
  | "vinyl-lap"
  | "fiber-cement"
  | "wood-clapboard"
  | "timber-cladding";

export interface SidingInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  materialType: SidingMaterialType;
  wallLengthMm: number;
  wallHeightMm: number;
  wallCount: number;
  gableWidthMm: number;
  gableHeightMm: number;
  gableCount: number;
  windowCount: number;
  windowWidthMm: number;
  windowHeightMm: number;
  doorCount: number;
  doorWidthMm: number;
  doorHeightMm: number;
  outsideCorners: number;
  insideCorners: number;
  scenario: ScenarioId;
  includeFurringStrips?: boolean;
  includeRigidFoam?: boolean;
  includeFlashingTape?: boolean;
  includeCaulk?: boolean;
  vinylPiecesPerCarton?: number;
}

export interface SidingPreset {
  id: string;
  label: string;
  materialType: SidingMaterialType;
  wallLengthMm: number;
  wallHeightMm: number;
  wallCount: number;
  gableWidthMm: number;
  gableHeightMm: number;
  gableCount: number;
  windowCount: number;
  windowWidthMm: number;
  windowHeightMm: number;
  doorCount: number;
  doorWidthMm: number;
  doorHeightMm: number;
  outsideCorners: number;
  insideCorners: number;
}

export interface SidingResult {
  input: SidingInput;
  wallAreaM2: number;
  gableAreaM2: number;
  grossAreaM2: number;
  openingsAreaM2: number;
  netAreaM2: number;
  squaresUs: number;
  vinyl: { piecesPerSquare: number; piecesWithWaste: number; cartons: number } | null;
  perimeterRunM: number;
  trimRunM: number;
  furringStripsCount: number;
  rigidFoamSheets: number;
  flashingTapeRolls: number;
  caulkTubes: number;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
}

export const SIDING_PRESETS: Record<MarketStandard, SidingPreset[]> = {
  us: [
    {
      id: "us-vinyl-ranch",
      label: "40×28 Ranch House (Vinyl Lap)",
      materialType: "vinyl-lap",
      wallLengthMm: 34 * MM_PER_FOOT,
      wallHeightMm: 9 * MM_PER_FOOT,
      wallCount: 4,
      gableWidthMm: 28 * MM_PER_FOOT,
      gableHeightMm: 7 * MM_PER_FOOT,
      gableCount: 2,
      windowCount: 10,
      windowWidthMm: 36 * MM_PER_INCH,
      windowHeightMm: 54 * MM_PER_INCH,
      doorCount: 2,
      doorWidthMm: 36 * MM_PER_INCH,
      doorHeightMm: 80 * MM_PER_INCH,
      outsideCorners: 4,
      insideCorners: 0,
    },
    {
      id: "us-hardie-gable",
      label: "Craftsman Fiber Cement + Gable",
      materialType: "fiber-cement",
      wallLengthMm: 28 * MM_PER_FOOT,
      wallHeightMm: 10 * MM_PER_FOOT,
      wallCount: 4,
      gableWidthMm: 26 * MM_PER_FOOT,
      gableHeightMm: 8 * MM_PER_FOOT,
      gableCount: 2,
      windowCount: 8,
      windowWidthMm: 36 * MM_PER_INCH,
      windowHeightMm: 60 * MM_PER_INCH,
      doorCount: 2,
      doorWidthMm: 36 * MM_PER_INCH,
      doorHeightMm: 80 * MM_PER_INCH,
      outsideCorners: 6,
      insideCorners: 2,
    },
  ],
  uk: [
    {
      id: "uk-timber-extension",
      label: "Garden Extension (Shiplap Cladding)",
      materialType: "timber-cladding",
      wallLengthMm: 6000,
      wallHeightMm: 2500,
      wallCount: 3,
      gableWidthMm: 4500,
      gableHeightMm: 1200,
      gableCount: 2,
      windowCount: 3,
      windowWidthMm: 1200,
      windowHeightMm: 1100,
      doorCount: 1,
      doorWidthMm: 1800,
      doorHeightMm: 2100,
      outsideCorners: 4,
      insideCorners: 0,
    },
    {
      id: "uk-fibre-cement-facade",
      label: "Semi-Detached Fibre Cement",
      materialType: "fiber-cement",
      wallLengthMm: 7500,
      wallHeightMm: 5200,
      wallCount: 3,
      gableWidthMm: 6500,
      gableHeightMm: 2100,
      gableCount: 1,
      windowCount: 6,
      windowWidthMm: 1200,
      windowHeightMm: 1200,
      doorCount: 1,
      doorWidthMm: 950,
      doorHeightMm: 2100,
      outsideCorners: 2,
      insideCorners: 0,
    },
  ],
  eu: [
    {
      id: "eu-holzfassade",
      label: "Holzfassade / Rhombusleiste (10 m)",
      materialType: "timber-cladding",
      wallLengthMm: 10_000,
      wallHeightMm: 3000,
      wallCount: 4,
      gableWidthMm: 8000,
      gableHeightMm: 2200,
      gableCount: 2,
      windowCount: 8,
      windowWidthMm: 1200,
      windowHeightMm: 1300,
      doorCount: 2,
      doorWidthMm: 1000,
      doorHeightMm: 2100,
      outsideCorners: 4,
      insideCorners: 0,
    },
    {
      id: "eu-faserzement",
      label: "Faserzement-Stülpschalung",
      materialType: "fiber-cement",
      wallLengthMm: 9000,
      wallHeightMm: 2800,
      wallCount: 4,
      gableWidthMm: 7500,
      gableHeightMm: 1800,
      gableCount: 2,
      windowCount: 6,
      windowWidthMm: 1100,
      windowHeightMm: 1250,
      doorCount: 1,
      doorWidthMm: 1000,
      doorHeightMm: 2100,
      outsideCorners: 4,
      insideCorners: 2,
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

export function createDefaultSidingInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = marketStandard === "us" ? "imperial_frac" : "metric",
): SidingInput {
  const p = SIDING_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    materialType: p.materialType,
    wallLengthMm: p.wallLengthMm,
    wallHeightMm: p.wallHeightMm,
    wallCount: p.wallCount,
    gableWidthMm: p.gableWidthMm,
    gableHeightMm: p.gableHeightMm,
    gableCount: p.gableCount,
    windowCount: p.windowCount,
    windowWidthMm: p.windowWidthMm,
    windowHeightMm: p.windowHeightMm,
    doorCount: p.doorCount,
    doorWidthMm: p.doorWidthMm,
    doorHeightMm: p.doorHeightMm,
    outsideCorners: p.outsideCorners,
    insideCorners: p.insideCorners,
    scenario: "recommended",
    includeFurringStrips: marketStandard !== "us" || p.materialType === "timber-cladding",
    includeRigidFoam: false,
    includeFlashingTape: true,
    includeCaulk: true,
  };
}

export function computeSiding(raw: SidingInput): SidingResult {
  const isUs = raw.marketStandard === "us";

  const wallLengthMm = clamp(raw.wallLengthMm, 1000, 50_000);
  const wallHeightMm = clamp(raw.wallHeightMm, 1000, 15_000);
  const wallCount = clamp(Math.round(raw.wallCount), 1, 12);
  const gableWidthMm = clamp(raw.gableWidthMm, 0, 40_000);
  const gableHeightMm = clamp(raw.gableHeightMm, 0, 12_000);
  const gableCount = clamp(Math.round(raw.gableCount), 0, 8);
  const windowCount = clamp(Math.round(raw.windowCount), 0, 60);
  const windowWidthMm = clamp(raw.windowWidthMm, 200, 5000);
  const windowHeightMm = clamp(raw.windowHeightMm, 200, 4000);
  const doorCount = clamp(Math.round(raw.doorCount), 0, 20);
  const doorWidthMm = clamp(raw.doorWidthMm, 500, 5000);
  const doorHeightMm = clamp(raw.doorHeightMm, 1000, 4000);
  const outsideCorners = clamp(Math.round(raw.outsideCorners), 0, 24);
  const insideCorners = clamp(Math.round(raw.insideCorners), 0, 24);
  const includeFurringStrips =
    raw.includeFurringStrips ?? (raw.marketStandard !== "us" || raw.materialType === "timber-cladding");
  const includeRigidFoam = raw.includeRigidFoam ?? false;
  const includeFlashingTape = raw.includeFlashingTape ?? true;
  const includeCaulk = raw.includeCaulk ?? true;

  const wallAreaM2 = (wallLengthMm * wallHeightMm * wallCount) / 1_000_000;
  const gableAreaM2 = (0.5 * gableWidthMm * gableHeightMm * gableCount) / 1_000_000;
  const grossAreaM2 = wallAreaM2 + gableAreaM2;

  const rawOpeningsM2 =
    (windowCount * windowWidthMm * windowHeightMm +
      doorCount * doorWidthMm * doorHeightMm) /
    1_000_000;
  const openingsAreaM2 = Math.min(rawOpeningsM2, grossAreaM2);
  const netAreaM2 = Math.max(0, grossAreaM2 - openingsAreaM2);
  const squaresUs = netAreaM2 / 9.290304;

  const perimeterRunM = (wallLengthMm * wallCount) / 1000;
  const trimRunM =
    (windowCount * 2 * (windowWidthMm + windowHeightMm) +
      doorCount * (doorWidthMm + 2 * doorHeightMm)) /
    1000;

  const wasteFactor = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const targetAreaM2 = netAreaM2 * wasteFactor;
  const materials: MaterialLineItem[] = [];
  let vinyl: SidingResult["vinyl"] = null;
  const pieces = clamp(Math.round(raw.vinylPiecesPerCarton ?? 24), 1, 100);

  if (raw.materialType === "vinyl-lap") {
    // 1 box of standard vinyl lap siding = 2 squares (200 sq ft = 18.58 m²)
    const boxM2 = isUs ? 2 * 9.290304 : 18.58;
    const boxes = purchaseCeil(targetAreaM2 / boxM2);
    if (isUs) {
      vinyl = { piecesPerSquare: pieces / 2, piecesWithWaste: purchaseCeil(targetAreaM2 * pieces / boxM2), cartons: boxes };
    }
    materials.push({
      id: "siding-panels",
      category: "sheets",
      name: isUs ? "Vinyl Lap Siding (2-Square Carton)" : "uPVC Weatherboard Cladding Pack",
      subtitle: `${SCENARIOS[raw.scenario].label} · ${formatArea(boxes * boxM2, raw.unitSystem)} covered`,
      exactQtyLabel: `${round(squaresUs, 2)} sq (${formatArea(netAreaM2, raw.unitSystem)})`,
      purchaseCount: boxes,
      purchaseUnitLabel: boxes === 1 ? "carton" : "cartons",
      packSizeLabel: isUs ? `200 sq ft carton (${pieces} pcs)` : "18.5 m² pack",
      defaultUnitPrice: 0,
      affiliateQuery: "vinyl lap siding box",
    });
  } else if (raw.materialType === "fiber-cement") {
    // HardiePlank 8.25" (7" exposure x 12') = ~0.65 m² net per plank; UK/EU Cedral = ~0.58 m²
    const plankM2 = isUs ? 0.65 : 0.58;
    const planks = Math.max(1, purchaseCeil(targetAreaM2 / plankM2));
    materials.push({
      id: "siding-panels",
      category: "sheets",
      name: isUs ? 'Fiber Cement Lap Plank (8-1/4" × 12\')' : "Fibre Cement Weatherboard (190×3600 mm)",
      subtitle: `${SCENARIOS[raw.scenario].label} · net ${formatArea(planks * plankM2, raw.unitSystem)}`,
      exactQtyLabel: formatArea(netAreaM2, raw.unitSystem),
      purchaseCount: planks,
      purchaseUnitLabel: planks === 1 ? "plank" : "planks",
      packSizeLabel: isUs ? "7 sq ft net exposure" : "0.58 m² net exposure",
      defaultUnitPrice: 0,
      affiliateQuery: isUs ? "fiber cement lap siding plank" : "fibre cement cladding board",
    });
  } else {
    // Wood clapboard / UK-EU shiplap / Rhombusleiste (~0.52 m² net per board)
    const boardM2 = isUs ? 0.52 : 0.5;
    const boards = Math.max(1, purchaseCeil(targetAreaM2 / boardM2));
    materials.push({
      id: "siding-panels",
      category: "framing",
      name:
        raw.materialType === "wood-clapboard"
          ? "Cedar / Pine Clapboard Siding (12')"
          : "Treated Timber Shiplap / Cladding (3.6 m)",
      subtitle: `${SCENARIOS[raw.scenario].label} · ${formatArea(boards * boardM2, raw.unitSystem)} net`,
      exactQtyLabel: formatArea(netAreaM2, raw.unitSystem),
      purchaseCount: boards,
      purchaseUnitLabel: boards === 1 ? "board" : "boards",
      packSizeLabel: isUs ? "5.6 sq ft exposure" : "0.50 m² net exposure",
      defaultUnitPrice: 0,
      affiliateQuery: isUs ? "cedar bevel siding" : "timber shiplap cladding",
    });
  }

  // Housewrap / breather membrane (US 9x100 = 83.6 m², EU/UK 1.5x50m = 75 m²)
  const wrapRollM2 = isUs ? 83.6 : 75;
  const wrapRolls = Math.max(1, purchaseCeil((grossAreaM2 * 1.12) / wrapRollM2));
  materials.push({
    id: "siding-housewrap",
    category: "sheets",
    name: isUs ? "Housewrap Weather Barrier (9' × 100')" : "Breathable Facade Membrane (1.5 × 50 m)",
    subtitle: "Covers gross facade +12% seam overlaps",
    exactQtyLabel: formatArea(grossAreaM2, raw.unitSystem),
    purchaseCount: wrapRolls,
    purchaseUnitLabel: wrapRolls === 1 ? "roll" : "rolls",
    packSizeLabel: isUs ? "900 sq ft roll" : "75 m² roll",
    defaultUnitPrice: 0,
    affiliateQuery: isUs ? "tyvek housewrap 9x100" : "breathable facade membrane roll",
  });

  // Optional ventilated rainscreen furring strips / battens @ 400 mm (16") O.C.
  const battenLenM = (grossAreaM2 / 0.4) * 1.1;
  const battenStickM = isUs ? 8 * 0.3048 : 2.4;
  const furringStripsCount = includeFurringStrips ? Math.max(1, purchaseCeil(battenLenM / battenStickM)) : 0;
  if (includeFurringStrips && furringStripsCount > 0) {
    materials.push({
      id: "siding-furring",
      category: "framing",
      name: isUs ? "1×3 Treated Rainscreen Furring Strips (8')" : "25×50 mm Treated Ventilated Battens (2.4 m)",
      subtitle: "Vertical 400 mm (16\" O.C.) air-gap drainage cavity (+10%)",
      exactQtyLabel: formatLinear(battenLenM, raw.unitSystem),
      purchaseCount: furringStripsCount,
      purchaseUnitLabel: furringStripsCount === 1 ? "batten" : "battens",
      packSizeLabel: isUs ? "8 ft treated strip" : "2.4 m treated batten",
      defaultUnitPrice: 0,
      affiliateQuery: "treated furring strips rainscreen battens",
    });
  }

  // Optional 25 mm / 1" continuous exterior rigid foam sheathing
  const foamSheetM2 = isUs ? 2.97 : 2.88;
  const rigidFoamSheets = includeRigidFoam ? Math.max(1, purchaseCeil((netAreaM2 * 1.08) / foamSheetM2)) : 0;
  if (includeRigidFoam && rigidFoamSheets > 0) {
    materials.push({
      id: "siding-rigid-foam",
      category: "sheets",
      name: isUs ? "1\" Continuous Rigid XPS Foam Board (4' × 8')" : "25 mm Continuous Exterior PIR / XPS Board (1200×2400 mm)",
      subtitle: "Breaks thermal bridging across wall studs (+8% waste)",
      exactQtyLabel: formatArea(netAreaM2 * 1.08, raw.unitSystem),
      purchaseCount: rigidFoamSheets,
      purchaseUnitLabel: rigidFoamSheets === 1 ? "sheet" : "sheets",
      packSizeLabel: isUs ? "32 sq ft board" : "2.88 m² board",
      defaultUnitPrice: 0,
      affiliateQuery: "1 inch rigid xps foam sheathing 4x8",
    });
  }

  // Starter strip
  const starterStickM = isUs ? 12 * 0.3048 : 3.0;
  const starterSticks = Math.max(1, purchaseCeil((perimeterRunM * 1.05) / starterStickM));
  materials.push({
    id: "siding-starter",
    category: "framing",
    name: isUs ? "Starter Strip (12' Lengths)" : "Starter Profile / Base Drip Trim (3 m)",
    subtitle: "Base course around wall perimeter (+5%)",
    exactQtyLabel: formatLinear(perimeterRunM, raw.unitSystem),
    purchaseCount: starterSticks,
    purchaseUnitLabel: starterSticks === 1 ? "piece" : "pieces",
    packSizeLabel: isUs ? "12 ft strip" : "3.0 m profile",
    defaultUnitPrice: 0,
    affiliateQuery: "siding starter strip",
  });

  // Corner posts
  const cornerPostLengthM = isUs ? 10 * 0.3048 : 3.0;
  const cornerTotalM = (outsideCorners + insideCorners) * (wallHeightMm / 1000);
  const cornerPosts = purchaseCeil((cornerTotalM * 1.05) / cornerPostLengthM);
  if (cornerPosts > 0) {
    materials.push({
      id: "siding-corners",
      category: "framing",
      name: `Outside & Inside Corner Trim (${outsideCorners} out / ${insideCorners} in)`,
      subtitle: `${formatLinear(cornerTotalM, raw.unitSystem)} vertical corner run`,
      exactQtyLabel: formatLinear(cornerTotalM, raw.unitSystem),
      purchaseCount: cornerPosts,
      purchaseUnitLabel: cornerPosts === 1 ? "post" : "posts",
      packSizeLabel: isUs ? "10 ft corner post" : "3.0 m corner profile",
      defaultUnitPrice: 0,
      affiliateQuery: "siding outside corner post",
    });
  }

  // Window & Door J-channel / perimeter trim
  const trimStickM = isUs ? 12.5 * 0.3048 : 3.0;
  const trimSticks = trimRunM > 0 ? Math.max(1, purchaseCeil((trimRunM * 1.1) / trimStickM)) : 0;
  if (trimSticks > 0) {
    materials.push({
      id: "siding-trim",
      category: "framing",
      name: isUs
        ? `Window & Door J-Channel Trim (${windowCount + doorCount} openings)`
        : `Window & Door Perimeter Trim (${windowCount + doorCount} openings)`,
      subtitle: "Surrounds windows & door jambs (+10%)",
      exactQtyLabel: formatLinear(trimRunM, raw.unitSystem),
      purchaseCount: trimSticks,
      purchaseUnitLabel: trimSticks === 1 ? "piece" : "pieces",
      packSizeLabel: isUs ? "12'-6\" length" : "3.0 m length",
      defaultUnitPrice: 0,
      affiliateQuery: "siding j channel trim",
    });
  }

  // Fasteners (~650 fasteners per 100 m² -> ~6.5/m²)
  const fastenersNeeded = purchaseCeil(netAreaM2 * 7.5);
  const nailBoxes = Math.max(1, purchaseCeil(fastenersNeeded / 1000));
  materials.push({
    id: "siding-fasteners",
    category: "fasteners",
    name:
      raw.materialType === "vinyl-lap"
        ? "Corrosion-Resistant Roofing / Siding Nails (1,000/box)"
        : "Stainless Steel Ring-Shank Siding Nails (1,000/box)",
    subtitle: `~${fastenersNeeded.toLocaleString("en-US")} fasteners estimated`,
    exactQtyLabel: `${fastenersNeeded} pcs`,
    purchaseCount: nailBoxes,
    purchaseUnitLabel: nailBoxes === 1 ? "box" : "boxes",
    packSizeLabel: "1,000 fasteners / box",
    defaultUnitPrice: 0,
    affiliateQuery: "stainless siding nails box",
  });

  // Optional butyl window/door flashing & housewrap seam tape
  const flashingNeededM = trimRunM * 1.15 + grossAreaM2 * 0.45;
  const tapeRollM = isUs ? 75 * 0.3048 : 25;
  const flashingTapeRolls = includeFlashingTape ? Math.max(1, purchaseCeil(flashingNeededM / tapeRollM)) : 0;
  if (includeFlashingTape && flashingTapeRolls > 0) {
    materials.push({
      id: "siding-flashing-tape",
      category: "fasteners",
      name: isUs ? "Butyl Window/Door Flashing & Seam Tape (4\" × 75')" : "EPDM / Butyl Window Flashing & Seam Tape (100 mm × 25 m)",
      subtitle: "Seals opening flanges and housewrap horizontal laps",
      exactQtyLabel: formatLinear(flashingNeededM, raw.unitSystem),
      purchaseCount: flashingTapeRolls,
      purchaseUnitLabel: flashingTapeRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "75 ft butyl roll" : "25 m tape roll",
      defaultUnitPrice: 0,
      affiliateQuery: "butyl window flashing tape housewrap seam tape",
    });
  }

  // Optional color-matched exterior caulk
  const caulkRunM = trimRunM + cornerTotalM;
  const caulkTubes = includeCaulk && caulkRunM > 0 ? Math.max(1, purchaseCeil(caulkRunM / 9)) : 0;
  if (includeCaulk && caulkTubes > 0) {
    materials.push({
      id: "siding-caulk",
      category: "finishing",
      name: isUs ? "Paintable Exterior Elastomeric / Urethane Caulk (10.1 oz)" : "Exterior MS-Polymer Facade Sealant (310 ml)",
      subtitle: "Seals trim butt joints, corners & window casings",
      exactQtyLabel: formatLinear(caulkRunM, raw.unitSystem),
      purchaseCount: caulkTubes,
      purchaseUnitLabel: caulkTubes === 1 ? "tube" : "tubes",
      packSizeLabel: isUs ? "10.1 oz tube (~30 LF)" : "310 ml tube (~9 m)",
      defaultUnitPrice: 0,
      affiliateQuery: "exterior polyurethane siding caulk",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Rectangular wall facade",
      formula: `${formatMm(wallLengthMm, raw.unitSystem)} × ${formatMm(wallHeightMm, raw.unitSystem)} × ${wallCount}`,
      result: formatArea(wallAreaM2, raw.unitSystem),
    },
    {
      step: "2. Triangular gable peaks",
      formula: `0.5 × ${formatMm(gableWidthMm, raw.unitSystem)} × ${formatMm(gableHeightMm, raw.unitSystem)} × ${gableCount}`,
      result: formatArea(gableAreaM2, raw.unitSystem),
    },
    {
      step: "3. Net clad area (minus openings)",
      formula: `${formatArea(grossAreaM2, raw.unitSystem)} - ${formatArea(openingsAreaM2, raw.unitSystem)}`,
      result: `${formatArea(netAreaM2, raw.unitSystem)} (${round(squaresUs, 2)} US squares)`,
    },
    {
      step: "4. Rainscreen, insulation & flashing envelope",
      formula: `${includeFurringStrips ? `${furringStripsCount} battens` : "direct-to-sheathing"}${includeRigidFoam ? ` + ${rigidFoamSheets} foam sheets` : ""}`,
      result: `${includeFlashingTape ? `${flashingTapeRolls} tape rolls` : "no tape"}${includeCaulk ? ` · ${caulkTubes} caulk tubes` : ""}`,
    },
  ];

  return {
    input: {
      ...raw,
      vinylPiecesPerCarton: pieces,
      wallLengthMm,
      wallHeightMm,
      wallCount,
      gableWidthMm,
      gableHeightMm,
      gableCount,
      windowCount,
      windowWidthMm,
      windowHeightMm,
      doorCount,
      doorWidthMm,
      doorHeightMm,
      outsideCorners,
      insideCorners,
      includeFurringStrips,
      includeRigidFoam,
      includeFlashingTape,
      includeCaulk,
    },
    wallAreaM2: round(wallAreaM2, 2),
    gableAreaM2: round(gableAreaM2, 2),
    grossAreaM2: round(grossAreaM2, 2),
    openingsAreaM2: round(openingsAreaM2, 2),
    netAreaM2: round(netAreaM2, 2),
    squaresUs: round(squaresUs, 2),
    vinyl,
    perimeterRunM: round(perimeterRunM, 2),
    trimRunM: round(trimRunM, 2),
    furringStripsCount: netAreaM2 > 0 ? furringStripsCount : 0,
    rigidFoamSheets: netAreaM2 > 0 ? rigidFoamSheets : 0,
    flashingTapeRolls: netAreaM2 > 0 ? flashingTapeRolls : 0,
    caulkTubes: netAreaM2 > 0 ? caulkTubes : 0,
    materials: netAreaM2 > 0 ? materials : [],
    mathProof,
  };
}
