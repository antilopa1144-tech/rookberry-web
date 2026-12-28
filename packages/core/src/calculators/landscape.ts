import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import {
  CUBIC_FT_PER_M3,
  CUBIC_YD_PER_M3,
  formatArea,
  formatVolume,
  formatWeight,
  MM_PER_FOOT,
  MM_PER_INCH,
} from "../units/dimension";

export type LandscapeMaterialId =
  | "mulch"
  | "gravel"
  | "topsoil"
  | "river-rock"
  | "sand"
  | "compost";

export type LandscapeSupplyMode = "bulk" | "bags";

export interface LandscapeBedInput {
  id: string;
  label: string;
  shape: "rectangle" | "circle";
  lengthMm: number;
  widthMm: number;
  diameterMm: number;
  depthMm: number;
}

export interface LandscapeMaterialSpec {
  id: LandscapeMaterialId;
  label: string;
  densityKgPerM3: number;
  usBagVolumeM3: number;
  usBagLabel: string;
  usBagPrice: number;
  usBulkPricePerYd3: number;
  euBagVolumeM3: number;
  euBagLabel: string;
  euBagPrice: number;
  euBulkPricePerM3: number;
}

export const LANDSCAPE_MATERIALS: Record<LandscapeMaterialId, LandscapeMaterialSpec> = {
  mulch: {
    id: "mulch",
    label: "Hardwood / Bark Mulch",
    densityKgPerM3: 360,
    usBagVolumeM3: 2 / CUBIC_FT_PER_M3, // 2 cu ft
    usBagLabel: "2 cu ft Bag",
    usBagPrice: 0,
    usBulkPricePerYd3: 0,
    euBagVolumeM3: 0.05, // 50 L
    euBagLabel: "50 L Bark Bag",
    euBagPrice: 0,
    euBulkPricePerM3: 0,
  },
  gravel: {
    id: "gravel",
    label: "Crushed Gravel / Road Base",
    densityKgPerM3: 1600,
    usBagVolumeM3: 0.5 / CUBIC_FT_PER_M3, // 0.5 cu ft
    usBagLabel: "0.5 cu ft (50 lb) Bag",
    usBagPrice: 0,
    usBulkPricePerYd3: 0,
    euBagVolumeM3: 0.0156, // 25 kg
    euBagLabel: "25 kg Gravel Bag",
    euBagPrice: 0,
    euBulkPricePerM3: 0,
  },
  topsoil: {
    id: "topsoil",
    label: "Screened Topsoil / Lawn Soil",
    densityKgPerM3: 1250,
    usBagVolumeM3: 0.75 / CUBIC_FT_PER_M3, // 0.75 cu ft
    usBagLabel: "0.75 cu ft Topsoil Bag",
    usBagPrice: 0,
    usBulkPricePerYd3: 0,
    euBagVolumeM3: 0.04, // 40 L
    euBagLabel: "40 L Topsoil Bag",
    euBagPrice: 0,
    euBulkPricePerM3: 0,
  },
  "river-rock": {
    id: "river-rock",
    label: "Decorative River Rock",
    densityKgPerM3: 1550,
    usBagVolumeM3: 0.5 / CUBIC_FT_PER_M3,
    usBagLabel: "0.5 cu ft Pebble Bag",
    usBagPrice: 0,
    usBulkPricePerYd3: 0,
    euBagVolumeM3: 0.016,
    euBagLabel: "25 kg Pebble Bag",
    euBagPrice: 0,
    euBulkPricePerM3: 0,
  },
  sand: {
    id: "sand",
    label: "Paver / Bedding Sand",
    densityKgPerM3: 1500,
    usBagVolumeM3: 0.5 / CUBIC_FT_PER_M3,
    usBagLabel: "0.5 cu ft (50 lb) Sand Bag",
    usBagPrice: 0,
    usBulkPricePerYd3: 0,
    euBagVolumeM3: 0.0166,
    euBagLabel: "25 kg Sharp Sand Bag",
    euBagPrice: 0,
    euBulkPricePerM3: 0,
  },
  compost: {
    id: "compost",
    label: "Garden Compost Blend",
    densityKgPerM3: 600,
    usBagVolumeM3: 1 / CUBIC_FT_PER_M3, // 1 cu ft
    usBagLabel: "1 cu ft Compost Bag",
    usBagPrice: 0,
    usBulkPricePerYd3: 0,
    euBagVolumeM3: 0.05,
    euBagLabel: "50 L Compost Bag",
    euBagPrice: 0,
    euBulkPricePerM3: 0,
  },
};

