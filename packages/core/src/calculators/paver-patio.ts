import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIO_LIST, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import {
  formatArea,
  formatLinear,
  formatMm,
  formatVolume,
  formatWeight,
  MM_PER_FOOT,
  MM_PER_INCH,
} from "../units/dimension";

export type PaverPattern =
  | "running_bond"
  | "herringbone_45"
  | "herringbone_90"
  | "basketweave"
  | "stack";

export interface PaverPreset {
  id: string;
  label: string;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  paversPerPack: number;
  packLabel: string;
  defaultPackPrice: number;
}

export interface PaverPatioRoomPreset {
  id: string;
  label: string;
  patioLengthMm: number;
  patioWidthMm: number;
  pattern: PaverPattern;
  adjacentToHouse: boolean;
}

export type PaverLoadClass = "pedestrian" | "driveway";

export interface PaverPatioInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  patioLengthMm: number;
  patioWidthMm: number;
  paverPresetId: string;
  paverLengthMm: number;
  paverWidthMm: number;
  jointGapMm: number;
  pattern: PaverPattern;
  baseDepthMm: number;
  sandDepthMm: number;
  adjacentToHouse: boolean;
  includeGeotextile: boolean;
  includeSupplies: boolean;
  scenario: ScenarioId;
  loadClass?: PaverLoadClass;
  includeBorderCourse?: boolean;
  includeSealer?: boolean;
}

export interface PaverScenarioSummary {
  id: ScenarioId;
  label: string;
  totalWastePercent: number;
  requiredAreaM2: number;
  purchasePavers: number;
  purchasePacks: number;
}

export interface PaverPatioResult {
  input: PaverPatioInput;
  paverPreset: PaverPreset;
  areaM2: number;
  patternWastePercent: number;
  exposedPerimeterMm: number;
  grid: { columns: number; rows: number; positions: number } | null;
  drainageDropMm: number;
  borderPaverCount: number;
  gravelBaseVolumeM3: number;
  gravelBaseWeightKg: number;
  beddingSandVolumeM3: number;
  beddingSandWeightKg: number;
  polymericSandBags: number;
  edgeRestraintPieces: number;
  edgeSpikesCount: number;
  scenarios: PaverScenarioSummary[];
  activeScenario: PaverScenarioSummary;
  materials: MaterialLineItem[];
  warnings: string[];
  mathProof: MathProofStep[];
}

const PATTERN_WASTE_PERCENT: Record<PaverPattern, number> = {
  stack: 5,
  running_bond: 8,
  basketweave: 8,
  herringbone_90: 10,
  herringbone_45: 14,
};

const SCENARIO_EXTRA_WASTE: Record<ScenarioId, number> = {
  tight: 0,
  recommended: 5,
  safe: 10,
};

