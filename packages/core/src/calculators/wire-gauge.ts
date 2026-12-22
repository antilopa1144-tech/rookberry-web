import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, SCENARIO_LIST, type ScenarioId } from "../engine/scenarios";
import { pickOptimalContainers, purchaseCeil, type ContainerOption } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatLinear, MM_PER_FOOT } from "../units/dimension";

export type ConductorMaterial = "copper" | "aluminum";
export type ElectricalPhase = "single" | "three";

export interface WireSizeOption {
  id: string;
  label: string;
  shortLabel: string;
  areaMm2: number;
  ampacityCu: number;
  ampacityAl: number;
  pricePerMeterCu: number;
  pricePerMeterAl: number;
}

export interface WireCircuitPreset {
  id: string;
  label: string;
  voltage: number;
  phase: ElectricalPhase;
  loadAmps: number;
  oneWayLengthMm: number;
  continuousLoad: boolean;
  material: ConductorMaterial;
}

export interface WireGaugeInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  material: ConductorMaterial;
  phase: ElectricalPhase;
  voltage: number;
  loadAmps: number;
  oneWayLengthMm: number;
  maxDropPercent: number;
  continuousLoad: boolean;
  conductorCount: 2 | 3 | 4;
  includeGroundAndHardware: boolean;
  scenario: ScenarioId;
  ambientTempC?: number;
  includeConduitAndBoxes?: boolean;
}

export interface WireComparisonRow {
  sizeId: string;
  label: string;
  areaMm2: number;
  ampacity: number;
  voltageDropVolts: number;
  voltageDropPercent: number;
  deliveredVoltage: number;
  meetsAmpacity: boolean;
  meetsDrop: boolean;
  isRecommended: boolean;
}

export interface WireScenarioSummary {
  id: ScenarioId;
  label: string;
  wastePercent: number;
  exactRunM: number;
  purchaseRunM: number;
  packPlanDisplay: string;
  totalSpools: number;
}

export interface WireGaugeResult {
  input: WireGaugeInput;
  designAmps: number;
  breakerRatingAmps: number;
  recommendedSize: WireSizeOption | null;
  recommendedAmpacity: number;
  tempDeratingFactor: number;
  voltageDropCurve: Array<{ lengthM: number; dropPercent: number }>;
  voltageDropVolts: number;
  voltageDropPercent: number;
  deliveredVoltage: number;
  governingFactor: "ampacity" | "voltage_drop" | "both" | "exceeds_table";
  maxRecommendedLengthMm: number;
  comparisonRows: WireComparisonRow[];
  scenarios: WireScenarioSummary[];
  activeScenario: WireScenarioSummary;
  materials: MaterialLineItem[];
  warnings: string[];
  mathProof: MathProofStep[];
}

// Resistivity at 75 C operating temperature in Ohm * mm2 / m
const RESISTIVITY_75C: Record<ConductorMaterial, number> = {
  copper: 0.0214,
  aluminum: 0.0352,
};

const US_WIRE_TABLE: WireSizeOption[] = [
  { id: "14", label: "14 AWG (2.08 mm²)", shortLabel: "14 AWG", areaMm2: 2.08, ampacityCu: 15, ampacityAl: 0, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "12", label: "12 AWG (3.31 mm²)", shortLabel: "12 AWG", areaMm2: 3.31, ampacityCu: 20, ampacityAl: 0, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "10", label: "10 AWG (5.26 mm²)", shortLabel: "10 AWG", areaMm2: 5.26, ampacityCu: 30, ampacityAl: 25, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "8", label: "8 AWG (8.37 mm²)", shortLabel: "8 AWG", areaMm2: 8.37, ampacityCu: 50, ampacityAl: 40, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "6", label: "6 AWG (13.3 mm²)", shortLabel: "6 AWG", areaMm2: 13.3, ampacityCu: 65, ampacityAl: 50, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "4", label: "4 AWG (21.15 mm²)", shortLabel: "4 AWG", areaMm2: 21.15, ampacityCu: 85, ampacityAl: 65, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "3", label: "3 AWG (26.67 mm²)", shortLabel: "3 AWG", areaMm2: 26.67, ampacityCu: 100, ampacityAl: 75, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "2", label: "2 AWG (33.62 mm²)", shortLabel: "2 AWG", areaMm2: 33.62, ampacityCu: 115, ampacityAl: 90, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "1", label: "1 AWG (42.41 mm²)", shortLabel: "1 AWG", areaMm2: 42.41, ampacityCu: 130, ampacityAl: 100, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "1/0", label: "1/0 AWG (53.49 mm²)", shortLabel: "1/0 AWG", areaMm2: 53.49, ampacityCu: 150, ampacityAl: 120, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "2/0", label: "2/0 AWG (67.43 mm²)", shortLabel: "2/0 AWG", areaMm2: 67.43, ampacityCu: 175, ampacityAl: 135, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "3/0", label: "3/0 AWG (85.01 mm²)", shortLabel: "3/0 AWG", areaMm2: 85.01, ampacityCu: 200, ampacityAl: 155, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "4/0", label: "4/0 AWG (107.2 mm²)", shortLabel: "4/0 AWG", areaMm2: 107.2, ampacityCu: 230, ampacityAl: 180, pricePerMeterCu: 0, pricePerMeterAl: 0 },
];

