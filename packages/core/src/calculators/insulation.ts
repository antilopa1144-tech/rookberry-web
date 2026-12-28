import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, SCENARIO_LIST, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatMm, MM_PER_FOOT } from "../units/dimension";

export type InsulationApplication =
  | "wall"
  | "attic_floor"
  | "cathedral_ceiling"
  | "crawlspace";

export type InsulationMethod =
  | "batts"
  | "blown_cellulose"
  | "blown_fiberglass"
  | "rigid_foam";

export interface ThermalSpecPreset {
  id: string;
  method: InsulationMethod;
  label: string;
  shortLabel: string;
  rValueUs: number;
  thicknessMm: number;
  packCoverageM2: number;
  packUnitLabel: string;
  packSizeLabel: string;
  defaultPackPrice: number;
  minCavityDepthMm: number;
}

export interface InsulationRoomPreset {
  id: string;
  label: string;
  application: InsulationApplication;
  areaLengthMm: number;
  areaWidthMm: number;
  openingsAreaM2: number;
  cavitySpacingMm: number;
  cavityDepthMm: number;
}

export interface InsulationCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  application: InsulationApplication;
  method: InsulationMethod;
  specId: string;
  packageOverride?: { specId: string; coverageM2: number; unit: "roll" | "bag" };
  areaLengthMm: number;
  areaWidthMm: number;
  openingsAreaM2: number;
  cavitySpacingMm: number;
  cavityDepthMm: number;
  includeVaporBarrier: boolean;
  includeSupplies: boolean;
  scenario: ScenarioId;
  includeAirSealing?: boolean;
  includeBaffles?: boolean;
  includeWireSupports?: boolean;
}

export interface InsulationScenarioSummary {
  id: ScenarioId;
  label: string;
  wastePercent: number;
  requiredAreaM2: number;
  purchasePacks: number;
  purchasedAreaM2: number;
}

export interface InsulationCalculatorResult {
  input: InsulationCalculatorInput;
  spec: ThermalSpecPreset;
  grossAreaM2: number;
  netAreaM2: number;
  framingFactorUsed: number;
  effectiveAreaM2: number;
  rValueUs: number;
  rValueSi: number;
  uValueWm2K: number;
  cavityBayCount: number;
  scenarios: InsulationScenarioSummary[];
  activeScenario: InsulationScenarioSummary;
  materials: MaterialLineItem[];
  warnings: string[];
  mathProof: MathProofStep[];
}

const R_US_PER_RSI = 5.678263;

