import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatMm, formatVolume, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type MasonryUnitId =
  | "us-modular-brick"
  | "uk-metric-brick"
  | "us-cmu-8in"
  | "eu-poroton-block";

export type MasonryBondPattern = "running" | "flemish" | "english";

export interface MasonryUnitPreset {
  id: MasonryUnitId;
  market: MarketStandard;
  label: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  jointMm: number;
  isBlock: boolean;
  mortarFactorM3PerUnit: number;
  unitPrice: number;
}

export const MASONRY_UNIT_PRESETS: MasonryUnitPreset[] = [
  {
    id: "us-modular-brick",
    market: "us",
    label: 'US Modular Clay Brick (7-5/8" × 3-5/8" × 2-1/4")',
    lengthMm: 7.625 * MM_PER_INCH,
    widthMm: 3.625 * MM_PER_INCH,
    heightMm: 2.25 * MM_PER_INCH,
    jointMm: 0.375 * MM_PER_INCH,
    isBlock: false,
    mortarFactorM3PerUnit: 0.00048,
    unitPrice: 0,
  },
  {
    id: "us-cmu-8in",
    market: "us",
    label: '8" Hollow CMU Block (15-5/8" × 7-5/8" × 7-5/8")',
    lengthMm: 15.625 * MM_PER_INCH,
    widthMm: 7.625 * MM_PER_INCH,
    heightMm: 7.625 * MM_PER_INCH,
    jointMm: 0.375 * MM_PER_INCH,
    isBlock: true,
    mortarFactorM3PerUnit: 0.0014,
    unitPrice: 0,
  },
  {
    id: "uk-metric-brick",
    market: "uk",
    label: "UK Standard Facing Brick (215 × 102.5 × 65 mm)",
    lengthMm: 215,
    widthMm: 102.5,
    heightMm: 65,
    jointMm: 10,
    isBlock: false,
    mortarFactorM3PerUnit: 0.00052,
    unitPrice: 0,
  },
  {
    id: "eu-poroton-block",
    market: "eu",
    label: "DIN Masonry Block / Mauerstein (247 × 240 × 249 mm)",
    lengthMm: 247,
    widthMm: 240,
    heightMm: 249,
    jointMm: 10,
    isBlock: true,
    mortarFactorM3PerUnit: 0.0012,
    unitPrice: 0,
  },
];

export interface MasonryInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  unitId: MasonryUnitId;
  bondPattern: MasonryBondPattern;
  wallLengthMm: number;
  wallHeightMm: number;
  doubleWythe?: boolean;
  openingCount: number;
  openingWidthMm: number;
  openingHeightMm: number;
  includeFooting: boolean;
  includeWallTies: boolean;
  scenario: ScenarioId;
}

export interface MasonryResult {
  input: MasonryInput;
  unit: MasonryUnitPreset;
  grossAreaM2: number;
  openingsAreaM2: number;
  netAreaM2: number;
  wythes: number;
  courses: number;
  unitsPerM2: number;
  unitsExact: number;
  unitsPurchase: number;
  mortarBags: number;
  sandVolumeM3: number;
  footingConcreteBags: number;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function createDefaultMasonryInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): MasonryInput {
  const unit = MASONRY_UNIT_PRESETS.find((u) => u.market === marketStandard) ?? MASONRY_UNIT_PRESETS[0]!;
  return {
    marketStandard,
    unitSystem,
    unitId: unit.id,
    bondPattern: "running",
    wallLengthMm: marketStandard === "us" ? 24 * MM_PER_FOOT : 6000,
    wallHeightMm: marketStandard === "us" ? 8 * MM_PER_FOOT : 2400,
    doubleWythe: false,
    openingCount: 1,
    openingWidthMm: marketStandard === "us" ? 48 * MM_PER_INCH : 1200,
    openingHeightMm: marketStandard === "us" ? 48 * MM_PER_INCH : 1200,
    includeFooting: true,
    includeWallTies: true,
    scenario: "recommended",
  };
}

