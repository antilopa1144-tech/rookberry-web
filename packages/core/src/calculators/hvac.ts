import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIO_LIST, type ScenarioId } from "../engine/scenarios";
import { purchaseCeil } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, MM_PER_FOOT } from "../units/dimension";

export type ClimateZone = "cool" | "moderate" | "warm" | "hot_humid";
export type InsulationQuality = "poor" | "average" | "modern_tight";
export type SunExposure = "shaded" | "normal" | "heavy_west_south";
export type HvacSystemType = "mini_split" | "central_ac" | "heat_pump";

export interface HvacRoomPreset {
  id: string;
  label: string;
  roomLengthMm: number;
  roomWidthMm: number;
  ceilingHeightMm: number;
  climateZone: ClimateZone;
  windowCount: number;
  isKitchen: boolean;
}

export interface HvacCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  systemType: HvacSystemType;
  roomLengthMm: number;
  roomWidthMm: number;
  ceilingHeightMm: number;
  climateZone: ClimateZone;
  insulation: InsulationQuality;
  sunExposure: SunExposure;
  windowCount: number;
  occupants: number;
  isKitchen: boolean;
  includeInstallKit: boolean;
  scenario: ScenarioId;
  seerRating?: number;
  electricityRatePerKwh?: number;
}

export interface HvacLoadBreakdownItem {
  id: string;
  label: string;
  watts: number;
  btuPerHr: number;
  sharePercent: number;
}

export interface HvacScenarioSummary {
  id: ScenarioId;
  label: string;
  bufferPercent: number;
  requiredWatts: number;
  requiredBtuPerHr: number;
  requiredKw: number;
  exceedsTable: boolean;
  equipmentLabel: string;
  equipmentBtuPerHr: number;
  equipmentKw: number;
}

export interface HvacCalculatorResult {
  input: HvacCalculatorInput;
  areaM2: number;
  baseWatts: number;
  adjustedLoadWatts: number;
  adjustedBtuPerHr: number;
  adjustedKw: number;
  adjustedTons: number;
  exceedsTable: boolean;
  estimatedCircuitAmps: number;
  recommendedBreakerAmps: number;
  oversizingRatio: number;
  estimatedAnnualKwh: number;
  estimatedAnnualCost: number | null;
  annualSavingsVs14Seer: number | null;
  loadBreakdown: HvacLoadBreakdownItem[];
  scenarios: HvacScenarioSummary[];
  activeScenario: HvacScenarioSummary;
  materials: MaterialLineItem[];
  warnings: string[];
  mathProof: MathProofStep[];
}

const BTU_PER_WATT = 3.41214;
const US_STD_BTU = [6000, 9000, 12000, 18000, 24000, 30000, 36000, 48000, 60000];
const EU_STD_KW = [2.0, 2.5, 3.5, 5.0, 7.0, 10.0, 12.0, 14.0];

const SCENARIO_BUFFER_PCT: Record<ScenarioId, number> = {
  tight: 0,
  recommended: 10,
  safe: 20,
};

const CLIMATE_FACTOR: Record<ClimateZone, number> = {
  cool: 0.85,
  moderate: 1.0,
  warm: 1.15,
  hot_humid: 1.28,
};

const INSULATION_FACTOR: Record<InsulationQuality, number> = {
  modern_tight: 0.85,
  average: 1.0,
  poor: 1.22,
};

const SUN_FACTOR: Record<SunExposure, number> = {
  shaded: 0.9,
  normal: 1.0,
  heavy_west_south: 1.15,
};

