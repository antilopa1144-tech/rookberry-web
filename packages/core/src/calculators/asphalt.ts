import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatVolume, formatWeight, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type AsphaltDutyClass = "residential_driveway" | "heavy_commercial";

export interface AsphaltInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  dutyClass: AsphaltDutyClass;
  lengthMm: number;
  widthMm: number;
  wearingThicknessMm: number;
  binderThicknessMm: number;
  gravelBaseThicknessMm: number;
  includeTackCoat: boolean;
  includeGeotextile: boolean;
  includeSealer: boolean;
  scenario: ScenarioId;
}

export interface AsphaltResult {
  input: AsphaltInput;
  areaM2: number;
  asphaltVolumeM3: number;
  gravelBaseVolumeM3: number;
  exactTonnesMetric: number;
  exactShortTonsUs: number;
  areaPerShortTonM2: number;
  purchaseTonnesMetric: number;
  purchaseShortTonsUs: number;
  truckLoads: number;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function createDefaultAsphaltInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): AsphaltInput {
  const isUs = marketStandard === "us";
  return {
    marketStandard,
    unitSystem,
    dutyClass: "residential_driveway",
    lengthMm: isUs ? 40 * MM_PER_FOOT : 12_000,
    widthMm: isUs ? 12 * MM_PER_FOOT : 3_600,
    wearingThicknessMm: isUs ? 2.5 * MM_PER_INCH : 50,
    binderThicknessMm: 0,
    gravelBaseThicknessMm: isUs ? 6 * MM_PER_INCH : 150,
    includeTackCoat: false,
    includeGeotextile: true,
    includeSealer: false,
    scenario: "recommended",
  };
}

