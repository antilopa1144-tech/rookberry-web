import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import {
  formatArea,
  formatMm,
  formatVolume,
  formatWeight,
  MM_PER_FOOT,
  MM_PER_INCH,
} from "../units/dimension";

const CUBIC_YARD_M3 = (3 * MM_PER_FOOT / 1000) ** 3;

export type ConcreteShape = "slab" | "footing" | "column" | "steps";
export type ConcreteSupplyMode = "ready-mix" | "bags";

export interface ConcreteBagOption {
  id: string;
  label: string;
  weightKg: number;
  yieldM3: number;
  unitPrice: number;
}

export interface ConcreteMarketStandard {
  market: MarketStandard;
  readyMixStepM3: number;
  readyMixStepLabel: string;
  shortLoadThresholdM3: number;
  shortLoadLabel: string;
  readyMixPricePerUnit: number;
  readyMixUnitLabel: string;
  grades: string[];
  defaultGrade: string;
  bags: ConcreteBagOption[];
  defaultBagId: string;
  subBaseLabel: string;
  subBaseThicknessMm: number;
  rebarLabel: string;
  rebarStickLengthMm: number;
  rebarSpacingMm: number;
  formLumberLabel: string;
  formBoardLengthMm: number;
  defaultPrices: {
    gravelPerTonOrM3: number;
    rebarStick: number;
    formBoard: number;
  };
}

export const CONCRETE_STANDARDS: Record<MarketStandard, ConcreteMarketStandard> = {
  us: {
    market: "us",
    readyMixStepM3: 0.5 * CUBIC_YARD_M3, // 0.5 yd³
    readyMixStepLabel: "0.5 yd³",
    shortLoadThresholdM3: 3 * CUBIC_YARD_M3, // 3 yd³
    shortLoadLabel: "3 yd³",
    readyMixPricePerUnit: 165, // per cubic yard
    readyMixUnitLabel: "yd³",
    grades: [
      "3000 PSI (Patios & Sidewalks)",
      "4000 PSI (Driveways & Slabs)",
      "5000 PSI (Structural / Heavy Load)",
    ],
    defaultGrade: "4000 PSI (Driveways & Slabs)",
    bags: [
      { id: "us-80lb", label: "80 lb Bag (0.60 cu ft)", weightKg: 36.287, yieldM3: 0.01699, unitPrice: 6.5 },
      { id: "us-60lb", label: "60 lb Bag (0.45 cu ft)", weightKg: 27.216, yieldM3: 0.01274, unitPrice: 5.2 },
      { id: "us-40lb", label: "40 lb Bag (0.30 cu ft)", weightKg: 18.144, yieldM3: 0.00850, unitPrice: 4.1 },
    ],
    defaultBagId: "us-80lb",
    subBaseLabel: '4" Crushed Gravel Sub-Base',
    subBaseThicknessMm: 4 * MM_PER_INCH,
    rebarLabel: '#4 Rebar (1/2" × 20\') at 18" OC Grid',
    rebarStickLengthMm: 20 * MM_PER_FOOT,
    rebarSpacingMm: 18 * MM_PER_INCH,
    formLumberLabel: "2×6 Form Boards (12')",
    formBoardLengthMm: 12 * MM_PER_FOOT,
    defaultPrices: {
      gravelPerTonOrM3: 52, // per US ton
      rebarStick: 14,
      formBoard: 13,
    },
  },
  uk: {
    market: "uk",
    readyMixStepM3: 0.5,
    readyMixStepLabel: "0.5 m³",
    shortLoadThresholdM3: 2.0,
    shortLoadLabel: "2.0 m³",
    readyMixPricePerUnit: 145, // per m³
    readyMixUnitLabel: "m³",
    grades: [
      "C20 (Footings & Garden Paths)",
      "C25 (Slabs & Driveways)",
      "C30 (Heavy Structural)",
    ],
    defaultGrade: "C25 (Slabs & Driveways)",
    bags: [
      { id: "uk-25kg", label: "25 kg Ready-Mix Concrete", weightKg: 25, yieldM3: 0.0125, unitPrice: 7.2 },
      { id: "uk-20kg", label: "20 kg Fast-Set Postcrete", weightKg: 20, yieldM3: 0.011, unitPrice: 6.8 },
    ],
    defaultBagId: "uk-25kg",
    subBaseLabel: "100 mm MOT Type 1 Sub-Base",
    subBaseThicknessMm: 100,
    rebarLabel: "10 mm Rebar / A142 Mesh Equiv. (6 m)",
    rebarStickLengthMm: 6000,
    rebarSpacingMm: 200,
    formLumberLabel: "47×150 mm Formwork Timber (3.6 m)",
    formBoardLengthMm: 3600,
    defaultPrices: {
      gravelPerTonOrM3: 65, // per metric tonne
      rebarStick: 11,
      formBoard: 12,
    },
  },
  eu: {
    market: "eu",
    readyMixStepM3: 0.5,
    readyMixStepLabel: "0.5 m³",
    shortLoadThresholdM3: 2.0,
    shortLoadLabel: "2.0 m³",
    readyMixPricePerUnit: 155, // per m³
    readyMixUnitLabel: "m³",
    grades: [
      "C20/25 (Standard Slab)",
      "C25/30 (Structural / Frost)",
      "C30/37 (Heavy Duty)",
    ],
    defaultGrade: "C25/30 (Structural / Frost)",
    bags: [
      { id: "eu-25kg", label: "25 kg Concrete Bag", weightKg: 25, yieldM3: 0.0125, unitPrice: 5.5 },
      { id: "eu-40kg", label: "40 kg Heavy Concrete Bag", weightKg: 40, yieldM3: 0.02, unitPrice: 8.2 },
    ],
    defaultBagId: "eu-25kg",
    subBaseLabel: "100 mm Crushed Gravel Sub-Base",
    subBaseThicknessMm: 100,
    rebarLabel: "10 mm B500B Rebar (6 m) @ 200 mm",
    rebarStickLengthMm: 6000,
    rebarSpacingMm: 200,
    formLumberLabel: "50×150 mm Shuttering Timber (4.0 m)",
    formBoardLengthMm: 4000,
    defaultPrices: {
      gravelPerTonOrM3: 48, // per tonne
      rebarStick: 10,
      formBoard: 13,
    },
  },
};