const IEC_WIRE_TABLE: WireSizeOption[] = [
  { id: "1.5mm2", label: "1.5 mm²", shortLabel: "1.5 mm²", areaMm2: 1.5, ampacityCu: 17.5, ampacityAl: 0, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "2.5mm2", label: "2.5 mm²", shortLabel: "2.5 mm²", areaMm2: 2.5, ampacityCu: 24, ampacityAl: 0, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "4mm2", label: "4 mm²", shortLabel: "4 mm²", areaMm2: 4, ampacityCu: 32, ampacityAl: 0, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "6mm2", label: "6 mm²", shortLabel: "6 mm²", areaMm2: 6, ampacityCu: 41, ampacityAl: 0, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "10mm2", label: "10 mm²", shortLabel: "10 mm²", areaMm2: 10, ampacityCu: 57, ampacityAl: 0, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "16mm2", label: "16 mm²", shortLabel: "16 mm²", areaMm2: 16, ampacityCu: 76, ampacityAl: 59, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "25mm2", label: "25 mm²", shortLabel: "25 mm²", areaMm2: 25, ampacityCu: 96, ampacityAl: 73, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "35mm2", label: "35 mm²", shortLabel: "35 mm²", areaMm2: 35, ampacityCu: 119, ampacityAl: 90, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "50mm2", label: "50 mm²", shortLabel: "50 mm²", areaMm2: 50, ampacityCu: 144, ampacityAl: 110, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "70mm2", label: "70 mm²", shortLabel: "70 mm²", areaMm2: 70, ampacityCu: 184, ampacityAl: 140, pricePerMeterCu: 0, pricePerMeterAl: 0 },
  { id: "95mm2", label: "95 mm²", shortLabel: "95 mm²", areaMm2: 95, ampacityCu: 223, ampacityAl: 170, pricePerMeterCu: 0, pricePerMeterAl: 0 },
];

const US_BREAKERS = [15, 20, 25, 30, 40, 50, 60, 70, 80, 100, 125, 150, 175, 200, 225];
const IEC_BREAKERS = [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250];