export const PAVER_PRESETS: Record<MarketStandard, PaverPreset[]> = {
  us: [
    {
      id: "us-holland-4x8",
      label: '4×8" Holland Clay/Concrete Brick (98×198 mm)',
      lengthMm: 198,
      widthMm: 98,
      thicknessMm: 60,
      paversPerPack: 100,
      packLabel: "100-paver bundle",
      defaultPackPrice: 0,
    },
    {
      id: "us-tumbled-6x9",
      label: '6×9" Classic Cobble Paver (152×229 mm)',
      lengthMm: 229,
      widthMm: 152,
      thicknessMm: 60,
      paversPerPack: 48,
      packLabel: "48-paver layer",
      defaultPackPrice: 0,
    },
    {
      id: "us-slab-12x12", label: '12×12" Square Patio Slab',
      lengthMm: 12 * MM_PER_INCH, widthMm: 12 * MM_PER_INCH, thicknessMm: 50,
      paversPerPack: 1, packLabel: "Single slab", defaultPackPrice: 0,
    },
    {
      id: "us-slab-24x24", label: '24×24" Square Patio Slab',
      lengthMm: 24 * MM_PER_INCH, widthMm: 24 * MM_PER_INCH, thicknessMm: 50,
      paversPerPack: 1, packLabel: "Single slab", defaultPackPrice: 0,
    },
    {
      id: "us-slab-16x16",
      label: '16×16" Architectural Patio Slab',
      lengthMm: 16 * MM_PER_INCH,
      widthMm: 16 * MM_PER_INCH,
      thicknessMm: 50,
      paversPerPack: 20,
      packLabel: "20-slab pack",
      defaultPackPrice: 0,
    },
  ],
  uk: [
    {
      id: "uk-block-200x100",
      label: "200×100 mm Block Paving (50 mm)",
      lengthMm: 200,
      widthMm: 100,
      thicknessMm: 50,
      paversPerPack: 50,
      packLabel: "50-block pack (1 m²)",
      defaultPackPrice: 0,
    },
    {
      id: "uk-slab-600x600",
      label: "600×600 mm Sandstone / Porcelain Flag",
      lengthMm: 600,
      widthMm: 600,
      thicknessMm: 20,
      paversPerPack: 10,
      packLabel: "10-flag pack (3.6 m²)",
      defaultPackPrice: 0,
    },
  ],
  eu: [
    {
      id: "eu-behaton-200x100",
      label: "200×100 mm Concrete Paver Brick (60 mm)",
      lengthMm: 200,
      widthMm: 100,
      thicknessMm: 60,
      paversPerPack: 50,
      packLabel: "50-pc m² layer",
      defaultPackPrice: 0,
    },
    {
      id: "eu-large-400x400",
      label: "400×400 mm Terrace Slab (40 mm)",
      lengthMm: 400,
      widthMm: 400,
      thicknessMm: 40,
      paversPerPack: 12,
      packLabel: "12-slab pack",
      defaultPackPrice: 0,
    },
  ],
};

export const PAVER_PATIO_PRESETS: Record<MarketStandard, PaverPatioRoomPreset[]> = {
  us: [
    {
      id: "us-patio-12x16",
      label: "12'×16' Backyard Patio",
      patioLengthMm: 16 * MM_PER_FOOT,
      patioWidthMm: 12 * MM_PER_FOOT,
      pattern: "running_bond",
      adjacentToHouse: true,
    },
    {
      id: "us-walk-4x24",
      label: "4'×24' Garden Walkway (Herringbone)",
      patioLengthMm: 24 * MM_PER_FOOT,
      patioWidthMm: 4 * MM_PER_FOOT,
      pattern: "herringbone_45",
      adjacentToHouse: false,
    },
  ],
  uk: [
    {
      id: "uk-patio-4x3",
      label: "4.0×3.0 m Garden Patio",
      patioLengthMm: 4000,
      patioWidthMm: 3000,
      pattern: "running_bond",
      adjacentToHouse: true,
    },
    {
      id: "uk-drive-6x3",
      label: "6.0×3.0 m Driveway (Herringbone)",
      patioLengthMm: 6000,
      patioWidthMm: 3000,
      pattern: "herringbone_45",
      adjacentToHouse: false,
    },
  ],
  eu: [
    {
      id: "eu-terrace-5x35",
      label: "5.0×3.5 m Terrace Patio",
      patioLengthMm: 5000,
      patioWidthMm: 3500,
      pattern: "running_bond",
      adjacentToHouse: true,
    },
    {
      id: "eu-path-8x15",
      label: "8.0×1.5 m Garden Path",
      patioLengthMm: 8000,
      patioWidthMm: 1500,
      pattern: "herringbone_90",
      adjacentToHouse: false,
    },
  ],
};