export interface ConcreteCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  shape: ConcreteShape;
  supplyMode: ConcreteSupplyMode;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  diameterMm: number;
  depthMm: number;
  stepCount: number;
  stepRunMm: number;
  stepRiseMm: number;
  landingDepthMm: number;
  quantity: number;
  grade: string;
  bagId: string;
  scenario: ScenarioId;
  includeSubBase: boolean;
  includeRebar: boolean;
  includeFormwork: boolean;
}

export interface ConcreteScenarioSummary {
  id: ScenarioId;
  label: string;
  wastePercent: number;
  volumeM3: number;
  readyMixOrderM3: number;
  orderDisplay: string;
  bagsCount: number;
  totalDryWeightKg: number;
}

export interface ConcreteCalculatorResult {
  input: ConcreteCalculatorInput;
  bagOption: ConcreteBagOption;
  exactVolumeM3: number;
  footprintAreaM2: number;
  scenarios: Record<ScenarioId, ConcreteScenarioSummary>;
  activeScenario: ConcreteScenarioSummary;
  readyMixOrderUnits: number;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

export interface ConcretePreset {
  id: string;
  label: string;
  shape: ConcreteShape;
  supplyMode: ConcreteSupplyMode;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  diameterMm: number;
  depthMm: number;
  stepCount: number;
  stepRunMm: number;
  stepRiseMm: number;
  landingDepthMm: number;
  quantity: number;
}

export const CONCRETE_PRESETS: Record<MarketStandard, ConcretePreset[]> = {
  us: [
    {
      id: "us-patio-12x16",
      label: '12×16 Patio Slab (4")',
      shape: "slab",
      supplyMode: "ready-mix",
      lengthMm: 16 * MM_PER_FOOT,
      widthMm: 12 * MM_PER_FOOT,
      thicknessMm: 4 * MM_PER_INCH,
      diameterMm: 12 * MM_PER_INCH,
      depthMm: 42 * MM_PER_INCH,
      stepCount: 4,
      stepRunMm: 11 * MM_PER_INCH,
      stepRiseMm: 7.5 * MM_PER_INCH,
      landingDepthMm: 36 * MM_PER_INCH,
      quantity: 1,
    },
    {
      id: "us-garage-20x20",
      label: '20×20 Garage Slab (5")',
      shape: "slab",
      supplyMode: "ready-mix",
      lengthMm: 20 * MM_PER_FOOT,
      widthMm: 20 * MM_PER_FOOT,
      thicknessMm: 5 * MM_PER_INCH,
      diameterMm: 12 * MM_PER_INCH,
      depthMm: 42 * MM_PER_INCH,
      stepCount: 4,
      stepRunMm: 11 * MM_PER_INCH,
      stepRiseMm: 7.5 * MM_PER_INCH,
      landingDepthMm: 36 * MM_PER_INCH,
      quantity: 1,
    },
    {
      id: "us-sonotube-6",
      label: '12" Sonotube Piers (×6)',
      shape: "column",
      supplyMode: "bags",
      lengthMm: 12 * MM_PER_FOOT,
      widthMm: 12 * MM_PER_FOOT,
      thicknessMm: 4 * MM_PER_INCH,
      diameterMm: 12 * MM_PER_INCH,
      depthMm: 42 * MM_PER_INCH,
      stepCount: 4,
      stepRunMm: 11 * MM_PER_INCH,
      stepRiseMm: 7.5 * MM_PER_INCH,
      landingDepthMm: 36 * MM_PER_INCH,
      quantity: 6,
    },
    {
      id: "us-steps-4",
      label: "4-Step Entry Porch (4' wide)",
      shape: "steps",
      supplyMode: "bags",
      lengthMm: 4 * MM_PER_FOOT,
      widthMm: 4 * MM_PER_FOOT,
      thicknessMm: 4 * MM_PER_INCH,
      diameterMm: 12 * MM_PER_INCH,
      depthMm: 42 * MM_PER_INCH,
      stepCount: 4,
      stepRunMm: 11 * MM_PER_INCH,
      stepRiseMm: 7.25 * MM_PER_INCH,
      landingDepthMm: 36 * MM_PER_INCH,
      quantity: 1,
    },
  ],
  uk: [
    {
      id: "uk-shed-base",
      label: "4.0×3.0 m Shed Base (100 mm)",
      shape: "slab",
      supplyMode: "ready-mix",
      lengthMm: 4000,
      widthMm: 3000,
      thicknessMm: 100,
      diameterMm: 300,
      depthMm: 900,
      stepCount: 3,
      stepRunMm: 280,
      stepRiseMm: 175,
      landingDepthMm: 900,
      quantity: 1,
    },
    {
      id: "uk-footing",
      label: "10 m Strip Footing (600×250)",
      shape: "footing",
      supplyMode: "ready-mix",
      lengthMm: 10000,
      widthMm: 600,
      thicknessMm: 250,
      diameterMm: 300,
      depthMm: 900,
      stepCount: 3,
      stepRunMm: 280,
      stepRiseMm: 175,
      landingDepthMm: 900,
      quantity: 1,
    },
    {
      id: "uk-posts",
      label: "300 mm Fence/Deck Piers (×8)",
      shape: "column",
      supplyMode: "bags",
      lengthMm: 4000,
      widthMm: 3000,
      thicknessMm: 100,
      diameterMm: 300,
      depthMm: 750,
      stepCount: 3,
      stepRunMm: 280,
      stepRiseMm: 175,
      landingDepthMm: 900,
      quantity: 8,
    },
  ],
  eu: [
    {
      id: "eu-terrace-slab",
      label: "5.0×3.5 m Terrace Slab (120 mm)",
      shape: "slab",
      supplyMode: "ready-mix",
      lengthMm: 5000,
      widthMm: 3500,
      thicknessMm: 120,
      diameterMm: 300,
      depthMm: 1000,
      stepCount: 4,
      stepRunMm: 280,
      stepRiseMm: 175,
      landingDepthMm: 1000,
      quantity: 1,
    },
    {
      id: "eu-piers",
      label: "300 mm Frost Piers (×6)",
      shape: "column",
      supplyMode: "bags",
      lengthMm: 5000,
      widthMm: 3500,
      thicknessMm: 120,
      diameterMm: 300,
      depthMm: 1000,
      stepCount: 4,
      stepRunMm: 280,
      stepRiseMm: 175,
      landingDepthMm: 1000,
      quantity: 6,
    },
    {
      id: "eu-steps",
      label: "4 Concrete Entry Steps (1.2 m)",
      shape: "steps",
      supplyMode: "bags",
      lengthMm: 1200,
      widthMm: 1200,
      thicknessMm: 120,
      diameterMm: 300,
      depthMm: 1000,
      stepCount: 4,
      stepRunMm: 280,
      stepRiseMm: 175,
      landingDepthMm: 900,
      quantity: 1,
    },
  ],
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function unitsRequired(value: number, step: number): number {
  const ratio = value / step;
  // Absorb floating-point noise at an exact boundary, never a fixed volume.
  return Math.max(1, Math.ceil(ratio - 8 * Number.EPSILON * ratio));
}

export function createDefaultConcreteInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): ConcreteCalculatorInput {
  const std = CONCRETE_STANDARDS[marketStandard];
  const preset = CONCRETE_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    shape: preset.shape,
    supplyMode: preset.supplyMode,
    lengthMm: preset.lengthMm,
    widthMm: preset.widthMm,
    thicknessMm: preset.thicknessMm,
    diameterMm: preset.diameterMm,
    depthMm: preset.depthMm,
    stepCount: preset.stepCount,
    stepRunMm: preset.stepRunMm,
    stepRiseMm: preset.stepRiseMm,
    landingDepthMm: preset.landingDepthMm,
    quantity: preset.quantity,
    grade: std.defaultGrade,
    bagId: std.defaultBagId,
    scenario: "recommended",
    includeSubBase: true,
    includeRebar: true,
    includeFormwork: true,
  };
}