export interface LandscapeCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  materialId: LandscapeMaterialId;
  supplyMode: LandscapeSupplyMode;
  beds: LandscapeBedInput[];
  scenario: ScenarioId;
  includeFabric: boolean;
  compactionPercent?: number;
  includeEdging?: boolean;
}

export interface LandscapeScenarioSummary {
  id: ScenarioId;
  label: string;
  wastePercent: number;
  volumeM3: number;
  weightKg: number;
  bagsCount: number;
  orderDisplay: string;
}

export interface LandscapeCalculatorResult {
  input: LandscapeCalculatorInput;
  materialSpec: LandscapeMaterialSpec;
  totalAreaM2: number;
  layerVolumeM3: number;
  layerBags: number;
  exactVolumeM3: number;
  exactWeightKg: number;
  perimeterM: number;
  scenarios: Record<ScenarioId, LandscapeScenarioSummary>;
  activeScenario: LandscapeScenarioSummary;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

export interface LandscapePreset {
  id: string;
  label: string;
  materialId: LandscapeMaterialId;
  supplyMode: LandscapeSupplyMode;
  beds: LandscapeBedInput[];
}

export const LANDSCAPE_PRESETS: Record<MarketStandard, LandscapePreset[]> = {
  us: [
    {
      id: "us-mulch-beds",
      label: 'Front Garden Mulch (3" deep)',
      materialId: "mulch",
      supplyMode: "bags",
      beds: [
        {
          id: "bed-1",
          label: "Front Porch Bed",
          shape: "rectangle",
          lengthMm: 22 * MM_PER_FOOT,
          widthMm: 4 * MM_PER_FOOT,
          diameterMm: 6 * MM_PER_FOOT,
          depthMm: 3 * MM_PER_INCH,
        },
        {
          id: "bed-2",
          label: "Oak Tree Ring",
          shape: "circle",
          lengthMm: 6 * MM_PER_FOOT,
          widthMm: 6 * MM_PER_FOOT,
          diameterMm: 6 * MM_PER_FOOT,
          depthMm: 3 * MM_PER_INCH,
        },
      ],
    },
    {
      id: "us-gravel-pad",
      label: '12×20 Gravel Pad (4" deep)',
      materialId: "gravel",
      supplyMode: "bulk",
      beds: [
        {
          id: "bed-1",
          label: "Shed / RV Gravel Pad",
          shape: "rectangle",
          lengthMm: 20 * MM_PER_FOOT,
          widthMm: 12 * MM_PER_FOOT,
          diameterMm: 6 * MM_PER_FOOT,
          depthMm: 4 * MM_PER_INCH,
        },
      ],
    },
  ],
  uk: [
    {
      id: "uk-bark-border",
      label: "Garden Bark Borders (75 mm)",
      materialId: "mulch",
      supplyMode: "bags",
      beds: [
        {
          id: "bed-1",
          label: "Main Lawn Border",
          shape: "rectangle",
          lengthMm: 8000,
          widthMm: 1200,
          diameterMm: 1800,
          depthMm: 75,
        },
      ],
    },
    {
      id: "uk-gravel-drive",
      label: "5×3 m Gravel Drive (50 mm)",
      materialId: "gravel",
      supplyMode: "bulk",
      beds: [
        {
          id: "bed-1",
          label: "Driveway Area",
          shape: "rectangle",
          lengthMm: 5000,
          widthMm: 3000,
          diameterMm: 1800,
          depthMm: 50,
        },
      ],
    },
  ],
  eu: [
    {
      id: "eu-mulch-beds",
      label: "6×1.5 m Garden Mulch (80 mm)",
      materialId: "mulch",
      supplyMode: "bags",
      beds: [
        {
          id: "bed-1",
          label: "Shrub Border",
          shape: "rectangle",
          lengthMm: 6000,
          widthMm: 1500,
          diameterMm: 1800,
          depthMm: 80,
        },
      ],
    },
    {
      id: "eu-gravel-path",
      label: "10×1.2 m Gravel Path (60 mm)",
      materialId: "gravel",
      supplyMode: "bulk",
      beds: [
        {
          id: "bed-1",
          label: "Garden Path",
          shape: "rectangle",
          lengthMm: 10000,
          widthMm: 1200,
          diameterMm: 1800,
          depthMm: 60,
        },
      ],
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

export function createDefaultLandscapeInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): LandscapeCalculatorInput {
  const preset = LANDSCAPE_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    materialId: preset.materialId,
    supplyMode: preset.supplyMode,
    beds: preset.beds.map((b) => ({ ...b })),
    scenario: "recommended",
    includeFabric: true,
    compactionPercent: preset.materialId === "gravel" || preset.materialId === "topsoil" ? 15 : 10,
    includeEdging: false,
  };
}

export function computeLandscape(raw: LandscapeCalculatorInput): LandscapeCalculatorResult {
  const spec = LANDSCAPE_MATERIALS[raw.materialId] ?? LANDSCAPE_MATERIALS.mulch;
  const compactionPercent = clamp(
    raw.compactionPercent ?? (spec.id === "gravel" || spec.id === "topsoil" || spec.id === "sand" ? 15 : 10),
    0,
    30,
  );
  const includeEdging = raw.includeEdging ?? false;
  const beds = raw.beds.slice(0, 20).map((b) => ({
    ...b,
    lengthMm: clamp(b.lengthMm, 200, 100_000),
    widthMm: clamp(b.widthMm, 200, 100_000),
    diameterMm: clamp(b.diameterMm, 200, 30_000),
    depthMm: clamp(b.depthMm, 10, 1_000),
  }));

  let totalAreaM2 = 0;
  let layerVolumeM3 = 0;
  let perimeterM = 0;

  for (const bed of beds) {
    const areaM2 =
      bed.shape === "circle"
        ? (Math.PI * (bed.diameterMm / 2) ** 2) / 1_000_000
        : (bed.lengthMm * bed.widthMm) / 1_000_000;
    const perimMm =
      bed.shape === "circle"
        ? Math.PI * bed.diameterMm
        : 2 * (bed.lengthMm + bed.widthMm);
    totalAreaM2 += areaM2;
    layerVolumeM3 += areaM2 * (bed.depthMm / 1000);
    perimeterM += perimMm / 1000;
  }

  const exactVolumeM3 = layerVolumeM3 * (1 + compactionPercent / 100);
  const exactWeightKg = exactVolumeM3 * spec.densityKgPerM3;
  const isUs = raw.marketStandard === "us";
  const bagVolM3 = isUs ? spec.usBagVolumeM3 : spec.euBagVolumeM3;

  const scenarios = (["tight", "recommended", "safe"] as const).reduce(
    (acc, id) => {
      const wastePercent = SCENARIOS[id].wastePercent;
      const volM3 = exactVolumeM3 * (1 + wastePercent / 100);
      const weightKg = volM3 * spec.densityKgPerM3;
      const bagsCount = purchaseCeil(volM3 / bagVolM3);
      acc[id] = {
        id,
        label: SCENARIOS[id].label,
        wastePercent,
        volumeM3: volM3,
        weightKg: Math.round(weightKg),
        bagsCount,
        orderDisplay:
          raw.supplyMode === "bags"
            ? `${bagsCount} bags`
            : formatVolume(volM3, raw.unitSystem),
      };
      return acc;
    },
    {} as Record<ScenarioId, LandscapeScenarioSummary>,
  );

  const activeScenario = scenarios[raw.scenario];
  const materials: MaterialLineItem[] = [];

  if (raw.supplyMode === "bags") {
    materials.push({
      id: "landscape-bags",
      category: "sheets",
      name: `${spec.label} — ${isUs ? spec.usBagLabel : spec.euBagLabel}`,
      subtitle: `${formatVolume(activeScenario.volumeM3, raw.unitSystem)} · Total weight: ${formatWeight(activeScenario.weightKg, raw.marketStandard)}`,
      exactQtyLabel: formatVolume(exactVolumeM3, raw.unitSystem),
      purchaseCount: activeScenario.bagsCount,
      purchaseUnitLabel: activeScenario.bagsCount === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? spec.usBagLabel : spec.euBagLabel,
      defaultUnitPrice: 0,
      affiliateQuery: `${spec.label} bags`,
    });
  } else {
    const bulkUnits = isUs
      ? Math.max(0.5, purchaseCeil(activeScenario.volumeM3 * CUBIC_YD_PER_M3 * 2) / 2)
      : Math.max(0.5, purchaseCeil(activeScenario.volumeM3 * 2) / 2);
    materials.push({
      id: "landscape-bulk",
      category: "sheets",
      name: `Bulk ${spec.label}`,
      subtitle: `Estimated weight: ${formatWeight(activeScenario.weightKg, raw.marketStandard)} (${activeScenario.bagsCount} bag equiv.)`,
      exactQtyLabel: formatVolume(exactVolumeM3, raw.unitSystem),
      purchaseCount: bulkUnits,
      purchaseUnitLabel: isUs ? "yd³" : "m³",
      packSizeLabel: isUs ? "0.5 yd³ increment" : "0.5 m³ increment",
      defaultUnitPrice: 0,
      affiliateQuery: `bulk ${spec.label} delivery`,
    });
  }

  if (raw.includeFabric) {
    const rollM2 = isUs ? 13.94 : 15; // 3'x50' = 150 sq ft (~13.94 m²) or 1x15m EU roll
    const rolls = Math.max(1, purchaseCeil((totalAreaM2 * 1.1) / rollM2));
    materials.push({
      id: "landscape-fabric",
      category: "finishing",
      name: isUs ? "Heavy-Duty Landscape Weed Fabric (3' × 50')" : "Geotextile Weed Membrane (1 × 15 m)",
      subtitle: "Covers all zones with 10% seam overlap + securing U-staples",
      exactQtyLabel: formatArea(totalAreaM2, raw.unitSystem),
      purchaseCount: rolls,
      purchaseUnitLabel: rolls === 1 ? "roll" : "rolls",
      packSizeLabel: formatArea(rollM2, raw.unitSystem),
      defaultUnitPrice: 0,
      affiliateQuery: "landscape weed barrier fabric",
    });
  }

  if (includeEdging && perimeterM > 0) {
    const kitLenM = isUs ? 6.1 : 6.0;
    const edgingKits = Math.max(1, purchaseCeil((perimeterM * 1.05) / kitLenM));
    materials.push({
      id: "landscape-edging",
      category: "framing",
      name: isUs ? "No-Dig Landscape Edging Kit (20 ft + Stakes)" : "Flexible Steel / Polymer Bed Border (6 m + Pegs)",
      subtitle: `Perimeter border (${round(perimeterM, 1)} m) prevents gravel/mulch migration`,
      exactQtyLabel: `${round(perimeterM, 1)} m`,
      purchaseCount: edgingKits,
      purchaseUnitLabel: edgingKits === 1 ? "kit" : "kits",
      packSizeLabel: isUs ? "20 ft coil + 12 stakes" : "6 m strip + pegs",
      defaultUnitPrice: 0,
      affiliateQuery: "landscape garden edging border stakes",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Total zone footprint",
      formula: `${beds.length} zone${beds.length > 1 ? "s" : ""}`,
      result: formatArea(totalAreaM2, raw.unitSystem),
    },
    {
      step: "2. Multiply area by bed depth",
      formula: `${formatArea(totalAreaM2, raw.unitSystem)} × depth × (1 + ${compactionPercent}% settling) (${(exactVolumeM3 * CUBIC_FT_PER_M3).toFixed(1)} cu ft / ${exactVolumeM3.toFixed(2)} m³)`,
      result: formatVolume(exactVolumeM3, raw.unitSystem),
    },
    {
      step: "3. Apply settling buffer & packaging",
      formula: `${activeScenario.label} · ${spec.densityKgPerM3} kg/m³ density`,
      result: `${activeScenario.orderDisplay} (${formatWeight(activeScenario.weightKg, raw.marketStandard)})`,
    },
  ];

  const warnings: string[] = [];
  if (raw.supplyMode === "bags" && activeScenario.bagsCount > 40) {
    warnings.push(
      `${activeScenario.bagsCount} bags (${formatWeight(activeScenario.weightKg, raw.marketStandard)}): compare your bag price with a bulk quote including delivery.`,
    );
  }

  return {
    input: { ...raw, beds, compactionPercent, includeEdging },
    materialSpec: spec,
    totalAreaM2: round(totalAreaM2, 2),
    layerVolumeM3,
    layerBags: purchaseCeil(layerVolumeM3 / bagVolM3),
    exactVolumeM3: round(exactVolumeM3, 3),
    exactWeightKg: Math.round(exactWeightKg),
    perimeterM: round(perimeterM, 2),
    scenarios,
    activeScenario,
    materials: beds.length ? materials : [],
    mathProof,
    warnings,
  };
}