function round(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function createDefaultPaverPatioInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): PaverPatioInput {
  const patio = PAVER_PATIO_PRESETS[marketStandard][0]!;
  const paver = PAVER_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    patioLengthMm: patio.patioLengthMm,
    patioWidthMm: patio.patioWidthMm,
    paverPresetId: paver.id,
    paverLengthMm: paver.lengthMm,
    paverWidthMm: paver.widthMm,
    jointGapMm: marketStandard === "us" ? 3 : 4,
    pattern: patio.pattern,
    baseDepthMm: marketStandard === "us" ? Math.round(4 * MM_PER_INCH) : 100,
    sandDepthMm: marketStandard === "us" ? Math.round(1 * MM_PER_INCH) : 30,
    adjacentToHouse: patio.adjacentToHouse,
    includeGeotextile: true,
    includeSupplies: true,
    scenario: "recommended",
    loadClass: "pedestrian",
    includeBorderCourse: true,
    includeSealer: false,
  };
}

export function computePaverPatio(raw: PaverPatioInput): PaverPatioResult {
  const isUs = raw.marketStandard === "us";
  const marketPavers = PAVER_PRESETS[raw.marketStandard];
  const paverPreset =
    marketPavers.find((p) => p.id === raw.paverPresetId) ?? marketPavers[0]!;

  const patioLengthMm = clamp(raw.patioLengthMm, 800, 50_000);
  const patioWidthMm = clamp(raw.patioWidthMm, 800, 50_000);
  const paverLengthMm = clamp(raw.paverLengthMm || paverPreset.lengthMm, 80, 1200);
  const paverWidthMm = clamp(raw.paverWidthMm || paverPreset.widthMm, 60, 1200);
  const jointGapMm = clamp(raw.jointGapMm, 0, 20);
  const baseDepthMm = clamp(raw.baseDepthMm, 50, 350);
  const sandDepthMm = clamp(raw.sandDepthMm, 15, 60);
  const loadClass: PaverLoadClass = raw.loadClass ?? "pedestrian";
  const includeBorderCourse = raw.includeBorderCourse ?? true;
  const includeSealer = raw.includeSealer ?? false;
  const drainageDropMm = Math.round(patioWidthMm * 0.02); // 2% positive drainage grade away from structure

  const areaM2 = (patioLengthMm * patioWidthMm) / 1_000_000;
  const patternWastePercent = PATTERN_WASTE_PERCENT[raw.pattern];

  const singleUnitAreaM2 =
    ((paverLengthMm + jointGapMm) * (paverWidthMm + jointGapMm)) / 1_000_000;

  const columns = purchaseCeil((patioLengthMm + jointGapMm) / (paverLengthMm + jointGapMm));
  const rows = purchaseCeil((patioWidthMm + jointGapMm) / (paverWidthMm + jointGapMm));
  const grid = raw.pattern === "stack" ? { columns, rows, positions: columns * rows } : null;

  const scenarios: PaverScenarioSummary[] = SCENARIO_LIST.map((meta) => {
    const totalWastePercent = patternWastePercent + SCENARIO_EXTRA_WASTE[meta.id];
    const requiredAreaM2 = areaM2 * (1 + totalWastePercent / 100);
    const purchasePavers = Math.max(1, purchaseCeil(requiredAreaM2 / singleUnitAreaM2));
    const purchasePacks = Math.max(1, purchaseCeil(purchasePavers / paverPreset.paversPerPack));
    return {
      id: meta.id,
      label: `${meta.id.charAt(0).toUpperCase()}${meta.id.slice(1)} (+${totalWastePercent}%)`,
      totalWastePercent,
      requiredAreaM2,
      purchasePavers,
      purchasePacks,
    };
  });

  const activeScenario =
    scenarios.find((s) => s.id === raw.scenario) ?? scenarios[1]!;

  // Sub-base & sand calculations with real compaction allowances (+25% gravel, +15% sand)
  const gravelBaseVolumeM3 = areaM2 * (baseDepthMm / 1000) * 1.25;
  const gravelBaseWeightKg = Math.round(gravelBaseVolumeM3 * 1650);
  const beddingSandVolumeM3 = areaM2 * (sandDepthMm / 1000) * 1.15;
  const beddingSandWeightKg = Math.round(beddingSandVolumeM3 * 1600);

  const polyCoveragePerBagM2 = isUs ? 7.0 : 6.5;
  const polymericSandBags = Math.max(1, purchaseCeil(areaM2 / polyCoveragePerBagM2));

  const exposedPerimeterMm = raw.adjacentToHouse
    ? patioLengthMm + 2 * patioWidthMm
    : 2 * (patioLengthMm + patioWidthMm);
  const stripLengthMm = isUs ? 8 * MM_PER_FOOT : 2000;
  const edgeRestraintPieces = Math.max(1, purchaseCeil(exposedPerimeterMm / stripLengthMm));
  const spikeIntervalMm = isUs ? 12 * MM_PER_INCH : 300;
  const edgeSpikesCount = Math.max(4, purchaseCeil(exposedPerimeterMm / spikeIntervalMm) + 2);
  const borderPaverCount = includeBorderCourse
    ? Math.max(4, purchaseCeil((exposedPerimeterMm * 1.05) / (paverWidthMm + jointGapMm)))
    : 0;

  const materials: MaterialLineItem[] = [
    {
      id: "paver-units",
      category: "sheets",
      name: paverPreset.label,
      subtitle: `${activeScenario.purchasePavers} pavers total (${raw.pattern.replace("_", " ")}, +${activeScenario.totalWastePercent}%)`,
      exactQtyLabel: formatArea(activeScenario.requiredAreaM2, raw.unitSystem),
      purchaseCount: activeScenario.purchasePacks,
      purchaseUnitLabel: activeScenario.purchasePacks === 1 ? "pack" : "packs",
      packSizeLabel: paverPreset.packLabel,
      defaultUnitPrice: 0,
      affiliateQuery: "concrete patio pavers",
    },
    {
      id: "paver-gravel",
      category: "framing",
      name: isUs ? "Crushed Limestone / 3/4\" Road Base" : "MOT Type 1 Crushed Aggregate Sub-base",
      subtitle: `${formatMm(baseDepthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} compacted (+25% compaction) · ${formatWeight(gravelBaseWeightKg, raw.marketStandard)}`,
      exactQtyLabel: formatVolume(gravelBaseVolumeM3, raw.unitSystem),
      purchaseCount: Math.max(1, purchaseCeil(gravelBaseVolumeM3 / (isUs ? 0.9144 ** 3 : 0.75))),
      purchaseUnitLabel: isUs ? "bulk yd³ / tote" : "bulk bag",
      packSizeLabel: isUs ? "1 yd³ tote / bulk" : "0.75 m³ jumbo bag",
      defaultUnitPrice: 0,
      affiliateQuery: "crushed gravel paver base aggregate",
    },
    {
      id: "paver-bedding-sand",
      category: "framing",
      name: isUs ? "Coarse Concrete / Mason Bedding Sand" : "Sharp Bedding Sand",
      subtitle: `${formatMm(sandDepthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} screed layer · ${formatWeight(beddingSandWeightKg, raw.marketStandard)}`,
      exactQtyLabel: formatVolume(beddingSandVolumeM3, raw.unitSystem),
      purchaseCount: Math.max(1, purchaseCeil(beddingSandVolumeM3 / (isUs ? 0.5 * 0.9144 ** 3 : 0.5))),
      purchaseUnitLabel: isUs ? "half-yard tote" : "jumbo bag",
      packSizeLabel: isUs ? "0.5 yd³ tote" : "0.5 m³ tote",
      defaultUnitPrice: 0,
      affiliateQuery: "coarse mason bedding sand pavers",
    },
    {
      id: "paver-polysand",
      category: "finishing",
      name: isUs ? "Polymeric Joint Sand (50 lb Bag)" : "Polymeric Paving Joint Sand (20 kg Bag)",
      subtitle: `For ${raw.jointGapMm} mm joints across ${formatArea(areaM2, raw.unitSystem)}`,
      exactQtyLabel: `${polymericSandBags} bag${polymericSandBags > 1 ? "s" : ""}`,
      purchaseCount: polymericSandBags,
      purchaseUnitLabel: polymericSandBags === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? "50 lb bag" : "20 kg bag",
      defaultUnitPrice: 0,
      affiliateQuery: "polymeric joint sand",
    },
  ];

  if (raw.includeGeotextile) {
    const geoRollM2 = isUs ? 46.45 : 50;
    const geoRolls = Math.max(1, purchaseCeil((areaM2 * 1.1) / geoRollM2));
    materials.push({
      id: "paver-geotextile",
      category: "finishing",
      name: "Non-Woven Geotextile Underlayment Fabric",
      subtitle: "Separates soil from crushed gravel sub-base",
      exactQtyLabel: formatArea(areaM2 * 1.1, raw.unitSystem),
      purchaseCount: geoRolls,
      purchaseUnitLabel: geoRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "500 sq ft roll" : "50 m² roll",
      defaultUnitPrice: 0,
      affiliateQuery: "non woven geotextile fabric paver base",
    });
  }

  if (raw.includeSupplies) {
    materials.push({
      id: "paver-edging",
      category: "fasteners",
      name: isUs ? "8' Rigid Paver Edge Restraint Strips" : "2.0 m Paver Edge Restraint Profile",
      subtitle: `${formatLinear(exposedPerimeterMm / 1000, raw.unitSystem)} exposed perimeter`,
      exactQtyLabel: `${edgeRestraintPieces} pcs`,
      purchaseCount: edgeRestraintPieces,
      purchaseUnitLabel: edgeRestraintPieces === 1 ? "strip" : "strips",
      packSizeLabel: isUs ? "8' strip" : "2.0 m strip",
      defaultUnitPrice: 0,
      affiliateQuery: "paver edge restraint edging",
    });

    const spikeBoxes = Math.max(1, purchaseCeil(edgeSpikesCount / 25));
    materials.push({
      id: "paver-spikes",
      category: "fasteners",
      name: isUs ? '10" Steel Landscape Edging Spikes' : "250 mm Steel Edging Anchors",
      subtitle: `1 every ${isUs ? '12"' : "300 mm"} along exposed perimeter`,
      exactQtyLabel: `${edgeSpikesCount} spikes`,
      purchaseCount: spikeBoxes,
      purchaseUnitLabel: spikeBoxes === 1 ? "box" : "boxes",
      packSizeLabel: "25-pack",
      defaultUnitPrice: 0,
      affiliateQuery: "10 inch steel landscape spikes",
    });
  }

  if (includeBorderCourse) {
    const borderPacks = Math.max(1, purchaseCeil(borderPaverCount / paverPreset.paversPerPack));
    materials.push({
      id: "paver-border",
      category: "finishing",
      name: "Contrasting Soldier-Course Border Pavers",
      subtitle: `${borderPaverCount} soldier units framing ${formatLinear(exposedPerimeterMm / 1000, raw.unitSystem)} edge (+5%)`,
      exactQtyLabel: `${borderPaverCount} pcs`,
      purchaseCount: borderPacks,
      purchaseUnitLabel: borderPacks === 1 ? "pack" : "packs",
      packSizeLabel: paverPreset.packLabel,
      defaultUnitPrice: 0,
      affiliateQuery: "paver border brick contrasting",
    });
  }

  if (includeSealer) {
    const sealerCoverageM2 = isUs ? 11.6 : 12.0; // ~125 sq ft per 1-gal / 5L jug (2 coats)
    const sealerJugs = Math.max(1, purchaseCeil(areaM2 / sealerCoverageM2));
    materials.push({
      id: "paver-sealer",
      category: "finishing",
      name: isUs ? "Penetrating Paver Sealer (1-Gal Jug)" : "Breathable Stone & Paver Sealer (5 L)",
      subtitle: "Joint-stabilizing matte finish (2 light coats)",
      exactQtyLabel: formatArea(areaM2, raw.unitSystem),
      purchaseCount: sealerJugs,
      purchaseUnitLabel: sealerJugs === 1 ? "jug" : "jugs",
      packSizeLabel: isUs ? "1 gal (~125 sq ft)" : "5 L (~12 m²)",
      defaultUnitPrice: 0,
      affiliateQuery: "penetrating paver sealer joint stabilizing",
    });
  }

  const warnings: string[] = [];
  if (raw.pattern === "herringbone_45") {
    warnings.push(
      "45° Herringbone requires perimeter diagonal cuts (+14% pattern waste) and offers top interlock resistance for driveways.",
    );
  }
  if (loadClass === "pedestrian" && baseDepthMm < 100) {
    warnings.push(
      "Pedestrian patios require at least 100 mm (4\") compacted crushed base; use 150–200 mm (6–8\") for driveways.",
    );
  }
  if (loadClass === "driveway" && (baseDepthMm < 150 || paverPreset.thicknessMm < 60)) {
    warnings.push(
      `Driveway loads require ≥ 150 mm (6") compacted road base and ≥ 60 mm thick interlocking pavers (current: ${baseDepthMm} mm base, ${paverPreset.thicknessMm} mm paver).`,
    );
  }

  const mathProof: MathProofStep[] = [
    {
      step: "Patio Footprint",
      formula: `${round(patioLengthMm / 1000, 2)} m × ${round(patioWidthMm / 1000, 2)} m`,
      result: formatArea(areaM2, raw.unitSystem),
    },
    {
      step: "Paver Count",
      formula: `ceil(${activeScenario.requiredAreaM2} m² / ${round(singleUnitAreaM2, 4)} m² per paver)`,
      result: `${activeScenario.purchasePavers} pavers -> ${activeScenario.purchasePacks} packs`,
    },
    {
      step: "Compacted Gravel Base",
      formula: `${areaM2} m² × ${round(baseDepthMm / 1000, 3)} m × 1.25 compaction`,
      result: `${formatVolume(gravelBaseVolumeM3, raw.unitSystem)} (${formatWeight(gravelBaseWeightKg, raw.marketStandard)})`,
    },
    {
      step: "Exposed Edge Restraint",
      formula: raw.adjacentToHouse
        ? `L + 2W = ${formatLinear(exposedPerimeterMm / 1000, raw.unitSystem)}`
        : `2(L + W) = ${formatLinear(exposedPerimeterMm / 1000, raw.unitSystem)}`,
      result: `${edgeRestraintPieces} strips + ${edgeSpikesCount} spikes`,
    },
    {
      step: "Drainage Pitch (2% / 1:50 Slope)",
      formula: `0.02 × ${formatMm(patioWidthMm, raw.unitSystem)} across run`,
      result: `${formatMm(drainageDropMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} fall away from wall`,
    },
  ];

  return {
    input: {
      ...raw,
      paverPresetId: paverPreset.id,
      patioLengthMm,
      patioWidthMm,
      paverLengthMm,
      paverWidthMm,
      jointGapMm,
      baseDepthMm,
      sandDepthMm,
      loadClass,
      includeBorderCourse,
      includeSealer,
    },
    paverPreset,
    areaM2,
    patternWastePercent,
    exposedPerimeterMm,
    grid,
    drainageDropMm,
    borderPaverCount,
    gravelBaseVolumeM3,
    gravelBaseWeightKg,
    beddingSandVolumeM3,
    beddingSandWeightKg,
    polymericSandBags,
    edgeRestraintPieces,
    edgeSpikesCount,
    scenarios,
    activeScenario,
    materials,
    warnings,
    mathProof,
  };
}