export function computeConcrete(raw: ConcreteCalculatorInput): ConcreteCalculatorResult {
  const std = CONCRETE_STANDARDS[raw.marketStandard];
  const bagOption = std.bags.find((b) => b.id === raw.bagId) ?? std.bags[0]!;

  const lengthMm = clamp(raw.lengthMm, 200, 50_000);
  const widthMm = clamp(raw.widthMm, 200, 50_000);
  const thicknessMm = clamp(raw.thicknessMm, 40, 2_000);
  const diameterMm = clamp(raw.diameterMm, 100, 2_000);
  const depthMm = clamp(raw.depthMm, 100, 5_000);
  const stepCount = Math.round(clamp(raw.stepCount, 1, 20));
  const stepRunMm = clamp(raw.stepRunMm, 150, 600);
  const stepRiseMm = clamp(raw.stepRiseMm, 100, 300);
  const landingDepthMm = clamp(raw.landingDepthMm, 0, 3_000);
  const quantity = Math.round(clamp(raw.quantity, 1, 100));

  let exactVolumeM3 = 0;
  let footprintAreaM2 = 0;

  if (raw.shape === "slab" || raw.shape === "footing") {
    footprintAreaM2 = ((lengthMm * widthMm) / 1_000_000) * quantity;
    exactVolumeM3 = ((lengthMm * widthMm * thicknessMm) / 1_000_000_000) * quantity;
  } else if (raw.shape === "column") {
    const rMm = diameterMm / 2;
    footprintAreaM2 = ((Math.PI * rMm * rMm) / 1_000_000) * quantity;
    exactVolumeM3 = ((Math.PI * rMm * rMm * depthMm) / 1_000_000_000) * quantity;
  } else {
    // Stepped concrete stairs: sum_{i=1..N} i * width * run * rise + optional top landing
    const stepsVolMm3 = widthMm * stepRunMm * stepRiseMm * ((stepCount * (stepCount + 1)) / 2);
    const landingVolMm3 = landingDepthMm * widthMm * (stepCount * stepRiseMm);
    exactVolumeM3 = ((stepsVolMm3 + landingVolMm3) / 1_000_000_000) * quantity;
    footprintAreaM2 =
      ((widthMm * (stepCount * stepRunMm + landingDepthMm)) / 1_000_000) * quantity;
  }

  const scenarios = (["tight", "recommended", "safe"] as const).reduce(
    (acc, id) => {
      const meta = SCENARIOS[id];
      const volM3 = exactVolumeM3 * (1 + meta.wastePercent / 100);
      const bagsCount = unitsRequired(volM3, bagOption.yieldM3);
      const orderM3 = unitsRequired(volM3, std.readyMixStepM3) * std.readyMixStepM3;
      acc[id] = {
        id,
        label: meta.label,
        wastePercent: meta.wastePercent,
        volumeM3: volM3,
        readyMixOrderM3: orderM3,
        orderDisplay:
          raw.supplyMode === "bags"
            ? `${bagsCount} bags`
            : formatVolume(orderM3, raw.unitSystem),
        bagsCount,
        totalDryWeightKg: Math.round(bagsCount * bagOption.weightKg),
      };
      return acc;
    },
    {} as Record<ScenarioId, ConcreteScenarioSummary>,
  );

  // Monotonic safeguard
  if (scenarios.recommended.bagsCount < scenarios.tight.bagsCount) {
    scenarios.recommended.bagsCount = scenarios.tight.bagsCount;
  }
  if (scenarios.safe.bagsCount < scenarios.recommended.bagsCount) {
    scenarios.safe.bagsCount = scenarios.recommended.bagsCount;
  }

  const activeScenario = scenarios[raw.scenario];
  const orderVolumeM3 = activeScenario.readyMixOrderM3;
  const readyMixOrderUnits =
    raw.marketStandard === "us"
      ? Math.round(orderVolumeM3 / CUBIC_YARD_M3 * 2) / 2
      : Math.round(orderVolumeM3 * 2) / 2;

  const materials: MaterialLineItem[] = [];

  if (raw.supplyMode === "ready-mix") {
    materials.push({
      id: "concrete-readymix",
      category: "sheets",
      name: `Ready-Mix Concrete (${raw.grade})`,
      subtitle: `Rounded to ${std.readyMixStepLabel} truck increments (${activeScenario.label})`,
      exactQtyLabel: formatVolume(activeScenario.volumeM3, raw.unitSystem),
      purchaseCount: readyMixOrderUnits,
      purchaseUnitLabel: std.readyMixUnitLabel,
      packSizeLabel: `${std.readyMixStepLabel} step`,
      defaultUnitPrice: std.readyMixPricePerUnit,
      affiliateQuery: `ready mix concrete ${raw.grade}`,
    });
  } else {
    materials.push({
      id: "concrete-bags",
      category: "sheets",
      name: `Premix Concrete — ${bagOption.label}`,
      subtitle: `Total dry weight: ${formatWeight(activeScenario.totalDryWeightKg, raw.marketStandard)}`,
      exactQtyLabel: formatVolume(activeScenario.volumeM3, raw.unitSystem),
      purchaseCount: activeScenario.bagsCount,
      purchaseUnitLabel: activeScenario.bagsCount === 1 ? "bag" : "bags",
      packSizeLabel: bagOption.label,
      defaultUnitPrice: bagOption.unitPrice,
      affiliateQuery: `concrete mix ${bagOption.label}`,
    });
  }

  if (raw.includeSubBase && raw.shape !== "column") {
    // Gravel sub-base compacts ~15%, bulk density ~1600 kg/m³
    const gravelM3 = footprintAreaM2 * (std.subBaseThicknessMm / 1000) * 1.15;
    const gravelKg = gravelM3 * 1600;
    const gravelCount =
      raw.marketStandard === "us"
        ? Math.max(0.5, Math.ceil((gravelKg / 907.185) * 2) / 2) // US short tons (0.5t steps)
        : Math.max(0.5, Math.ceil((gravelKg / 1000) * 2) / 2); // Metric tonnes
    materials.push({
      id: "concrete-subbase",
      category: "framing",
      name: std.subBaseLabel,
      subtitle: `Compacted gravel base (${formatVolume(gravelM3, raw.unitSystem)})`,
      exactQtyLabel: formatWeight(gravelKg, raw.marketStandard),
      purchaseCount: gravelCount,
      purchaseUnitLabel: raw.marketStandard === "us" ? "tons" : "tonnes",
      packSizeLabel: "~1,600 kg/m³ compacted",
      defaultUnitPrice: std.defaultPrices.gravelPerTonOrM3,
      affiliateQuery: "crushed gravel base aggregate",
    });
  }

  if (raw.includeRebar && (raw.shape === "slab" || raw.shape === "footing")) {
    let totalRebarMm = 0;
    if (raw.shape === "slab") {
      const barsAlongL = Math.floor(widthMm / std.rebarSpacingMm) + 1;
      const barsAlongW = Math.floor(lengthMm / std.rebarSpacingMm) + 1;
      totalRebarMm = (barsAlongL * lengthMm + barsAlongW * widthMm) * quantity * 1.1; // +10% lap splice
    } else {
      // Footing: 2 continuous longitudinal runs
      totalRebarMm = lengthMm * 2 * quantity * 1.1;
    }
    const sticks = Math.max(1, Math.ceil(totalRebarMm / std.rebarStickLengthMm));
    materials.push({
      id: "concrete-rebar",
      category: "fasteners",
      name: std.rebarLabel,
      subtitle: "Includes 10% lap-splice allowance",
      exactQtyLabel: formatMm(totalRebarMm, raw.unitSystem, { metricUnit: "m" }),
      purchaseCount: sticks,
      purchaseUnitLabel: sticks === 1 ? "bar" : "bars",
      packSizeLabel: formatMm(std.rebarStickLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: std.defaultPrices.rebarStick,
      affiliateQuery: "rebar reinforcement bar",
    });
  }

  if (raw.includeFormwork && (raw.shape === "slab" || raw.shape === "footing")) {
    const perimeterMm = 2 * (lengthMm + widthMm) * quantity;
    const formBoards = Math.max(1, Math.ceil((perimeterMm * 1.05) / std.formBoardLengthMm));
    materials.push({
      id: "concrete-formwork",
      category: "framing",
      name: std.formLumberLabel,
      subtitle: "Perimeter edge forms (+5% cut allowance)",
      exactQtyLabel: formatMm(perimeterMm, raw.unitSystem, { metricUnit: "m" }),
      purchaseCount: formBoards,
      purchaseUnitLabel: formBoards === 1 ? "board" : "boards",
      packSizeLabel: formatMm(std.formBoardLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: std.defaultPrices.formBoard,
      affiliateQuery: "2x6 lumber form board",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Net geometric volume",
      formula:
        raw.shape === "column"
          ? `${quantity} × π × (${formatMm(diameterMm / 2, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })})² × ${formatMm(depthMm, raw.unitSystem)}`
          : raw.shape === "steps"
            ? `${stepCount} steps (${formatMm(stepRunMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} run × ${formatMm(stepRiseMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} rise) × ${formatMm(widthMm, raw.unitSystem)}`
            : `${formatArea(footprintAreaM2, raw.unitSystem)} × ${formatMm(thicknessMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} thick`,
      result: formatVolume(exactVolumeM3, raw.unitSystem),
    },
    {
      step: "2. Apply waste & slump allowance",
      formula: `${formatVolume(exactVolumeM3, raw.unitSystem)} × ${(1 + activeScenario.wastePercent / 100).toFixed(2)} (${activeScenario.label})`,
      result: formatVolume(activeScenario.volumeM3, raw.unitSystem),
    },
    {
      step: raw.supplyMode === "bags" ? "3. Divide by bag yield" : "3. Round to truck delivery increment",
      formula:
        raw.supplyMode === "bags"
          ? `${activeScenario.volumeM3.toFixed(3)} m³ ÷ ${bagOption.yieldM3.toFixed(4)} m³/bag`
          : `Ceil to nearest ${std.readyMixStepLabel}`,
      result: activeScenario.orderDisplay,
    },
  ];

  const warnings: string[] = [];
  if (raw.supplyMode === "ready-mix" && orderVolumeM3 < std.shortLoadThresholdM3) {
    warnings.push(
      `Order is under ${std.shortLoadLabel}: most ready-mix plants charge a short-load fee. Compare bagged mix or bundle another pour.`,
    );
  }
  if (raw.supplyMode === "bags" && activeScenario.bagsCount > 45) {
    warnings.push(
      `${activeScenario.bagsCount} bags (${formatWeight(activeScenario.totalDryWeightKg, raw.marketStandard)}) is heavy hand-mixing. Ordering a ready-mix truck is usually faster and cheaper.`,
    );
  }

  return {
    input: {
      ...raw,
      lengthMm,
      widthMm,
      thicknessMm,
      diameterMm,
      depthMm,
      stepCount,
      stepRunMm,
      stepRiseMm,
      landingDepthMm,
      quantity,
    },
    bagOption,
    exactVolumeM3,
    footprintAreaM2,
    scenarios,
    activeScenario,
    readyMixOrderUnits,
    materials,
    mathProof,
    warnings,
  };
}
