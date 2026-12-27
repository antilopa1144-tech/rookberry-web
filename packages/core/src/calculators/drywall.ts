import { purchaseCeil } from "../engine/packaging";
import {
  getTerminology,
  REGION_PRESETS,
  type MarketStandard,
  type UnitSystem,
} from "../types/region";
import { DRYWALL_STANDARDS, type DrywallSheetPreset } from "../standards/materials";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import { pickOptimalContainers, pickOptimalSinglePack } from "../engine/packaging";
import {
  calculateSheetLayout,
  type SheetLayoutResult,
  type SheetOrientation,
} from "../layouts/sheet-cut";
import { formatArea, formatLiquid, formatLinear, formatMm, MM_PER_FOOT, MM_PER_INCH, SQFT_PER_M2 } from "../units/dimension";

export type DrywallScope = "single-wall" | "room-walls" | "room-and-ceiling" | "partition";
export type DrywallBoardType = "standard" | "moisture" | "fire_x";
export type DrywallFinishLevel = "Q2" | "Q3" | "Q4";

export const DRYWALL_BOARD_TYPES: Record<
  DrywallBoardType,
  { id: DrywallBoardType; label: string; shortLabel: string; badge: string }
> = {
  standard: {
    id: "standard",
    label: "Standard Gypsum Core",
    shortLabel: "Standard",
    badge: "",
  },
  moisture: {
    id: "moisture",
    label: "Moisture & Mold Resistant (Green Board)",
    shortLabel: "Moisture Green",
    badge: "Moisture-Resistant",
  },
  fire_x: {
    id: "fire_x",
    label: 'Fire-Rated Type X (5/8" / 15 mm)',
    shortLabel: "Fire Type X",
    badge: "Fire-Rated Type X",
  },
};

export const DRYWALL_FINISH_LEVELS: Record<
  DrywallFinishLevel,
  { id: DrywallFinishLevel; label: string; mudMultiplier: number; subtitle: string }
> = {
  Q2: {
    id: "Q2",
    label: "Q2 / Level 3 (Tape & Bed)",
    mudMultiplier: 1.0,
    subtitle: "Q2 / Level 3 utility & textured coat",
  },
  Q3: {
    id: "Q3",
    label: "Q3 / Level 4 (Paint-Ready)",
    mudMultiplier: 1.3,
    subtitle: "Q3 / Level 4 feathered 3-coat paint finish",
  },
  Q4: {
    id: "Q4",
    label: "Q4 / Level 5 (Full Skim Coat)",
    mudMultiplier: 1.85,
    subtitle: "Q4 / Level 5 full-surface architectural skim coat",
  },
};

export interface DrywallOpeningInput {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  count: number;
}

export interface DrywallCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  scope: DrywallScope;
  wallLengthMm: number;
  roomWidthMm: number;
  wallHeightMm: number;
  openings: DrywallOpeningInput[];
  sheetPresetId: string;
  studSpacingMm: number;
  studLengthMm: number;
  layers: 1 | 2;
  orientation: SheetOrientation;
  scenario: ScenarioId;
  includeFraming: boolean;
  includeFinishing: boolean;
  boardType?: DrywallBoardType;
  finishLevel?: DrywallFinishLevel;
  outsideCornersCount?: number;
  includeInsulation?: boolean;
}

export interface DrywallScenarioSummary {
  id: ScenarioId;
  label: string;
  wastePercent: number;
  exactSheets: number;
  purchaseSheets: number;
  purchasedAreaM2: number;
  leftoverAreaM2: number;
}

export interface MaterialLineItem {
  id: string;
  category: "sheets" | "framing" | "fasteners" | "finishing";
  name: string;
  subtitle: string;
  exactQtyLabel: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
  packSizeLabel: string;
  /** Zero is a numeric placeholder. Only explicitly entered prices belong in a quote. */
  defaultUnitPrice: number;
  priceEntered?: boolean;
  affiliateQuery: string;
}

export interface MathProofStep {
  step: string;
  formula: string;
  result: string;
}