export const INSULATION_SPECS: Record<MarketStandard, ThermalSpecPreset[]> = {
  us: [
    {
      id: "us-batt-r13",
      method: "batts",
      label: "R-13 Fiberglass Batts (3.5\" · 2x4 Wall)",
      shortLabel: "R-13 · 3-1/2\" Batt",
      rValueUs: 13,
      thicknessMm: 89,
      packCoverageM2: 40 * 0.3048 ** 2, // 40 sq ft
      packUnitLabel: "bag",
      packSizeLabel: "40 sq ft bag",
      defaultPackPrice: 0,
      minCavityDepthMm: 89,
    },
    {
      id: "us-batt-r19",
      method: "batts",
      label: "R-19 Fiberglass Batts (6.25\" · 2x6 / Floor)",
      shortLabel: "R-19 · 6-1/4\" Batt",
      rValueUs: 19,
      thicknessMm: 159,
      packCoverageM2: 49 * 0.3048 ** 2, // 49 sq ft
      packUnitLabel: "bag",
      packSizeLabel: "49 sq ft bag",
      defaultPackPrice: 0,
      minCavityDepthMm: 140,
    },
    {
      id: "us-batt-r30",
      method: "batts",
      label: "R-30 Fiberglass Batts (9.5\" · Attic / Ceiling)",
      shortLabel: "R-30 · 9-1/2\" Batt",
      rValueUs: 30,
      thicknessMm: 241,
      packCoverageM2: 31.25 * 0.3048 ** 2, // 31.25 sq ft
      packUnitLabel: "bag",
      packSizeLabel: "31.25 sq ft bag",
      defaultPackPrice: 0,
      minCavityDepthMm: 235,
    },
    {
      id: "us-blown-cell-r49",
      method: "blown_cellulose",
      label: "R-49 Blown Cellulose (~13.5\" Attic)",
      shortLabel: "R-49 · Cellulose",
      rValueUs: 49,
      thicknessMm: 343,
      packCoverageM2: 18 * 0.3048 ** 2, // ~18 sq ft per 25 lb bag @ R-49
      packUnitLabel: "bag",
      packSizeLabel: "25 lb bag (18 sq ft)",
      defaultPackPrice: 0,
      minCavityDepthMm: 0,
    },
    {
      id: "us-blown-fg-r38",
      method: "blown_fiberglass",
      label: "R-38 Loose-Fill Fiberglass (~13.5\" Attic)",
      shortLabel: "R-38 · Blown Glass",
      rValueUs: 38,
      thicknessMm: 343,
      packCoverageM2: 31 * 0.3048 ** 2, // ~31 sq ft per bag @ R-38
      packUnitLabel: "bag",
      packSizeLabel: "31 sq ft bag",
      defaultPackPrice: 0,
      minCavityDepthMm: 0,
    },
    {
      id: "us-foam-xps-r10",
      method: "rigid_foam",
      label: "R-10 2\" XPS Rigid Foam Board (4×8 ft)",
      shortLabel: "R-10 · 2\" XPS Foam",
      rValueUs: 10,
      thicknessMm: 51,
      packCoverageM2: 32 * 0.3048 ** 2, // 32 sq ft sheet
      packUnitLabel: "board",
      packSizeLabel: "4×8 ft board",
      defaultPackPrice: 0,
      minCavityDepthMm: 51,
    },
  ],
  uk: [
    {
      id: "uk-batt-100",
      method: "batts",
      label: "100 mm Mineral Wool Slab / Roll (U ≈ 0.40)",
      shortLabel: "100 mm · RSI 2.50",
      rValueUs: 14.2,
      thicknessMm: 100,
      packCoverageM2: 6.0,
      packUnitLabel: "pack",
      packSizeLabel: "6.0 m² pack",
      defaultPackPrice: 0,
      minCavityDepthMm: 100,
    },
    {
      id: "uk-batt-150",
      method: "batts",
      label: "150 mm Acoustic / Thermal Mineral Wool (U ≈ 0.27)",
      shortLabel: "150 mm · RSI 3.75",
      rValueUs: 21.3,
      thicknessMm: 150,
      packCoverageM2: 4.32,
      packUnitLabel: "pack",
      packSizeLabel: "4.32 m² pack",
      defaultPackPrice: 0,
      minCavityDepthMm: 145,
    },
    {
      id: "uk-loft-270",
      method: "batts",
      label: "270 mm Loft Insulation Roll (U ≈ 0.15)",
      shortLabel: "270 mm · RSI 6.75",
      rValueUs: 38.3,
      thicknessMm: 270,
      packCoverageM2: 5.5,
      packUnitLabel: "roll",
      packSizeLabel: "5.5 m² combi-roll",
      defaultPackPrice: 0,
      minCavityDepthMm: 0,
    },
    {
      id: "uk-blown-cell",
      method: "blown_cellulose",
      label: "300 mm Blown Cellulose Loft (U ≈ 0.13)",
      shortLabel: "300 mm · Cellulose",
      rValueUs: 42.6,
      thicknessMm: 300,
      packCoverageM2: 2.1,
      packUnitLabel: "bag",
      packSizeLabel: "12.5 kg bag (2.1 m²)",
      defaultPackPrice: 0,
      minCavityDepthMm: 0,
    },
    {
      id: "uk-pir-100",
      method: "rigid_foam",
      label: "100 mm PIR Foil-Faced Board (2400×1200 mm)",
      shortLabel: "100 mm · PIR Board",
      rValueUs: 25.8,
      thicknessMm: 100,
      packCoverageM2: 2.88,
      packUnitLabel: "sheet",
      packSizeLabel: "2.88 m² board",
      defaultPackPrice: 0,
      minCavityDepthMm: 100,
    },
  ],
  eu: [
    {
      id: "eu-mw-100",
      method: "batts",
      label: "100 mm WLG 035 Mineral Wool (U ≈ 0.35)",
      shortLabel: "100 mm · WLG 035",
      rValueUs: 16.2,
      thicknessMm: 100,
      packCoverageM2: 5.4,
      packUnitLabel: "pack",
      packSizeLabel: "5.4 m² pack",
      defaultPackPrice: 0,
      minCavityDepthMm: 100,
    },
    {
      id: "eu-mw-160",
      method: "batts",
      label: "160 mm WLG 035 Rafter / Stud Batt (U ≈ 0.22)",
      shortLabel: "160 mm · WLG 035",
      rValueUs: 26.0,
      thicknessMm: 160,
      packCoverageM2: 3.6,
      packUnitLabel: "pack",
      packSizeLabel: "3.6 m² pack",
      defaultPackPrice: 0,
      minCavityDepthMm: 160,
    },
    {
      id: "eu-mw-240",
      method: "batts",
      label: "240 mm WLG 035 Attic / Ceiling (U ≈ 0.15)",
      shortLabel: "240 mm · WLG 035",
      rValueUs: 38.9,
      thicknessMm: 240,
      packCoverageM2: 2.6,
      packUnitLabel: "pack",
      packSizeLabel: "2.6 m² pack",
      defaultPackPrice: 0,
      minCavityDepthMm: 0,
    },
    {
      id: "eu-cell-300",
      method: "blown_cellulose",
      label: "300 mm Blown Cellulose Flocks (U ≈ 0.13)",
      shortLabel: "300 mm · Cellulose",
      rValueUs: 42.6,
      thicknessMm: 300,
      packCoverageM2: 2.2,
      packUnitLabel: "bag",
      packSizeLabel: "14 kg bag (2.2 m²)",
      defaultPackPrice: 0,
      minCavityDepthMm: 0,
    },
    {
      id: "eu-xps-100",
      method: "rigid_foam",
      label: "100 mm XPS Rigid Foam (1250×600 mm)",
      shortLabel: "100 mm · XPS Board",
      rValueUs: 16.5,
      thicknessMm: 100,
      packCoverageM2: 3.0, // 4 boards/pack
      packUnitLabel: "pack",
      packSizeLabel: "3.0 m² pack (4 pcs)",
      defaultPackPrice: 0,
      minCavityDepthMm: 100,
    },
  ],
};