export function computeMasonry(raw: MasonryInput): MasonryResult {
  const isUs = raw.marketStandard === "us";
  const unit = MASONRY_UNIT_PRESETS.find((u) => u.id === raw.unitId) ?? MASONRY_UNIT_PRESETS[0]!;
  const wallLengthMm = clamp(raw.wallLengthMm, 600, 60_000);
  const wallHeightMm = clamp(raw.wallHeightMm, 400, 12_000);
  const openingCount = Math.round(clamp(raw.openingCount, 0, 20));
  const openingWidthMm = clamp(raw.openingWidthMm, 300, 5_000);
  const openingHeightMm = clamp(raw.openingHeightMm, 300, 4_000);
  const doubleWythe = raw.doubleWythe ?? false;
  const wythes = doubleWythe ? 2 : 1;

  const grossAreaM2 = (wallLengthMm * wallHeightMm) / 1_000_000;
  const rawOpenM2 = (openingCount * openingWidthMm * openingHeightMm) / 1_000_000;
  const openingsAreaM2 = Math.min(rawOpenM2, grossAreaM2);
  const netAreaM2 = Math.max(0, grossAreaM2 - openingsAreaM2);

  const pitchXMm = unit.lengthMm + unit.jointMm;
  const pitchYMm = unit.heightMm + unit.jointMm;
  const courses = Math.max(1, purchaseCeil(wallHeightMm / pitchYMm));
  const unitFaceM2 = (pitchXMm * pitchYMm) / 1_000_000;

  // Flemish / English bond adds ~6-8% cutting & header loss compared with standard running bond
  const bondMult = raw.bondPattern === "english" ? 1.08 : raw.bondPattern === "flemish" ? 1.05 : 1.0;
  const wasteMult = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const unitsExact = purchaseCeil((netAreaM2 / unitFaceM2) * wythes);
  const unitsPurchase = Math.max(0, purchaseCeil((netAreaM2 / unitFaceM2) * wythes * bondMult * wasteMult));

  // Mortar volume & premixed bags (1 x 80 lb / 25 kg bag yields ~0.015 m³)
  const mortarVolM3 = unitsExact * unit.mortarFactorM3PerUnit * 1.15;
  const mortarBagYieldM3 = isUs ? 0.0155 : 0.014;
  const mortarBags = Math.max(0, purchaseCeil(mortarVolM3 / mortarBagYieldM3));
  const sandVolumeM3 = Number((mortarVolM3 * 0.72).toFixed(2));

  // Concrete strip footing under wall (width = wall thickness + 200 mm, depth = 250 mm)
  const footingW = unit.widthMm * wythes + 200;
  const footingDepth = 250;
  const footingM3 = raw.includeFooting && netAreaM2 > 0 ? (wallLengthMm * footingW * footingDepth) / 1_000_000_000 : 0;
  const bagYieldConc = isUs ? 0.60 * 0.3048 ** 3 : 0.0125; // 80 lb vs 25 kg
  const footingConcreteBags = footingM3 > 0 ? Math.max(2, purchaseCeil((footingM3 * 1.05) / bagYieldConc)) : 0;

  const materials: MaterialLineItem[] = [
    {
      id: "masonry-units",
      category: "sheets",
      name: unit.label,
      subtitle: `${SCENARIOS[raw.scenario].label} · ${raw.bondPattern} bond (${wythes} wythe)`,
      exactQtyLabel: `${unitsExact.toLocaleString("en-US")} units`,
      purchaseCount: unitsPurchase,
      purchaseUnitLabel: unit.isBlock ? "blocks" : "bricks",
      packSizeLabel: `${unit.lengthMm}×${unit.heightMm} mm face`,
      defaultUnitPrice: 0,
      affiliateQuery: unit.isBlock ? "8 inch concrete masonry block cmu" : "modular clay facing brick",
    },
    {
      id: "masonry-mortar",
      category: "finishing",
      name: isUs ? "Type N / Type S Premix Mortar Mix (80 lb Bag)" : "Pre-Blended Building Mortar Bag (25 kg)",
      subtitle: `${unit.jointMm} mm bed & head joints (+15% trowel drop)`,
      exactQtyLabel: formatVolume(mortarVolM3, raw.unitSystem),
      purchaseCount: mortarBags,
      purchaseUnitLabel: mortarBags === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? "80 lb premix bag" : "25 kg bag",
      defaultUnitPrice: 0,
      affiliateQuery: "type s mortar mix 80 lb",
    },
  ];

  if (raw.includeWallTies) {
    const tiesCount = purchaseCeil(netAreaM2 * (unit.isBlock ? 2.5 : 5));
    const tieBoxes = Math.max(1, purchaseCeil(tiesCount / 50));
    materials.push({
      id: "masonry-ties",
      category: "fasteners",
      name: unit.isBlock
        ? "Horizontal Truss Joint Reinforcement / Rebar Ties"
        : "Galvanized Corrugated Brick Wall Ties (50-pack)",
      subtitle: `Anchored into framing or collar joints`,
      exactQtyLabel: `${tiesCount} ties`,
      purchaseCount: tieBoxes,
      purchaseUnitLabel: tieBoxes === 1 ? "box" : "boxes",
      packSizeLabel: "50-pack ties",
      defaultUnitPrice: 0,
      affiliateQuery: "brick veneer wall ties galvanized",
    });
  }

  if (openingCount > 0) {
    const lintelLenMm = openingWidthMm + 300;
    materials.push({
      id: "masonry-lintels",
      category: "framing",
      name: `Steel Angle / Galvanized Masonry Lintels (${openingCount} opening${openingCount > 1 ? "s" : ""})`,
      subtitle: `150 mm min end bearing each side`,
      exactQtyLabel: formatMm(lintelLenMm, raw.unitSystem),
      purchaseCount: openingCount,
      purchaseUnitLabel: openingCount === 1 ? "lintel" : "lintels",
      packSizeLabel: "100×100×6 mm steel angle",
      defaultUnitPrice: 0,
      affiliateQuery: "steel masonry lintel angle iron",
    });
  }

  if (raw.includeFooting && footingConcreteBags > 0) {
    materials.push({
      id: "masonry-footing",
      category: "framing",
      name: isUs ? "Strip Footing Ready-Mix Concrete (80 lb Bag)" : "Strip Footing Concrete Mix (25 kg Bag)",
      subtitle: `${Math.round(footingW)} × ${footingDepth} mm example footing. Verify depth and reinforcement locally`,
      exactQtyLabel: formatVolume(footingM3, raw.unitSystem),
      purchaseCount: footingConcreteBags,
      purchaseUnitLabel: footingConcreteBags === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? "80 lb bag" : "25 kg bag",
      defaultUnitPrice: 0,
      affiliateQuery: "80 lb high strength concrete mix",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Net wall face area",
      formula: `${formatArea(grossAreaM2, raw.unitSystem)} − ${formatArea(openingsAreaM2, raw.unitSystem)} openings`,
      result: formatArea(netAreaM2, raw.unitSystem),
    },
    {
      step: "2. Course height & modular count",
      formula: `${courses} courses. (${netAreaM2.toFixed(2)} m² ÷ ${unitFaceM2.toFixed(4)} m²/unit) × ${wythes} wythe × ${bondMult} bond × ${wasteMult.toFixed(2)} allowance`,
      result: `${unitsExact} exact → ${unitsPurchase} ordered`,
    },
    {
      step: "3. Mortar & footing estimate",
      formula: `${unitsExact} units × ${(unit.mortarFactorM3PerUnit * 1000).toFixed(2)} L mortar × 1.15 + ${raw.includeFooting ? `${footingConcreteBags} footing bags` : "no footing"}`,
      result: `${mortarBags} mortar bags`,
    },
  ];

  return {
    input: {
      ...raw,
      wallLengthMm,
      wallHeightMm,
      doubleWythe,
      openingCount,
      openingWidthMm,
      openingHeightMm,
    },
    unit,
    grossAreaM2: Number(grossAreaM2.toFixed(2)),
    openingsAreaM2: Number(openingsAreaM2.toFixed(2)),
    netAreaM2: Number(netAreaM2.toFixed(2)),
    wythes,
    courses,
    unitsPerM2: wythes / unitFaceM2,
    unitsExact,
    unitsPurchase,
    mortarBags,
    sandVolumeM3,
    footingConcreteBags,
    materials: netAreaM2 > 0 ? materials : [],
    mathProof,
  };
}