export interface DrywallCalculatorResult {
  input: DrywallCalculatorInput;
  sheetPreset: DrywallSheetPreset;
  geometry: {
    wallSegmentsMm: number[];
    grossWallAreaM2: number;
    ceilingAreaM2: number;
    openingsAreaM2: number;
    netAreaM2: number;
    totalCoverageAreaM2: number;
    sides: 1 | 2;
  };
  primarySheetLayout: SheetLayoutResult;
  scenarios: Record<ScenarioId, DrywallScenarioSummary>;
  activeScenario: DrywallScenarioSummary;
  boardType: DrywallBoardType;
  finishLevel: DrywallFinishLevel;
  outsideCornersCount: number;
  cornerBeadSticks: number;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round(v: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((v + Number.EPSILON) * f) / f;
}

export interface DrywallRoomPreset {
  id: string;
  label: string;
  scope: DrywallScope;
  wallLengthMm: number;
  roomWidthMm: number;
  wallHeightMm: number;
  openings: DrywallOpeningInput[];
}

export const DRYWALL_ROOM_PRESETS: Record<MarketStandard, DrywallRoomPreset[]> = {
  us: [
    {
      id: "us-bedroom-10x12",
      label: "10×12 Bedroom (8' Ceiling)",
      scope: "room-walls",
      wallLengthMm: 12 * MM_PER_FOOT,
      roomWidthMm: 10 * MM_PER_FOOT,
      wallHeightMm: 8 * MM_PER_FOOT,
      openings: [
        { id: "door-1", label: "Interior Door (36\"×80\")", widthMm: 36 * MM_PER_INCH, heightMm: 80 * MM_PER_INCH, count: 1 },
        { id: "win-1", label: "Standard Window (36\"×48\")", widthMm: 36 * MM_PER_INCH, heightMm: 48 * MM_PER_INCH, count: 1 },
      ],
    },
    {
      id: "us-living-12x16",
      label: "12×16 Living Room + Ceiling",
      scope: "room-and-ceiling",
      wallLengthMm: 16 * MM_PER_FOOT,
      roomWidthMm: 12 * MM_PER_FOOT,
      wallHeightMm: 9 * MM_PER_FOOT,
      openings: [
        { id: "door-1", label: "Entry / Hall Opening", widthMm: 42 * MM_PER_INCH, heightMm: 80 * MM_PER_INCH, count: 1 },
        { id: "win-1", label: "Double Window (60\"×48\")", widthMm: 60 * MM_PER_INCH, heightMm: 48 * MM_PER_INCH, count: 2 },
      ],
    },
    {
      id: "us-bath-5x8",
      label: "5×8 Bathroom",
      scope: "room-walls",
      wallLengthMm: 8 * MM_PER_FOOT,
      roomWidthMm: 5 * MM_PER_FOOT,
      wallHeightMm: 8 * MM_PER_FOOT,
      openings: [
        { id: "door-1", label: "Bathroom Door (30\"×80\")", widthMm: 30 * MM_PER_INCH, heightMm: 80 * MM_PER_INCH, count: 1 },
      ],
    },
    {
      id: "us-single-wall",
      label: "14' Single Feature Wall",
      scope: "single-wall",
      wallLengthMm: 14 * MM_PER_FOOT,
      roomWidthMm: 10 * MM_PER_FOOT,
      wallHeightMm: 8 * MM_PER_FOOT,
      openings: [],
    },
  ],
  uk: [
    {
      id: "uk-bedroom-4x3",
      label: "4.0×3.2 m Bedroom",
      scope: "room-walls",
      wallLengthMm: 4000,
      roomWidthMm: 3200,
      wallHeightMm: 2400,
      openings: [
        { id: "door-1", label: "UK Standard Door (762×1981 mm)", widthMm: 762, heightMm: 1981, count: 1 },
        { id: "win-1", label: "Window (1200×1200 mm)", widthMm: 1200, heightMm: 1200, count: 1 },
      ],
    },
    {
      id: "uk-partition",
      label: "3.6 m Stud Partition (Both Sides)",
      scope: "partition",
      wallLengthMm: 3600,
      roomWidthMm: 3000,
      wallHeightMm: 2400,
      openings: [
        { id: "door-1", label: "Internal Door (838×1981 mm)", widthMm: 838, heightMm: 1981, count: 1 },
      ],
    },
  ],
  eu: [
    {
      id: "eu-room-4x35",
      label: "4.0×3.5 m Room (2.6 m)",
      scope: "room-walls",
      wallLengthMm: 4000,
      roomWidthMm: 3500,
      wallHeightMm: 2600,
      openings: [
        { id: "door-1", label: "Interior Door (900×2100 mm)", widthMm: 900, heightMm: 2100, count: 1 },
        { id: "win-1", label: "Window (1400×1400 mm)", widthMm: 1400, heightMm: 1400, count: 1 },
      ],
    },
    {
      id: "eu-partition",
      label: "4.5 m Metal Stud Partition",
      scope: "partition",
      wallLengthMm: 4500,
      roomWidthMm: 3000,
      wallHeightMm: 2600,
      openings: [],
    },
  ],
};

export function createDefaultDrywallInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): DrywallCalculatorInput {
  const std = DRYWALL_STANDARDS[marketStandard];
  const preset = DRYWALL_ROOM_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    scope: preset.scope,
    wallLengthMm: preset.wallLengthMm,
    roomWidthMm: preset.roomWidthMm,
    wallHeightMm: preset.wallHeightMm,
    openings: preset.openings.map((o) => ({ ...o })),
    sheetPresetId: std.defaultSheetId,
    studSpacingMm: std.defaultStudSpacingMm,
    studLengthMm: std.defaultStudLengthMm,
    layers: 1,
    orientation: "auto",
    scenario: "recommended",
    includeFraming: true,
    includeFinishing: true,
    boardType: "standard",
    finishLevel: "Q3",
    outsideCornersCount: 2,
    includeInsulation: false,
  };
}