export const HVAC_ROOM_PRESETS: Record<MarketStandard, HvacRoomPreset[]> = {
  us: [
    {
      id: "us-office-12x14",
      label: "12'×14' Office / Bedroom",
      roomLengthMm: 14 * MM_PER_FOOT,
      roomWidthMm: 12 * MM_PER_FOOT,
      ceilingHeightMm: 8 * MM_PER_FOOT,
      climateZone: "moderate",
      windowCount: 2,
      isKitchen: false,
    },
    {
      id: "us-living-20x24",
      label: "20'×24' Open Living + Kitchen",
      roomLengthMm: 24 * MM_PER_FOOT,
      roomWidthMm: 20 * MM_PER_FOOT,
      ceilingHeightMm: 9 * MM_PER_FOOT,
      climateZone: "warm",
      windowCount: 4,
      isKitchen: true,
    },
    {
      id: "us-garage-22x24",
      label: "22'×24' Garage Workshop",
      roomLengthMm: 24 * MM_PER_FOOT,
      roomWidthMm: 22 * MM_PER_FOOT,
      ceilingHeightMm: 10 * MM_PER_FOOT,
      climateZone: "hot_humid",
      windowCount: 1,
      isKitchen: false,
    },
  ],
  uk: [
    {
      id: "uk-bed-4x4",
      label: "4.0×4.0 m Bedroom / Study",
      roomLengthMm: 4000,
      roomWidthMm: 4000,
      ceilingHeightMm: 2400,
      climateZone: "cool",
      windowCount: 1,
      isKitchen: false,
    },
    {
      id: "uk-open-7x5",
      label: "7.0×5.0 m Kitchen / Diner",
      roomLengthMm: 7000,
      roomWidthMm: 5000,
      ceilingHeightMm: 2500,
      climateZone: "moderate",
      windowCount: 3,
      isKitchen: true,
    },
  ],
  eu: [
    {
      id: "eu-room-5x4",
      label: "5.0×4.0 m Living Room",
      roomLengthMm: 5000,
      roomWidthMm: 4000,
      ceilingHeightMm: 2600,
      climateZone: "moderate",
      windowCount: 2,
      isKitchen: false,
    },
    {
      id: "eu-loft-8x6",
      label: "8.0×6.0 m Attic / Open Space",
      roomLengthMm: 8000,
      roomWidthMm: 6000,
      ceilingHeightMm: 2700,
      climateZone: "warm",
      windowCount: 4,
      isKitchen: true,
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

function pickEquipmentSize(wattsNeeded: number, isUs: boolean): {
  exceedsTable: boolean;
  label: string;
  btuPerHr: number;
  kw: number;
} {
  if (isUs) {
    const btuNeeded = wattsNeeded * BTU_PER_WATT;
    const pickedBtu = US_STD_BTU.find((b) => b >= btuNeeded);
    if (pickedBtu === undefined) {
      return {
        exceedsTable: true,
        label: "Exceeds single-unit table (>60k BTU)",
        btuPerHr: 0,
        kw: 0,
      };
    }
    const tons = round(pickedBtu / 12_000, 1);
    return {
      exceedsTable: false,
      label: `${(pickedBtu / 1000).toFixed(0)}k BTU (${tons} Ton)`,
      btuPerHr: pickedBtu,
      kw: round(pickedBtu / BTU_PER_WATT / 1000, 2),
    };
  }
  const kwNeeded = wattsNeeded / 1000;
  const pickedKw = EU_STD_KW.find((k) => k >= kwNeeded);
  if (pickedKw === undefined) {
    return {
      exceedsTable: true,
      label: "Exceeds single-unit table (>14.0 kW)",
      btuPerHr: 0,
      kw: 0,
    };
  }
  return {
    exceedsTable: false,
    label: `${pickedKw.toFixed(1)} kW (~${Math.round((pickedKw * 1000 * BTU_PER_WATT) / 1000)}k BTU)`,
    btuPerHr: Math.round(pickedKw * 1000 * BTU_PER_WATT),
    kw: pickedKw,
  };
}

export function createDefaultHvacInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): HvacCalculatorInput {
  const preset = HVAC_ROOM_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    systemType: "mini_split",
    roomLengthMm: preset.roomLengthMm,
    roomWidthMm: preset.roomWidthMm,
    ceilingHeightMm: preset.ceilingHeightMm,
    climateZone: preset.climateZone,
    insulation: "average",
    sunExposure: "normal",
    windowCount: preset.windowCount,
    occupants: 2,
    isKitchen: preset.isKitchen,
    includeInstallKit: true,
    scenario: "recommended",
    seerRating: 18,
  };
}

export function computeHvac(raw: HvacCalculatorInput): HvacCalculatorResult {
  const isUs = raw.marketStandard === "us";
  const roomLengthMm = clamp(raw.roomLengthMm, 1500, 40_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 1500, 40_000);
  const ceilingHeightMm = clamp(raw.ceilingHeightMm, 2000, 6000);
  const windowCount = Math.round(clamp(raw.windowCount, 0, 20));
  const occupants = Math.round(clamp(raw.occupants, 1, 20));
  const seerRating = clamp(raw.seerRating ?? 18, 12, 30);
  const rate = raw.electricityRatePerKwh;
  const electricityRatePerKwh = rate != null && Number.isFinite(rate) && rate >= 0 ? rate : undefined;
  const areaM2 = (roomLengthMm * roomWidthMm) / 1_000_000;

  // Baseline ~70 W/m2 (~22.2 BTU/sq ft) adjusted by ceiling volume, climate, envelope, solar & internal gains
  const baseWatts = areaM2 * 70;
  const heightRatio = ceilingHeightMm / 2438;
  const envelopeMult =
    heightRatio *
    CLIMATE_FACTOR[raw.climateZone] *
    INSULATION_FACTOR[raw.insulation] *
    SUN_FACTOR[raw.sunExposure];

  const conditionedEnvelopeWatts = baseWatts * envelopeMult;
  const windowGainWatts = Math.max(0, windowCount - 1) * 290;
  const occupantGainWatts = Math.max(0, occupants - 2) * 120;
  const kitchenGainWatts = raw.isKitchen ? 1170 : 0;

  const adjustedLoadWatts = purchaseCeil(
    conditionedEnvelopeWatts + windowGainWatts + occupantGainWatts + kitchenGainWatts,
  );
  const adjustedBtuPerHr = Math.round(adjustedLoadWatts * BTU_PER_WATT);
  const adjustedKw = round(adjustedLoadWatts / 1000, 2);
  const adjustedTons = round(adjustedBtuPerHr / 12_000, 2);

  const envelopeDeltaWatts = Math.max(0, Math.round(conditionedEnvelopeWatts - baseWatts));
  const rawComponents = [
    { id: "floor", label: "Floor & Base Envelope", watts: Math.round(Math.min(baseWatts, conditionedEnvelopeWatts)) },
    { id: "climate-sun", label: "Climate, Ceiling & Sun", watts: envelopeDeltaWatts },
    { id: "windows", label: `Extra Windows (${Math.max(0, windowCount - 1)})`, watts: windowGainWatts },
    { id: "internal", label: "Occupants & Appliances", watts: occupantGainWatts + kitchenGainWatts },
  ].filter((c) => c.watts > 0);

  const componentSum = rawComponents.reduce((s, c) => s + c.watts, 0) || 1;
  const loadBreakdown: HvacLoadBreakdownItem[] = rawComponents.map((c) => ({
    id: c.id,
    label: c.label,
    watts: c.watts,
    btuPerHr: Math.round(c.watts * BTU_PER_WATT),
    sharePercent: round((c.watts / componentSum) * 100, 1),
  }));

  const scenarios: HvacScenarioSummary[] = SCENARIO_LIST.map((meta) => {
    const bufferPercent = SCENARIO_BUFFER_PCT[meta.id];
    const requiredWatts = purchaseCeil(adjustedLoadWatts * (100 + bufferPercent) / 100);
    const picked = pickEquipmentSize(requiredWatts, isUs);
    return {
      id: meta.id,
      label: `${meta.id.charAt(0).toUpperCase()}${meta.id.slice(1)} (+${bufferPercent}%)`,
      bufferPercent,
      requiredWatts,
      requiredBtuPerHr: Math.round(requiredWatts * BTU_PER_WATT),
      requiredKw: round(requiredWatts / 1000, 2),
      exceedsTable: picked.exceedsTable,
      equipmentLabel: picked.label,
      equipmentBtuPerHr: picked.btuPerHr,
      equipmentKw: picked.kw,
    };
  });

  const activeScenario =
    scenarios.find((s) => s.id === raw.scenario) ?? scenarios[1]!;

  const exceedsTable = activeScenario.exceedsTable;
  // Rough electrical draw assuming ~3.2 COP/EER (~11 EER) on 230V/240V inverter compressor
  const electricalWatts = exceedsTable ? 0 : (activeScenario.equipmentKw * 1000) / 3.2;
  const supplyVolts = isUs && activeScenario.equipmentBtuPerHr <= 12_000 ? 120 : isUs ? 240 : 230;
  const estimatedCircuitAmps = exceedsTable ? 0 : round((electricalWatts / supplyVolts) * 1.25, 1);
  const breakerTable = isUs ? [15, 20, 25, 30, 40, 50, 60] : [10, 16, 20, 25, 32, 40];
  const recommendedBreakerAmps = exceedsTable
    ? 0
    : breakerTable.find((b) => b >= purchaseCeil(estimatedCircuitAmps)) ??
      breakerTable[breakerTable.length - 1]!;

  const oversizingRatio = exceedsTable
    ? 0
    : round((activeScenario.equipmentKw * 1000) / Math.max(1, adjustedLoadWatts), 2);

  // Approx 900 full-load equivalent operating hours/year scaled by SEER efficiency
  const estBtu = exceedsTable ? adjustedBtuPerHr : activeScenario.equipmentBtuPerHr;
  const equivHours = raw.climateZone === "hot_humid" || raw.climateZone === "warm" ? 1100 : 750;
  const estimatedAnnualKwh = Math.round((estBtu * equivHours) / (seerRating * 1000));
  const estimatedAnnualCost = electricityRatePerKwh == null ? null : round(estimatedAnnualKwh * electricityRatePerKwh, 0);
  const base14Kwh = Math.round((estBtu * equivHours) / (14 * 1000));
  const annualSavingsVs14Seer = electricityRatePerKwh == null ? null : Math.max(0, round((base14Kwh - estimatedAnnualKwh) * electricityRatePerKwh, 0));

  const materials: MaterialLineItem[] = exceedsTable
    ? []
    : [
        {
          id: "hvac-unit",
          category: "sheets",
          name:
            raw.systemType === "mini_split"
              ? `Inverter Mini-Split System (${activeScenario.equipmentLabel})`
              : raw.systemType === "heat_pump"
                ? `Air-to-Air Heat Pump (${activeScenario.equipmentLabel})`
                : `Central Split Condenser & Coil (${activeScenario.equipmentLabel})`,
          subtitle: `${activeScenario.label} · verify electrical ratings on the unit nameplate`,
          exactQtyLabel: isUs ? `${adjustedBtuPerHr.toLocaleString("en-US")} BTU/h` : `${adjustedKw} kW`,
          purchaseCount: 1,
          purchaseUnitLabel: "system",
          packSizeLabel: activeScenario.equipmentLabel,
          defaultUnitPrice: 0,
          affiliateQuery: `${activeScenario.equipmentLabel} ${raw.systemType.replace("_", " ")}`,
        },
      ];

  if (!exceedsTable && raw.includeInstallKit) {
    materials.push({
      id: "hvac-lineset",
      category: "framing",
      name: isUs ? "25' Pre-Flared Insulated Copper Line Set" : "7 m Insulated Refrigerant Copper Line Kit",
      subtitle: "Liquid + suction lines, drain hose & communication cable",
      exactQtyLabel: isUs ? "25 ft kit" : "7 m kit",
      purchaseCount: 1,
      purchaseUnitLabel: "kit",
      packSizeLabel: isUs ? "25' lineset" : "7 m kit",
      defaultUnitPrice: 0,
      affiliateQuery: "mini split copper line set kit",
    });

    materials.push({
      id: "hvac-pad-bracket",
      category: "fasteners",
      name: isUs ? "Condenser Wall Bracket / Equipment Pad + Disconnect Box" : "Outdoor Unit Wall Bracket & Rotary Isolator",
      subtitle: `Verify rated outdoor service shutoff + vibration pads`,
      exactQtyLabel: "1 set",
      purchaseCount: 1,
      purchaseUnitLabel: "set",
      packSizeLabel: "mount + isolator",
      defaultUnitPrice: 0,
      affiliateQuery: "ac condenser wall bracket disconnect",
    });
  }

  const warnings: string[] = [
    isUs
      ? "Preliminary Rule-of-Thumb & Envelope Estimate — confirm final central HVAC ducting with an ACCA Manual J calculation."
      : "Preliminary Thermal Estimate — confirm multi-zone piping & heat recovery against EN 12831 / CIBSE rules.",
  ];

  if (exceedsTable) {
    warnings.push(
      `Buffered load (${activeScenario.requiredKw} kW / ${activeScenario.requiredBtuPerHr.toLocaleString("en-US")} BTU/h) exceeds the single-unit catalog limit (${isUs ? "60k BTU" : "14.0 kW"}). Split into multiple zones or run an engineered commercial load calculation before ordering.`,
    );
  } else if (oversizingRatio > 1.25) {
    warnings.push(
      `Selected equipment is ${Math.round((oversizingRatio - 1) * 100)}% larger than unbuffered peak load. Fixed-speed units may short-cycle; choose variable-speed inverter modulation.`,
    );
  }

  const mathProof: MathProofStep[] = [
    {
      step: "Conditioned Area & Ceiling",
      formula: `${formatArea(areaM2, raw.unitSystem)} × 70 W/m² × ${round(heightRatio, 2)} ceiling ratio`,
      result: `${Math.round(baseWatts * heightRatio)} W (${Math.round(baseWatts * heightRatio * BTU_PER_WATT)} BTU/h)`,
    },
    {
      step: "Climate, Insulation & Sun",
      formula: `× ${CLIMATE_FACTOR[raw.climateZone]} climate × ${INSULATION_FACTOR[raw.insulation]} envelope × ${SUN_FACTOR[raw.sunExposure]} sun`,
      result: `${Math.round(conditionedEnvelopeWatts)} W`,
    },
    {
      step: "Windows, People & Kitchen",
      formula: `+${windowGainWatts}W windows + ${occupantGainWatts}W occupants + ${kitchenGainWatts}W kitchen`,
      result: `${adjustedLoadWatts} W (${adjustedBtuPerHr} BTU/h · ${adjustedKw} kW)`,
    },
    {
      step: `Selected Capacity (${activeScenario.label})`,
      formula: `ceil_to_std(${activeScenario.requiredKw} kW / ${activeScenario.requiredBtuPerHr} BTU/h)`,
      result: activeScenario.equipmentLabel,
    },
  ];

  return {
    input: {
      ...raw,
      roomLengthMm,
      roomWidthMm,
      ceilingHeightMm,
      windowCount,
      occupants,
      seerRating,
      electricityRatePerKwh,
    },
    areaM2,
    baseWatts: Math.round(baseWatts),
    adjustedLoadWatts,
    adjustedBtuPerHr,
    adjustedKw,
    adjustedTons,
    exceedsTable,
    estimatedCircuitAmps,
    recommendedBreakerAmps,
    oversizingRatio,
    estimatedAnnualKwh,
    estimatedAnnualCost,
    annualSavingsVs14Seer,
    loadBreakdown,
    scenarios,
    activeScenario,
    materials,
    warnings,
    mathProof,
  };
}