export function computeAsphalt(raw: AsphaltInput): AsphaltResult {
  const isUs = raw.marketStandard === "us";
  const lengthMm = clamp(raw.lengthMm, 1000, 150_000);
  const widthMm = clamp(raw.widthMm, 1000, 30_000);
  const wearingThicknessMm = clamp(raw.wearingThicknessMm, 25, 150);
  const binderThicknessMm = clamp(raw.binderThicknessMm, 0, 150);
  const gravelBaseThicknessMm = clamp(raw.gravelBaseThicknessMm, 0, 400);

  const areaM2 = (lengthMm * widthMm) / 1_000_000;
  const totalAsphaltMm = wearingThicknessMm + binderThicknessMm;
  const asphaltVolumeM3 = areaM2 * (totalAsphaltMm / 1000);
  const gravelBaseVolumeM3 = areaM2 * (gravelBaseThicknessMm / 1000);

  // Compacted hot-mix asphalt density ~ 2,350 kg/m³ (146.7 lb/cu ft)
  const densityKgPerM3 = 2350;
  const exactTonnesMetric = (asphaltVolumeM3 * densityKgPerM3) / 1000;
  const wasteMult = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const purchaseTonnesMetric = Math.max(0.5, purchaseCeil(exactTonnesMetric * wasteMult * 2) / 2);
  const exactShortTonsUs = exactTonnesMetric / 0.90718474;
  const purchaseShortTonsUs = Math.max(0.5, purchaseCeil(exactShortTonsUs * wasteMult * 2) / 2);
  const orderedTonnes = isUs ? purchaseShortTonsUs * 0.90718474 : purchaseTonnesMetric;
  const truckLoads = Math.max(1, purchaseCeil(orderedTonnes / 18));

  const materials: MaterialLineItem[] = [
    {
      id: "asphalt-hma",
      category: "sheets",
      name: isUs
        ? `Hot-Mix Asphalt (${Math.round(totalAsphaltMm)} mm Compacted)`
        : `Bituminous Wearing & Binder Course (${Math.round(totalAsphaltMm)} mm)`,
      subtitle: `${SCENARIOS[raw.scenario].label} · ~2,350 kg/m³ density (~${truckLoads} tri-axle load${truckLoads > 1 ? "s" : ""})`,
      exactQtyLabel: isUs
        ? `${exactShortTonsUs.toFixed(1)} US tons`
        : `${exactTonnesMetric.toFixed(1)} t`,
      purchaseCount: isUs ? purchaseShortTonsUs : purchaseTonnesMetric,
      purchaseUnitLabel: isUs ? "tons" : "tonnes",
      packSizeLabel: isUs ? "US short ton (2,000 lb)" : "Metric tonne (1,000 kg)",
      defaultUnitPrice: 0,
      affiliateQuery: "hot mix asphalt paving price per ton",
    },
  ];

  if (gravelBaseThicknessMm > 0) {
    const gravelTonnes = Math.max(0.5, purchaseCeil(gravelBaseVolumeM3 * 1.68 * 1.1 * 2) / 2);
    const gravelShortTons = Math.max(0.5, purchaseCeil(gravelBaseVolumeM3 * 1.68 * 1.1 / 0.90718474 * 2) / 2);
    materials.push({
      id: "asphalt-subbase",
      category: "framing",
      name: isUs ? "Crushed Aggregate Sub-Base (Class 5 / 3/4\" Minus)" : "MOT Type 1 / Crushed Limestone Sub-Base",
      subtitle: `${Math.round(gravelBaseThicknessMm)} mm compacted depth (+10% plate compaction)`,
      exactQtyLabel: formatVolume(gravelBaseVolumeM3, raw.unitSystem),
      purchaseCount: isUs ? gravelShortTons : gravelTonnes,
      purchaseUnitLabel: isUs ? "tons" : "tonnes",
      packSizeLabel: isUs ? "Compacted base rock" : "Type 1 sub-base",
      defaultUnitPrice: 0,
      affiliateQuery: "crushed stone road base gravel",
    });
  }

  if (raw.includeGeotextile) {
    const geoRolls = Math.max(1, purchaseCeil((areaM2 * 1.1) / 45));
    materials.push({
      id: "asphalt-geotextile",
      category: "finishing",
      name: isUs ? "Non-Woven Stabilization Geotextile (4' × 125')" : "Roadway Separation Geotextile Membrane (4.5 × 10 m)",
      subtitle: "Prevents clay subsoil pumping into stone base (+10% overlap)",
      exactQtyLabel: formatArea(areaM2, raw.unitSystem),
      purchaseCount: geoRolls,
      purchaseUnitLabel: geoRolls === 1 ? "roll" : "rolls",
      packSizeLabel: "45 m² roll",
      defaultUnitPrice: 0,
      affiliateQuery: "non woven geotextile fabric driveway",
    });
  }

  if (raw.includeTackCoat) {
    const tackBuckets = Math.max(1, purchaseCeil(areaM2 / 60));
    materials.push({
      id: "asphalt-tack",
      category: "finishing",
      name: isUs ? "SS-1H Asphalt Tack Coat Emulsion (5 Gal)" : "Bitumen Emulsion Tack Coat (25 L Drum)",
      subtitle: "Bonds base course & new overlay seams",
      exactQtyLabel: formatArea(areaM2, raw.unitSystem),
      purchaseCount: tackBuckets,
      purchaseUnitLabel: tackBuckets === 1 ? "pail" : "pails",
      packSizeLabel: isUs ? "5 gal pail (~650 sq ft)" : "25 L drum (~60 m²)",
      defaultUnitPrice: 0,
      affiliateQuery: "asphalt tack coat 5 gallon",
    });
  }

  if (raw.includeSealer) {
    const sealerBuckets = Math.max(1, purchaseCeil(areaM2 / 35));
    materials.push({
      id: "asphalt-sealer",
      category: "finishing",
      name: isUs ? "Coal-Tar / Acrylic Driveway Sealcoat (4.75 Gal)" : "Tarmac / Asphalt Restorer Sealer (20 L)",
      subtitle: "UV & oil resistance top dressing after curing",
      exactQtyLabel: formatArea(areaM2, raw.unitSystem),
      purchaseCount: sealerBuckets,
      purchaseUnitLabel: sealerBuckets === 1 ? "pail" : "pails",
      packSizeLabel: "~35 m² (375 sq ft) pail",
      defaultUnitPrice: 0,
      affiliateQuery: "asphalt driveway sealer 5 gallon",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Paved footprint & lift depth",
      formula: `${formatArea(areaM2, raw.unitSystem)} × ${Number(totalAsphaltMm.toFixed(3))} mm`,
      result: formatVolume(asphaltVolumeM3, raw.unitSystem),
    },
    {
      step: "2. Hot-mix tonnage (2,350 kg/m³)",
      formula: `${asphaltVolumeM3.toFixed(2)} m³ × 2.35 t/m³ + ${SCENARIOS[raw.scenario].wastePercent}% buffer`,
      result: isUs ? `${purchaseShortTonsUs} US short tons` : `${purchaseTonnesMetric} t`,
    },
    {
      step: "3. Delivery & compaction summary",
      formula: `Estimated haul capacity (~18 t / truck)`,
      result: `${truckLoads} dump-truck load${truckLoads > 1 ? "s" : ""} · Weight ${formatWeight(Math.round(orderedTonnes * 1000), raw.marketStandard)}`,
    },
  ];

  return {
    input: {
      ...raw,
      lengthMm,
      widthMm,
      wearingThicknessMm,
      binderThicknessMm,
      gravelBaseThicknessMm,
    },
    areaM2: Number(areaM2.toFixed(2)),
    asphaltVolumeM3: Number(asphaltVolumeM3.toFixed(3)),
    gravelBaseVolumeM3: Number(gravelBaseVolumeM3.toFixed(3)),
    exactTonnesMetric,
    exactShortTonsUs,
    areaPerShortTonM2: areaM2 / exactShortTonsUs,
    purchaseTonnesMetric,
    purchaseShortTonsUs,
    truckLoads,
    materials,
    mathProof,
  };
}