export function computeDrywall(raw: DrywallCalculatorInput): DrywallCalculatorResult {
  const std = DRYWALL_STANDARDS[raw.marketStandard];
  const terms = getTerminology(raw.marketStandard);
  const sheetPreset =
    std.sheets.find((s) => s.id === raw.sheetPresetId) ?? std.sheets[0]!;

  const wallLengthMm = clamp(raw.wallLengthMm, 500, 30_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 500, 30_000);
  const wallHeightMm = clamp(raw.wallHeightMm, 1000, 6_000);
  const layers: 1 | 2 = raw.layers === 2 ? 2 : 1;
  const studSpacingMm = clamp(raw.studSpacingMm || std.defaultStudSpacingMm, 250, 1000);
  const studLengthMm = clamp(raw.studLengthMm || std.defaultStudLengthMm, 1800, 5000);
  const boardType: DrywallBoardType = raw.boardType ?? "standard";
  const finishLevel: DrywallFinishLevel = raw.finishLevel ?? "Q3";
  const outsideCornersCount = Math.max(0, Math.min(20, Math.round(raw.outsideCornersCount ?? 2)));
  const includeInsulation = raw.includeInsulation ?? false;
  const boardMeta = DRYWALL_BOARD_TYPES[boardType];
  const finishMeta = DRYWALL_FINISH_LEVELS[finishLevel];

  const wallSegmentsMm =
    raw.scope === "room-walls" || raw.scope === "room-and-ceiling"
      ? [wallLengthMm, roomWidthMm, wallLengthMm, roomWidthMm]
      : [wallLengthMm];

  const sides: 1 | 2 = raw.scope === "partition" ? 2 : 1;
  const perimeterMm = wallSegmentsMm.reduce((sum, s) => sum + s, 0);
  const grossWallAreaM2 =
    ((perimeterMm * wallHeightMm) / 1_000_000) * sides;
  const ceilingAreaM2 =
    raw.scope === "room-and-ceiling"
      ? Math.max(0, (wallLengthMm * roomWidthMm - raw.openings.filter(o => o.id === "rm-l-ceiling-cutout").reduce((a,o) => a + o.widthMm * o.heightMm,0)) / 1_000_000)
      : 0;

  const wallOpenings = raw.openings.filter(o => o.id !== "rm-l-ceiling-cutout");
  const totalOpeningsCount = wallOpenings.reduce(
    (sum, o) => sum + Math.max(0, Math.round(o.count)),
    0,
  );
  const rawOpeningsAreaM2 = wallOpenings.reduce((sum, o) => {
    const count = Math.max(0, Math.round(o.count));
    return sum + ((Math.max(0, o.widthMm) * Math.max(0, o.heightMm)) / 1_000_000) * count * sides;
  }, 0);

  const grossTotalM2 = grossWallAreaM2 + ceilingAreaM2;
  const openingsAreaM2 = Math.min(rawOpeningsAreaM2, grossWallAreaM2);
  const netAreaM2 = Math.max(0, grossTotalM2 - openingsAreaM2);
  const totalCoverageAreaM2 = netAreaM2 * layers;

  // Showcase 2D cut layout for primary wall (and used as exact floor for single-wall w/o openings)
  const primarySheetLayout = calculateSheetLayout({
    surfaceWidthMm: wallLengthMm,
    surfaceHeightMm: wallHeightMm,
    sheetWidthMm: sheetPreset.widthMm,
    sheetLengthMm: sheetPreset.lengthMm,
    orientation: raw.orientation,
    preferredAutoOrientation: std.defaultOrientation,
    stagger: "half",
    layers,
    jointGapMm: 2,
    reservePercent: SCENARIOS[raw.scenario].wastePercent,
  });

  const sheetAreaM2 = (sheetPreset.widthMm * sheetPreset.lengthMm) / 1_000_000;
  const exactSheets = totalCoverageAreaM2 / sheetAreaM2;

  const isSingleSimpleWall =
    raw.scope === "single-wall" && openingsAreaM2 === 0;

  const scenarios = (["tight", "recommended", "safe"] as const).reduce(
    (acc, id) => {
      const meta = SCENARIOS[id];
      const exactWithWaste = exactSheets * (1 + meta.wastePercent / 100);
      let purchaseSheets = purchaseCeil(exactWithWaste);
      if (isSingleSimpleWall && id !== "tight") {
        purchaseSheets = Math.max(purchaseSheets, primarySheetLayout.baseSheets);
      }
      const purchasedAreaM2 = purchaseSheets * sheetAreaM2;
      const leftoverAreaM2 = Math.max(0, purchasedAreaM2 - totalCoverageAreaM2);
      acc[id] = {
        id,
        label: meta.label,
        wastePercent: meta.wastePercent,
        exactSheets: round(exactSheets, 2),
        purchaseSheets,
        purchasedAreaM2: round(purchasedAreaM2, 2),
        leftoverAreaM2: round(leftoverAreaM2, 2),
      };
      return acc;
    },
    {} as Record<ScenarioId, DrywallScenarioSummary>,
  );

  // Enforce strict monotonic ordering: tight <= recommended <= safe
  if (scenarios.recommended.purchaseSheets < scenarios.tight.purchaseSheets) {
    scenarios.recommended.purchaseSheets = scenarios.tight.purchaseSheets;
  }
  if (scenarios.safe.purchaseSheets < scenarios.recommended.purchaseSheets) {
    scenarios.safe.purchaseSheets = scenarios.recommended.purchaseSheets;
  }

  const activeScenario = scenarios[raw.scenario];
  const materials: MaterialLineItem[] = [];

  // Size presets describe ordinary boards. Keep specialty board labels unambiguous.
  const sheetDescription = boardType === "standard" ? sheetPreset.label
    : `${sheetPreset.shortLabel} (${boardType === "fire_x"
        ? (raw.marketStandard === "us" ? '5/8"' : "15 mm")
        : sheetPreset.thicknessLabel})`;
  // 1. Primary Sheets
  materials.push({
    id: "drywall-sheets",
    category: "sheets",
    name: `${terms.drywall}${boardMeta.badge ? ` (${boardMeta.badge})` : ""} ${sheetDescription}`,
    subtitle: `${layers} ${layers === 1 ? "layer" : "layers"}, ${boardMeta.shortLabel} · ${activeScenario.label} waste`,
    exactQtyLabel: `${activeScenario.exactSheets.toFixed(1)} ${terms.sheetUnitPlural}`,
    purchaseCount: activeScenario.purchaseSheets,
    purchaseUnitLabel:
      activeScenario.purchaseSheets === 1 ? terms.sheetUnit : terms.sheetUnitPlural,
    packSizeLabel: sheetPreset.shortLabel,
    defaultUnitPrice: 0,
    affiliateQuery: `${terms.drywall} ${boardMeta.shortLabel} ${sheetPreset.shortLabel}`,
  });

  // 2. Framing (Studs + Tracks/Plates)
  if (raw.includeFraming) {
    const plateMultiplier = raw.marketStandard === "us" ? 3 : 2; // double top + bottom plate in US framing
    const trackLengthMm = perimeterMm * plateMultiplier * 1.05;
    const trackPieces = Math.max(1, purchaseCeil(trackLengthMm / studLengthMm));

    // Calculate studs per wall segment independently (every wall starts & ends with a stud)
    let wallStuds = 0;
    for (const segMm of wallSegmentsMm) {
      wallStuds += purchaseCeil(segMm / studSpacingMm) + 1;
    }
    const openingExtraStuds = totalOpeningsCount * 2; // king + jack framing studs
    const studCount = purchaseCeil((wallStuds + openingExtraStuds) * 1.05);
    const studLenLabel = formatMm(studLengthMm, raw.unitSystem, { metricUnit: "m" });
    const spacingLabel =
      raw.marketStandard === "us"
        ? `${Math.round(studSpacingMm / MM_PER_INCH)}" ${terms.oCenter}`
        : `${Math.round(studSpacingMm)} mm ${terms.oCenter}`;

    materials.push(
      {
        id: "framing-studs",
        category: "framing",
        name: `${terms.studLabel} (${studLenLabel})`,
        subtitle: `Spaced at ${spacingLabel}${openingExtraStuds > 0 ? ` + ${openingExtraStuds} king/jack studs for openings` : ""}`,
        exactQtyLabel: `${wallStuds + openingExtraStuds} pcs`,
        purchaseCount: studCount,
        purchaseUnitLabel: studCount === 1 ? "pc" : "pcs",
        packSizeLabel: studLenLabel,
        defaultUnitPrice: 0,
        affiliateQuery: `${terms.stud} ${studLenLabel}`,
      },
      {
        id: "framing-plates",
        category: "framing",
        name: `${terms.trackLabel} (${studLenLabel})`,
        subtitle:
          raw.marketStandard === "us"
            ? "Double top plate + single bottom plate (+5%)"
            : "Top head track + bottom sole track (+5%)",
        exactQtyLabel: formatLinear(trackLengthMm / 1000, raw.unitSystem),
        purchaseCount: trackPieces,
        purchaseUnitLabel: trackPieces === 1 ? "pc" : "pcs",
        packSizeLabel: studLenLabel,
        defaultUnitPrice: 0,
        affiliateQuery: `${terms.trackLabel} ${studLenLabel}`,
      },
    );
  }

  // 3. Fasteners
  const screwAllowance = 1.05;
  const screwsNeeded = purchaseCeil(totalCoverageAreaM2 * std.screwsPerM2 * screwAllowance);
  const screwRate = raw.unitSystem === "metric"
    ? `${Number(std.screwsPerM2.toFixed(2))} per m²`
    : `${Number((std.screwsPerM2 / SQFT_PER_M2).toFixed(2))} per sq ft`;
  const screwPlan = pickOptimalSinglePack(
    screwsNeeded,
    std.screwBoxOptions.map((o) => ({ size: o.count, label: o.label })),
  );
  materials.push({
    id: "drywall-screws",
    category: "fasteners",
    name: `${terms.drywall} Screws`,
    subtitle: `Estimate at ${screwRate} plus 5% for loss. Check the fastening schedule for your assembly.`,
    exactQtyLabel: `${screwsNeeded.toLocaleString("en-US")} pcs`,
    purchaseCount: screwPlan.count,
    purchaseUnitLabel: screwPlan.count === 1 ? "box" : "boxes",
    packSizeLabel: screwPlan.option.label,
    defaultUnitPrice: 0,
    affiliateQuery: `${terms.drywall} screws ${screwPlan.option.label}`,
  });

  // 4. Finishing (Tape, Joint Compound, Primer)
  if (raw.includeFinishing) {
    const tapeMeters = netAreaM2 * std.tapeMPerM2 * 1.1;
    const tapeRolls = Math.max(1, purchaseCeil(tapeMeters / std.tapeRollM));
    materials.push({
      id: "joint-tape",
      category: "finishing",
      name: terms.tape,
      subtitle: `Covers board seams + inside corners (+10%)`,
      exactQtyLabel: formatLinear(tapeMeters, raw.unitSystem),
      purchaseCount: tapeRolls,
      purchaseUnitLabel: tapeRolls === 1 ? "roll" : "rolls",
      packSizeLabel: std.tapeRollLabel,
      defaultUnitPrice: 0,
      affiliateQuery: `${terms.tape} ${std.tapeRollLabel}`,
    });

    const compoundDemandM2 = netAreaM2 * 1.1 * finishMeta.mudMultiplier;
    const compoundPlan = pickOptimalSinglePack(
      compoundDemandM2,
      std.compoundPacks.map((p) => ({
        size: p.coverageM2,
        label: p.sizeLabel,
        unitPrice: p.unitPrice,
      })),
    );
    materials.push({
      id: "joint-compound",
      category: "finishing",
      name: terms.jointCompound,
      subtitle: `${finishMeta.subtitle} (${finishMeta.mudMultiplier}× skim factor)`,
      exactQtyLabel: formatArea(compoundDemandM2, raw.unitSystem),
      purchaseCount: compoundPlan.count,
      purchaseUnitLabel:
        std.compoundType === "liquid_bucket"
          ? compoundPlan.count === 1
            ? "bucket"
            : "buckets"
          : compoundPlan.count === 1
            ? "bag"
            : "bags",
      packSizeLabel: compoundPlan.option.label,
      defaultUnitPrice: 0,
      affiliateQuery: `${terms.jointCompound} ${compoundPlan.option.label}`,
    });

    if (outsideCornersCount > 0) {
      const beadLenMm = raw.marketStandard === "us" ? 8 * MM_PER_FOOT : 2500;
      const beadSticks = Math.max(1, purchaseCeil((outsideCornersCount * wallHeightMm) / beadLenMm));
      materials.push({
        id: "corner-beads",
        category: "finishing",
        name:
          raw.marketStandard === "us"
            ? 'Paper-Faced / Metal Corner Bead (8\' Stick)'
            : "Galvanized / Paper Angle Bead (2.5 m)",
        subtitle: `${outsideCornersCount} outside corner${outsideCornersCount === 1 ? "" : "s"} @ ${formatMm(wallHeightMm, raw.unitSystem)} height`,
        exactQtyLabel: formatLinear((outsideCornersCount * wallHeightMm) / 1000, raw.unitSystem),
        purchaseCount: beadSticks,
        purchaseUnitLabel: beadSticks === 1 ? "stick" : "sticks",
        packSizeLabel: raw.marketStandard === "us" ? "8 ft" : "2.5 m",
        defaultUnitPrice: 0,
        affiliateQuery: "drywall corner bead",
      });
    }

    const primerLiters = (netAreaM2 / std.primerCoverageM2PerL) * 1.1;
    const primerPlan = pickOptimalContainers(primerLiters, std.primerContainers);
    materials.push({
      id: "drywall-primer",
      category: "finishing",
      name: terms.primer,
      subtitle: `Seals paper & mud before paint (${primerPlan.displayName})`,
      exactQtyLabel: formatLiquid(primerLiters, raw.marketStandard),
      purchaseCount: primerPlan.totalContainers,
      purchaseUnitLabel: primerPlan.totalContainers === 1 ? "container" : "containers",
      packSizeLabel: primerPlan.displayName,
      defaultUnitPrice: 0,
      affiliateQuery: `${terms.primer} ${primerPlan.displayName}`,
    });
  }

  const cornerBeadSticks =
    raw.includeFinishing && outsideCornersCount > 0
      ? Math.max(1, purchaseCeil((outsideCornersCount * wallHeightMm) / (raw.marketStandard === "us" ? 8 * MM_PER_FOOT : 2500)))
      : 0;

  if (includeInsulation && grossWallAreaM2 > openingsAreaM2) {
    const wallOnlyNetAreaM2 = Math.max(0, grossWallAreaM2 - openingsAreaM2) / sides;
    const packAreaM2 = raw.marketStandard === "us" ? 4.46 : 4.5; // 48 sq ft vs 4.5 m2 acoustic pack
    const insulPacks = Math.max(1, purchaseCeil((wallOnlyNetAreaM2 * 1.05) / packAreaM2));
    materials.push({
      id: "acoustic-insulation",
      category: "finishing",
      name: raw.marketStandard === "us" ? "Mineral Wool Acoustic Sound Batts" : "Acoustic Cavity Mineral Wool Slabs",
      subtitle: `Sound attenuation inside stud bays (${formatArea(wallOnlyNetAreaM2, raw.unitSystem)})`,
      exactQtyLabel: formatArea(wallOnlyNetAreaM2, raw.unitSystem),
      purchaseCount: insulPacks,
      purchaseUnitLabel: insulPacks === 1 ? "pack" : "packs",
      packSizeLabel: raw.marketStandard === "us" ? "48 sq ft/bag" : "4.5 m²/pack",
      defaultUnitPrice: 0,
      affiliateQuery: "mineral wool acoustic insulation batts",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Gross surface area",
      formula:
        raw.scope === "room-and-ceiling"
          ? `${formatMm(perimeterMm, raw.unitSystem)} × ${formatMm(wallHeightMm, raw.unitSystem)} + ceiling`
          : `${formatMm(perimeterMm, raw.unitSystem)} × ${formatMm(wallHeightMm, raw.unitSystem)}${sides === 2 ? " × 2 sides" : ""}`,
      result: formatArea(grossTotalM2, raw.unitSystem),
    },
    {
      step: "2. Deduct openings & apply layers",
      formula: `(${formatArea(grossTotalM2, raw.unitSystem)} - ${formatArea(openingsAreaM2, raw.unitSystem)})${layers === 2 ? " × 2 layers" : ""}`,
      result: formatArea(totalCoverageAreaM2, raw.unitSystem),
    },
    {
      step: "3. Divide by sheet coverage & add waste",
      formula: `${exactSheets.toFixed(2)} exact ${terms.sheetUnitPlural} × ${(1 + activeScenario.wastePercent / 100).toFixed(2)} (${activeScenario.label})`,
      result: `${activeScenario.purchaseSheets} ${activeScenario.purchaseSheets === 1 ? terms.sheetUnit : terms.sheetUnitPlural}`,
    },
    {
      step: "4. Estimate screws for all layers",
      formula: `${formatArea(totalCoverageAreaM2, raw.unitSystem)} × ${screwRate} × ${screwAllowance} (5% loss)`,
      result: `${screwsNeeded.toLocaleString("en-US")} screws`,
    },
    {
      step: "5. Finishing grade & board spec",
      formula: `${boardMeta.shortLabel} · ${finishMeta.label} (${finishMeta.mudMultiplier}× compound)`,
      result: raw.includeFinishing ? `${cornerBeadSticks} corner bead${cornerBeadSticks === 1 ? "" : "s"}` : "Unfinished (board only)",
    },
  ];

  const warnings: string[] = [...primarySheetLayout.warnings];
  if (rawOpeningsAreaM2 >= grossWallAreaM2) warnings.push("Opening area reaches the entire wall. Verify dimensions. Only the remaining ceiling can be covered.");
  if (!netAreaM2) materials.length = 0;
  if (layers > 1 && raw.includeFinishing) warnings.push("Finishing covers the exposed layer only. Check any treatment required between layers.");

  if (raw.includeFraming && wallHeightMm > studLengthMm) {
    warnings.push(
      `Wall height (${formatMm(wallHeightMm, raw.unitSystem)}) exceeds selected stud length (${formatMm(studLengthMm, raw.unitSystem)}). Switch to taller framing stock.`,
    );
  }

  return {
    input: {
      ...raw,
      wallLengthMm,
      roomWidthMm,
      wallHeightMm,
      layers,
      studSpacingMm,
      studLengthMm,
      boardType,
      finishLevel,
      outsideCornersCount,
      includeInsulation,
    },
    sheetPreset,
    geometry: {
      wallSegmentsMm,
      grossWallAreaM2: round(grossWallAreaM2, 3),
      ceilingAreaM2: round(ceilingAreaM2, 3),
      openingsAreaM2: round(openingsAreaM2, 3),
      netAreaM2: round(netAreaM2, 3),
      totalCoverageAreaM2: round(totalCoverageAreaM2, 3),
      sides,
    },
    primarySheetLayout,
    scenarios,
    activeScenario,
    boardType,
    finishLevel,
    outsideCornersCount,
    cornerBeadSticks,
    materials,
    mathProof,
    warnings,
  };
}