export const WIRE_CIRCUIT_PRESETS: Record<MarketStandard, WireCircuitPreset[]> = {
  us: [
    {
      id: "us-branch-20a",
      label: "20A 120V Branch Circuit (50')",
      voltage: 120,
      phase: "single",
      loadAmps: 16,
      oneWayLengthMm: 50 * MM_PER_FOOT,
      continuousLoad: false,
      material: "copper",
    },
    {
      id: "us-ev-50a",
      label: "48A EV Charger @ 240V (65')",
      voltage: 240,
      phase: "single",
      loadAmps: 48,
      oneWayLengthMm: 65 * MM_PER_FOOT,
      continuousLoad: true,
      material: "copper",
    },
    {
      id: "us-subpanel-100a",
      label: "100A Garage Feeder @ 240V (120')",
      voltage: 240,
      phase: "single",
      loadAmps: 80,
      oneWayLengthMm: 120 * MM_PER_FOOT,
      continuousLoad: true,
      material: "aluminum",
    },
  ],
  uk: [
    {
      id: "uk-socket-20a",
      label: "20A 230V Radial Socket (20 m)",
      voltage: 230,
      phase: "single",
      loadAmps: 20,
      oneWayLengthMm: 20_000,
      continuousLoad: false,
      material: "copper",
    },
    {
      id: "uk-ev-32a",
      label: "32A 230V EV / Cooker (25 m)",
      voltage: 230,
      phase: "single",
      loadAmps: 32,
      oneWayLengthMm: 25_000,
      continuousLoad: false,
      material: "copper",
    },
    {
      id: "uk-3p-63a",
      label: "63A 400V 3-Phase Workshop (45 m)",
      voltage: 400,
      phase: "three",
      loadAmps: 55,
      oneWayLengthMm: 45_000,
      continuousLoad: false,
      material: "copper",
    },
  ],
  eu: [
    {
      id: "eu-socket-16a",
      label: "16A 230V Branch Circuit (25 m)",
      voltage: 230,
      phase: "single",
      loadAmps: 16,
      oneWayLengthMm: 25_000,
      continuousLoad: false,
      material: "copper",
    },
    {
      id: "eu-wallbox-11kw",
      label: "11 kW 400V 3-Phase Wallbox (35 m)",
      voltage: 400,
      phase: "three",
      loadAmps: 16,
      oneWayLengthMm: 35_000,
      continuousLoad: true,
      material: "copper",
    },
    {
      id: "eu-subpanel-63a",
      label: "63A 400V 3-Phase Subpanel (60 m)",
      voltage: 400,
      phase: "three",
      loadAmps: 50,
      oneWayLengthMm: 60_000,
      continuousLoad: false,
      material: "copper",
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

function getCableRollOptions(market: MarketStandard): ContainerOption[] {
  if (market === "us") {
    return [
      { size: 25 * (MM_PER_FOOT / 1000), label: "25' coil" },
      { size: 50 * (MM_PER_FOOT / 1000), label: "50' coil" },
      { size: 100 * (MM_PER_FOOT / 1000), label: "100' coil" },
      { size: 250 * (MM_PER_FOOT / 1000), label: "250' coil" },
    ];
  }
  return [
    { size: 25, label: "25 m coil" },
    { size: 50, label: "50 m coil" },
    { size: 100, label: "100 m drum" },
  ];
}

function computeDropVolts(
  amps: number,
  lengthM: number,
  areaMm2: number,
  material: ConductorMaterial,
  phase: ElectricalPhase,
): number {
  const phaseFactor = phase === "three" ? Math.sqrt(3) : 2;
  const rho = RESISTIVITY_75C[material];
  return (phaseFactor * amps * lengthM * rho) / areaMm2;
}

export function createDefaultWireGaugeInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): WireGaugeInput {
  const preset = WIRE_CIRCUIT_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    material: preset.material,
    phase: preset.phase,
    voltage: preset.voltage,
    loadAmps: preset.loadAmps,
    oneWayLengthMm: preset.oneWayLengthMm,
    maxDropPercent: 3,
    continuousLoad: preset.continuousLoad,
    conductorCount: 3,
    includeGroundAndHardware: true,
    scenario: "recommended",
    ambientTempC: 30,
    includeConduitAndBoxes: false,
  };
}

export function computeWireGauge(raw: WireGaugeInput): WireGaugeResult {
  const isUs = raw.marketStandard === "us";
  const table = isUs ? US_WIRE_TABLE : IEC_WIRE_TABLE;
  const voltage = clamp(raw.voltage, 12, 600);
  const loadAmps = clamp(raw.loadAmps, 1, 250);
  const oneWayLengthMm = clamp(raw.oneWayLengthMm, 1_000, 500_000);
  const maxDropPercent = clamp(raw.maxDropPercent, 1, 10);
  const conductorCount = raw.conductorCount === 2 || raw.conductorCount === 4 ? raw.conductorCount : 3;
  const ambientTempC = clamp(raw.ambientTempC ?? 30, 10, 60);
  const includeConduitAndBoxes = raw.includeConduitAndBoxes ?? false;
  // 30 C in air. Conservative step up to the next band. No cold-weather uplift.
  const factors = isUs ? [1, .94, .88, .82, .75, .67, .58] : [1, .94, .87, .79, .71, .61, .50];
  const tempDeratingFactor = factors[Math.max(0, purchaseCeil((ambientTempC - 30) / 5))]!;
  const outOfRange = voltage !== raw.voltage || loadAmps !== raw.loadAmps ||
    oneWayLengthMm !== raw.oneWayLengthMm || maxDropPercent !== raw.maxDropPercent ||
    ambientTempC !== (raw.ambientTempC ?? 30) || (raw.phase === "three" && conductorCount < 3);

  const lengthM = oneWayLengthMm / 1000;
  const designAmps = raw.continuousLoad ? loadAmps * 1.25 : loadAmps;
  const breakerTable = isUs ? US_BREAKERS : IEC_BREAKERS;
  const protectiveRating = breakerTable.find(rating => rating >= designAmps);
  const requiredRating = !outOfRange && protectiveRating != null ? protectiveRating : Infinity;
  let minAmpIdx = -1;
  let minDropIdx = -1;
  let recIdx = -1;

  for (let i = 0; i < table.length; i++) {
    const row = table[i]!;
    const rawAmpacity = raw.material === "copper" ? row.ampacityCu : row.ampacityAl;
    if (rawAmpacity <= 0) continue;
    const ampacity = rawAmpacity * tempDeratingFactor;

    const meetsAmp = ampacity >= requiredRating;
    const dropV = computeDropVolts(loadAmps, lengthM, row.areaMm2, raw.material, raw.phase);
    const dropPct = (dropV / voltage) * 100;
    const meetsDrop = dropPct <= maxDropPercent;

    if (meetsAmp && minAmpIdx === -1) minAmpIdx = i;
    if (meetsDrop && minDropIdx === -1) minDropIdx = i;
    if (meetsAmp && meetsDrop && recIdx === -1) recIdx = i;
  }

  let governingFactor: WireGaugeResult["governingFactor"] = "both";
  if (recIdx === -1) {
    governingFactor = "exceeds_table";
  } else if (minDropIdx > minAmpIdx) {
    governingFactor = "voltage_drop";
  } else if (minAmpIdx > minDropIdx) {
    governingFactor = "ampacity";
  } else {
    governingFactor = "both";
  }

  const exceedsTable = recIdx === -1;
  const breakerRatingAmps = exceedsTable ? 0 : requiredRating;
  const effectiveRow = recIdx !== -1 ? table[recIdx]! : table[table.length - 1]!;
  const recommendedSize = recIdx !== -1 ? table[recIdx]! : null;
  const recommendedAmpacity = exceedsTable
    ? 0
    : round((raw.material === "copper" ? effectiveRow.ampacityCu : effectiveRow.ampacityAl) * tempDeratingFactor, 1);

  const curveMaxM = Math.max(lengthM * 1.6, 30);
  const voltageDropCurve = Array.from({ length: 7 }, (_, stepIdx) => {
    const sampleM = round((curveMaxM / 6) * stepIdx, 1);
    const dv = computeDropVolts(loadAmps, sampleM, effectiveRow.areaMm2, raw.material, raw.phase);
    return { lengthM: sampleM, dropPercent: round((dv / voltage) * 100, 2) };
  });

  const drop = computeDropVolts(loadAmps, lengthM, effectiveRow.areaMm2, raw.material, raw.phase);
  const voltageDropVolts = round(drop);
  const voltageDropPercent = round(drop / voltage * 100);
  const deliveredVoltage = round(Math.max(0, voltage - drop));

  const phaseFactor = raw.phase === "three" ? Math.sqrt(3) : 2;
  const rho = RESISTIVITY_75C[raw.material];
  const allowedDropV = (voltage * maxDropPercent) / 100;
  const maxRunM = exceedsTable
    ? 0
    : (allowedDropV * effectiveRow.areaMm2) / (phaseFactor * loadAmps * rho);
  const maxRecommendedLengthMm = exceedsTable ? 0 : Math.floor(maxRunM * 1000);

  const comparisonRows: WireComparisonRow[] = [];
  for (let i = 0; i < table.length; i++) {
    const row = table[i]!;
    const rawAmpacity = raw.material === "copper" ? row.ampacityCu : row.ampacityAl;
    if (rawAmpacity <= 0) continue;
    const ampacity = rawAmpacity * tempDeratingFactor;

    const dropV = computeDropVolts(loadAmps, lengthM, row.areaMm2, raw.material, raw.phase);
    const dropPct = (dropV / voltage) * 100;
    comparisonRows.push({
      sizeId: row.id,
      label: row.shortLabel,
      areaMm2: row.areaMm2,
      ampacity: round(ampacity, 3),
      voltageDropVolts: round(dropV, 2),
      voltageDropPercent: round(dropPct, 2),
      deliveredVoltage: round(Math.max(0, voltage - dropV), 2),
      meetsAmpacity: ampacity >= requiredRating,
      meetsDrop: dropPct <= maxDropPercent,
      isRecommended: recIdx === i,
    });
  }

  const rollOptions = getCableRollOptions(raw.marketStandard);
  const scenarios: WireScenarioSummary[] = SCENARIO_LIST.map((meta) => {
    const exactRunM = lengthM * (1 + meta.wastePercent / 100);
    const packPlan = pickOptimalContainers(exactRunM, rollOptions);
    return {
      id: meta.id,
      label: meta.label,
      wastePercent: meta.wastePercent,
      exactRunM,
      purchaseRunM: packPlan.totalVolume,
      packPlanDisplay: packPlan.displayName,
      totalSpools: packPlan.totalContainers,
    };
  });

  const activeScenario =
    scenarios.find((s) => s.id === raw.scenario) ?? scenarios[1]!;

  const materials: MaterialLineItem[] = exceedsTable
    ? []
    : [
        {
          id: "wire-cable",
          category: "sheets",
          name: `${effectiveRow.shortLabel} ${raw.material === "copper" ? "Copper" : "Aluminum"} ${isUs ? "75°C conductor set" : "PVC conductor set (method C)"} (${conductorCount}-cond.)`,
          subtitle: `Smart coil mix: ${activeScenario.packPlanDisplay} (${activeScenario.label})`,
          exactQtyLabel: formatLinear(activeScenario.exactRunM, raw.unitSystem),
          purchaseCount: activeScenario.totalSpools,
          purchaseUnitLabel: activeScenario.totalSpools === 1 ? "coil" : "coils",
          packSizeLabel: activeScenario.packPlanDisplay,
          defaultUnitPrice: 0,
          affiliateQuery: `${effectiveRow.shortLabel} ${raw.material} electrical wire cable`,
        },
      ];

  if (!exceedsTable && raw.includeGroundAndHardware) {
    materials.push({
      id: "wire-breaker",
      category: "framing",
      name: `${breakerRatingAmps}A ${raw.phase === "three" ? "3-Pole" : isUs && voltage >= 200 ? "2-Pole" : "Single-Pole"} ${isUs ? "Circuit Breaker" : "MCB / RCBO"}`,
      subtitle: raw.continuousLoad ? `Sized for 125% continuous load (${designAmps}A)` : `Sized for ${designAmps}A load`,
      exactQtyLabel: `${breakerRatingAmps}A`,
      purchaseCount: 1,
      purchaseUnitLabel: "breaker",
      packSizeLabel: `${breakerRatingAmps}A`,
      defaultUnitPrice: 0,
      affiliateQuery: `${breakerRatingAmps} amp circuit breaker`,
    });

    const clampIntervalM = isUs ? 1.37 : 0.4; // NEC 4.5 ft / EU 40 cm
    const clampsNeeded = purchaseCeil(lengthM / clampIntervalM) + 2;
    const clampPackSize = 50;
    const clampPacks = purchaseCeil(clampsNeeded / clampPackSize);
    materials.push({
      id: "wire-staples",
      category: "fasteners",
      name: isUs ? "Insulated Cable Staples / Straps" : "Cable Clips / Conduit Saddles",
      subtitle: `Spaced every ${isUs ? "4.5 ft" : "400 mm"} + box entries`,
      exactQtyLabel: `${clampsNeeded} pcs`,
      purchaseCount: clampPacks,
      purchaseUnitLabel: clampPacks === 1 ? "box" : "boxes",
      packSizeLabel: "50-pack",
      defaultUnitPrice: 0,
      affiliateQuery: "insulated electrical cable staples clips",
    });

    const connectorCount = conductorCount * 2;
    const connectorPacks = purchaseCeil(connectorCount / 10);
    materials.push({
      id: "wire-connectors",
      category: "fasteners",
      name: isUs ? "Lever Nuts / Wire Connectors (Both Ends)" : "Wago Lever Connectors (10-pack)",
      subtitle: `${conductorCount} conductors terminated at panel & load`,
      exactQtyLabel: `${connectorCount} pcs`,
      purchaseCount: connectorPacks,
      purchaseUnitLabel: "pack",
      packSizeLabel: "10-pack",
      defaultUnitPrice: 0,
      affiliateQuery: "lever wire connectors electrical",
    });

  }
  if (includeConduitAndBoxes && !exceedsTable) {
      const stickLenM = isUs ? 10 * (MM_PER_FOOT / 1000) : 3.0;
      const conduitSticks = Math.max(1, purchaseCeil((lengthM * 1.1) / stickLenM));
      materials.push({
        id: "wire-conduit",
        category: "framing",
        name: "Conduit lengths (verify size and fill)",
        subtitle: "Length allowance only",
        exactQtyLabel: formatLinear(lengthM, raw.unitSystem),
        purchaseCount: conduitSticks,
        purchaseUnitLabel: conduitSticks === 1 ? "stick" : "sticks",
        packSizeLabel: isUs ? "10 ft length" : "3.0 m length",
        defaultUnitPrice: 0,
        affiliateQuery: "electrical conduit",
      });
      materials.push({
        id: "wire-boxes", category: "fasteners", name: "Junction boxes (verify fill)",
        subtitle: "One at each end", exactQtyLabel: "2", purchaseCount: 2, purchaseUnitLabel: "boxes",
        packSizeLabel: "each", defaultUnitPrice: 0, affiliateQuery: "junction box",
      });
  }

  const warnings: string[] = [
    isUs
      ? "Planning only. Assumes 75°C conductors and rated terminals, up to three loaded conductors. Not for NM-B. Check actual cable, protection, installation and local code with an electrician."
      : "Planning only. IEC method C, PVC 70°C, three loaded conductors in air. Conduit, thermal insulation and grouping require a separate check. Verify with an electrician.",
    "Resistive drop at unity power factor. The continuous-load option applies a 25% allowance. Coil totals do not establish a continuous run.",
  ];
  if (outOfRange) warnings.push("Invalid input or insufficient phase conductors. Review the limits before estimating.");
  if (governingFactor === "exceeds_table") {
    warnings.push(
      `Circuit exceeds single-run table maximum (${table[table.length - 1]!.shortLabel}). No selection. Verify protection and circuit design professionally.`,
    );
  }
  if (raw.material === "aluminum" && ((isUs && loadAmps <= 20) || (!isUs && loadAmps <= 40))) {
    warnings.push(
      "Aluminum conductors are disallowed or impractical below 10 AWG (US) / 16 mm² (EU). Copper is used for small branch circuits.",
    );
  }
  if (voltageDropPercent > 3) {
    warnings.push(
      `Voltage drop is ${voltageDropPercent}% (NEC branch target is <= 3.0%). Consider stepping up one conductor size.`,
    );
  }

  const mathProof: MathProofStep[] = [
    {
      step: "Design Current",
      formula: raw.continuousLoad ? `${loadAmps}A × 1.25 (continuous factor)` : `${loadAmps}A (non-continuous)`,
      result: exceedsTable ? "No suitable combination" : `${designAmps} A -> ${breakerRatingAmps}A reference`,
    },
    {
      step: "Voltage Drop Equation",
      formula: `(${raw.phase === "three" ? "√3" : "2"} × ${loadAmps}A × ${round(lengthM, 2)} m × ${rho} Ω·mm²/m) / ${effectiveRow.areaMm2} mm²`,
      result: `${voltageDropVolts} V (${voltageDropPercent}% of ${voltage}V -> ${deliveredVoltage}V at load)`,
    },
    {
      step: "Governing Constraint",
      formula:
        governingFactor === "voltage_drop"
          ? "Upsized beyond ampacity minimum to hold drop <= max%"
          : governingFactor === "ampacity"
            ? "Governed by thermal ampacity rating"
            : governingFactor === "exceeds_table"
              ? "Exceeds max standard gauge"
              : "Ampacity and voltage drop match at same gauge",
      result: recommendedSize ? recommendedSize.label : "Exceeds table",
    },
    {
      step: `Wire Length (${SCENARIOS[raw.scenario].shortLabel})`,
      formula: `${round(lengthM, 2)} m + ${activeScenario.wastePercent}% slack & panel tails`,
      result: `${activeScenario.exactRunM} m -> buy ${activeScenario.packPlanDisplay}`,
    },
  ];

  return {
    input: {
      ...raw,
      voltage,
      loadAmps,
      oneWayLengthMm,
      maxDropPercent,
      conductorCount,
      ambientTempC,
      includeConduitAndBoxes,
    },
    designAmps,
    breakerRatingAmps,
    recommendedSize,
    recommendedAmpacity,
    tempDeratingFactor,
    voltageDropCurve,
    voltageDropVolts,
    voltageDropPercent,
    deliveredVoltage,
    governingFactor,
    maxRecommendedLengthMm,
    comparisonRows,
    scenarios,
    activeScenario,
    materials,
    warnings,
    mathProof,
  };
}