export const INSULATION_ROOM_PRESETS: Record<MarketStandard, InsulationRoomPreset[]> = {
  us: [
    {
      id: "us-wall-2x6",
      label: "24'×9' Exterior Wall (2x6, 16\" OC)",
      application: "wall",
      areaLengthMm: 24 * MM_PER_FOOT,
      areaWidthMm: 9 * MM_PER_FOOT,
      openingsAreaM2: 2.8,
      cavitySpacingMm: 406.4,
      cavityDepthMm: 140,
    },
    {
      id: "us-attic-900",
      label: "30'×30' Attic Floor (900 sq ft)",
      application: "attic_floor",
      areaLengthMm: 30 * MM_PER_FOOT,
      areaWidthMm: 30 * MM_PER_FOOT,
      openingsAreaM2: 0,
      cavitySpacingMm: 609.6,
      cavityDepthMm: 235,
    },
  ],
  uk: [
    {
      id: "uk-loft-60",
      label: "8.0×7.5 m Loft Floor (60 m²)",
      application: "attic_floor",
      areaLengthMm: 8000,
      areaWidthMm: 7500,
      openingsAreaM2: 0,
      cavitySpacingMm: 600,
      cavityDepthMm: 270,
    },
    {
      id: "uk-wall-4x25",
      label: "6.0×2.5 m Stud Wall (600 mm centres)",
      application: "wall",
      areaLengthMm: 6000,
      areaWidthMm: 2500,
      openingsAreaM2: 2.1,
      cavitySpacingMm: 600,
      cavityDepthMm: 100,
    },
  ],
  eu: [
    {
      id: "eu-roof-10x8",
      label: "10.0×8.0 m Pitched Roof / Ceiling",
      application: "cathedral_ceiling",
      areaLengthMm: 10000,
      areaWidthMm: 8000,
      openingsAreaM2: 0,
      cavitySpacingMm: 625,
      cavityDepthMm: 180,
    },
    {
      id: "eu-wall-8x26",
      label: "8.0×2.6 m Timber Frame Wall",
      application: "wall",
      areaLengthMm: 8000,
      areaWidthMm: 2600,
      openingsAreaM2: 2.4,
      cavitySpacingMm: 625,
      cavityDepthMm: 160,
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

export function createDefaultInsulationInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): InsulationCalculatorInput {
  const room = INSULATION_ROOM_PRESETS[marketStandard][0]!;
  const specs = INSULATION_SPECS[marketStandard];
  const defaultSpec = specs[1] ?? specs[0]!;
  return {
    marketStandard,
    unitSystem,
    application: room.application,
    method: defaultSpec.method,
    specId: defaultSpec.id,
    areaLengthMm: room.areaLengthMm,
    areaWidthMm: room.areaWidthMm,
    openingsAreaM2: room.openingsAreaM2,
    cavitySpacingMm: room.cavitySpacingMm,
    cavityDepthMm: room.cavityDepthMm,
    includeVaporBarrier: room.application === "wall" || room.application === "cathedral_ceiling",
    includeSupplies: true,
    scenario: "recommended",
    includeAirSealing: true,
    includeBaffles: room.application === "attic_floor" || room.application === "cathedral_ceiling",
    includeWireSupports: room.application === "crawlspace",
  };
}

export function computeInsulation(raw: InsulationCalculatorInput): InsulationCalculatorResult {
  const isUs = raw.marketStandard === "us";
  const marketSpecs = INSULATION_SPECS[raw.marketStandard];
  const preset =
    marketSpecs.find((s) => s.id === raw.specId) ??
    marketSpecs.find((s) => s.method === raw.method) ??
    marketSpecs[0]!;

  const pack = raw.packageOverride;
  const spec = pack && pack.specId === preset.id && preset.method !== "rigid_foam" &&
    (pack.unit === "bag" || (pack.unit === "roll" && preset.method === "batts")) &&
    Number.isFinite(pack.coverageM2) && pack.coverageM2 > 0 && pack.coverageM2 <= 1000
    ? { ...preset, packCoverageM2: pack.coverageM2, packUnitLabel: pack.unit,
        packSizeLabel: `${formatArea(pack.coverageM2, raw.unitSystem)} per ${pack.unit}` }
    : preset;
  const areaLengthMm = clamp(raw.areaLengthMm, 600, 120_000);
  const areaWidthMm = clamp(raw.areaWidthMm, 600, 60_000);
  const openingsAreaM2 = raw.application === "wall" ? clamp(raw.openingsAreaM2, 0, (areaLengthMm * areaWidthMm) / 1_000_000) : 0;
  const cavitySpacingMm = clamp(raw.cavitySpacingMm, 300, 1200);
  const cavityDepthMm = clamp(raw.cavityDepthMm, 45, 450);
  const includeAirSealing = raw.includeAirSealing ?? true;
  const includeBaffles =
    raw.includeBaffles ??
    (raw.application === "attic_floor" || raw.application === "cathedral_ceiling");
  const includeWireSupports =
    raw.includeWireSupports ?? raw.application === "crawlspace";

  const grossAreaM2 = (areaLengthMm * areaWidthMm) / 1_000_000;
  const netAreaM2 = Math.max(0, grossAreaM2 - openingsAreaM2);

  // Framing timber reduces open cavity bay area for between-stud batt installs
  const usesFramingDeduction =
    spec.method === "batts" && raw.application !== "attic_floor";
  const framingFactorUsed = usesFramingDeduction
    ? cavitySpacingMm <= 420
      ? 0.14
      : 0.1
    : 0;

  const effectiveAreaM2 = netAreaM2 * (1 - framingFactorUsed);
  const cavityBayCount = Math.max(1, purchaseCeil(areaLengthMm / cavitySpacingMm));

  const rValueUs = spec.rValueUs;
  const rValueSi = round(rValueUs / R_US_PER_RSI, 2);
  const uValueWm2K = round(R_US_PER_RSI / rValueUs, 3);

  const scenarios: InsulationScenarioSummary[] = SCENARIO_LIST.map((meta) => {
    const requiredAreaM2 = effectiveAreaM2 * (1 + meta.wastePercent / 100);
    const purchasePacks = purchaseCeil(requiredAreaM2 / spec.packCoverageM2);
    const purchasedAreaM2 = round(purchasePacks * spec.packCoverageM2, 2);
    return {
      id: meta.id,
      label: meta.label,
      wastePercent: meta.wastePercent,
      requiredAreaM2,
      purchasePacks,
      purchasedAreaM2,
    };
  });

  const activeScenario =
    scenarios.find((s) => s.id === raw.scenario) ?? scenarios[1]!;

  const materials: MaterialLineItem[] = [
    {
      id: "insul-primary",
      category: "sheets",
      name: spec.label,
      subtitle: `${SCENARIOS[raw.scenario].label} · R-${rValueUs} / U=${uValueWm2K} W/m²·K`,
      exactQtyLabel: formatArea(activeScenario.requiredAreaM2, raw.unitSystem),
      purchaseCount: activeScenario.purchasePacks,
      purchaseUnitLabel:
        activeScenario.purchasePacks === 1 ? spec.packUnitLabel : `${spec.packUnitLabel}s`,
      packSizeLabel: spec.packSizeLabel,
      defaultUnitPrice: 0,
      affiliateQuery: spec.label,
    },
  ];

  if (raw.includeVaporBarrier) {
    const barrierRollM2 = isUs ? 46.45 : 50; // 500 sq ft / 50 m2 roll
    const barrierNeedM2 = netAreaM2 * 1.12;
    const barrierRolls = purchaseCeil(barrierNeedM2 / barrierRollM2);
    materials.push({
      id: "insul-vapor",
      category: "finishing",
      name: isUs ? "6-mil Poly Vapor Retarder Sheeting" : "Smart Vapor Control Membrane",
      subtitle: "10% overlap + perimeter sealing",
      exactQtyLabel: formatArea(barrierNeedM2, raw.unitSystem),
      purchaseCount: barrierRolls,
      purchaseUnitLabel: barrierRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "500 sq ft roll" : "50 m² roll",
      defaultUnitPrice: 0,
      affiliateQuery: "vapor barrier membrane insulation roll",
    });
  }

  if (raw.includeSupplies) {
    if (spec.method === "rigid_foam" || raw.includeVaporBarrier) {
      const seamLengthM = netAreaM2 * 1.15;
      const tapeRollM = isUs ? 50.3 : 25;
      const tapeRolls = Math.max(1, purchaseCeil(seamLengthM / tapeRollM));
      materials.push({
        id: "insul-tape",
        category: "fasteners",
        name: "Acrylic Vapor / Seam Sealing Tape",
        subtitle: "Continuous air-barrier joint tape",
        exactQtyLabel: `${round(seamLengthM, 1)} m`,
        purchaseCount: tapeRolls,
        purchaseUnitLabel: tapeRolls === 1 ? "roll" : "rolls",
        packSizeLabel: isUs ? "165' roll" : "25 m roll",
        defaultUnitPrice: 0,
        affiliateQuery: "vapor barrier seam tape construction",
      });
    }

    if (spec.method === "batts" && includeWireSupports) {
      const wireBoxes = Math.max(1, purchaseCeil(cavityBayCount / 25));
      materials.push({
        id: "insul-wires",
        category: "fasteners",
        name: isUs ? "Insulation Support Wires (Tiger Teeth)" : "Batt Retention Clips / Wire Mesh",
        subtitle: `${cavityBayCount} joist bays`,
        exactQtyLabel: `${cavityBayCount * 3} pcs`,
        purchaseCount: wireBoxes,
        purchaseUnitLabel: wireBoxes === 1 ? "box" : "boxes",
        packSizeLabel: "100-pack",
        defaultUnitPrice: 0,
        affiliateQuery: "insulation support wires",
      });
    } else if (spec.method === "batts" || raw.includeVaporBarrier) {
      const stapleBoxes = Math.max(1, purchaseCeil(netAreaM2 / 60));
      materials.push({
        id: "insul-staples",
        category: "fasteners",
        name: isUs ? "T50 Crown Staples (1/2\")" : "Hammer Tacker Staples (10–12 mm)",
        subtitle: "For facing tabs & membrane tacking",
        exactQtyLabel: `${purchaseCeil(netAreaM2 * 18)} pcs`,
        purchaseCount: stapleBoxes,
        purchaseUnitLabel: stapleBoxes === 1 ? "box" : "boxes",
        packSizeLabel: "1,250-pack",
        defaultUnitPrice: 0,
        affiliateQuery: "T50 heavy duty staples insulation",
      });
    }

    if (includeAirSealing) {
      const foamCans = Math.max(1, purchaseCeil(netAreaM2 / 25));
      materials.push({
        id: "insul-air-seal",
        category: "finishing",
        name: isUs
          ? "Expanding Gap Foam & Acoustic Sealant Pack"
          : "Intumescent Gap Foam & Air-Tightness Sealant",
        subtitle: "Seals top/bottom plates, rim joists & wire penetrations",
        exactQtyLabel: `${foamCans} can${foamCans === 1 ? "" : "s"} + caulk`,
        purchaseCount: foamCans,
        purchaseUnitLabel: foamCans === 1 ? "kit" : "kits",
        packSizeLabel: "16 oz / 500 ml + sealant",
        defaultUnitPrice: 0,
        affiliateQuery: "great stuff gap filler insulating foam",
      });
    }

    if (includeBaffles && (raw.application === "attic_floor" || raw.application === "cathedral_ceiling")) {
      const bafflePacks = Math.max(1, purchaseCeil(cavityBayCount / 10));
      materials.push({
        id: "insul-baffles",
        category: "framing",
        name: isUs
          ? "Rafter Vent Chutes / Eave Baffles (10-Pack)"
          : "Eaves Ventilation Baffle Trays (10-Pack)",
        subtitle: `${cavityBayCount} roof rafter bays — preserves soffit airflow`,
        exactQtyLabel: `${cavityBayCount} chutes`,
        purchaseCount: bafflePacks,
        purchaseUnitLabel: bafflePacks === 1 ? "pack" : "packs",
        packSizeLabel: "10 chutes / pack",
        defaultUnitPrice: 0,
        affiliateQuery: "attic insulation rafter vent baffles",
      });
    }
  }

  const warnings: string[] = ["R and U refer only to the insulation layer. Whole-assembly performance depends on framing, gaps and other layers."];
  if (
    raw.application !== "attic_floor" &&
    spec.minCavityDepthMm > 0 &&
    spec.thicknessMm > cavityDepthMm + 12
  ) {
    warnings.push(
      `Selected insulation (${formatMm(spec.thicknessMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}) exceeds ${formatMm(cavityDepthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} cavity depth. Compressing fiberglass lowers effective R-value.`,
    );
  }
  if (
    (spec.method === "blown_cellulose" || spec.method === "blown_fiberglass") &&
    raw.application === "wall"
  ) {
    warnings.push(
      "Dense-pack blown insulation in open wall cavities requires fabric netting or enclosed sheathing.",
    );
  }
  if (raw.application === "attic_floor" && ((isUs && rValueUs < 38) || (!isUs && uValueWm2K > 0.16))) {
    warnings.push(
      "Check the whole roof assembly against local energy requirements for your climate and project type.",
    );
  }

  if (!netAreaM2) { materials.length = 0; warnings.push("Openings reach or exceed the wall area. Check dimensions before ordering."); }
  const mathProof: MathProofStep[] = [
    {
      step: "Net Surface Area",
      formula:
        openingsAreaM2 > 0
          ? `${round(grossAreaM2, 3)} m² gross − ${openingsAreaM2} m² openings`
          : `${round(areaLengthMm / 1000, 2)} m × ${round(areaWidthMm / 1000, 2)} m`,
      result: formatArea(netAreaM2, raw.unitSystem),
    },
    {
      step: "Cavity Fill Area",
      formula: usesFramingDeduction
        ? `${round(netAreaM2, 3)} m² × (1 − ${Math.round(framingFactorUsed * 100)}% framing factor)`
        : "Full coverage (uninterrupted horizontal / rigid layer)",
      result: formatArea(effectiveAreaM2, raw.unitSystem),
    },
    {
      step: "Thermal Performance",
      formula: `R-${rValueUs} (US) / 5.678 = ${rValueSi} m²·K/W`,
      result: `R-${rValueUs} · RSI ${rValueSi} · U=${uValueWm2K} W/m²·K`,
    },
    {
      step: `Packaging (${SCENARIOS[raw.scenario].shortLabel})`,
      formula: `ceil(${round(activeScenario.requiredAreaM2, 4)} m² / ${spec.packCoverageM2} m² per pack)`,
      result: `${activeScenario.purchasePacks} ${activeScenario.purchasePacks === 1 ? spec.packUnitLabel : `${spec.packUnitLabel}s`}`,
    },
  ];

  return {
    input: {
      ...raw,
      method: spec.method,
      specId: spec.id,
      areaLengthMm,
      areaWidthMm,
      openingsAreaM2,
      cavitySpacingMm,
      cavityDepthMm,
      includeAirSealing,
      includeBaffles,
      includeWireSupports,
    },
    spec,
    grossAreaM2,
    netAreaM2,
    framingFactorUsed,
    effectiveAreaM2,
    rValueUs,
    rValueSi,
    uValueWm2K,
    cavityBayCount,
    scenarios,
    activeScenario,
    materials,
    warnings,
    mathProof,
  };
}
