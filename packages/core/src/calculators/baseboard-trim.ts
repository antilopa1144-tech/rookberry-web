import { purchaseCeil } from "../engine/packaging";
import { getTerminology, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import {
  calculateLinearCutLayout,
  type LinearCutLayoutResult,
  type LinearCutPartInput,
} from "../layouts/linear-cut";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatLinear, formatMm, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type TrimProfileType = "baseboard" | "crown" | "quarter-round";
export type TrimRoomShape = "rect" | "l-shape";

export interface BaseboardTrimInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  profileType: TrimProfileType;
  roomShape: TrimRoomShape;
  roomLengthMm: number;
  roomWidthMm: number;
  cutoutLengthMm: number;
  cutoutWidthMm: number;
  doorCount: number;
  doorWidthMm: number;
  doorHeightMm: number;
  includeDoorCasing: boolean;
  extraOutsideCorners: number;
  stockLengthMm: number;
  kerfMm: number;
  scenario: ScenarioId;
  includeShoeMolding?: boolean;
  includeAdhesive?: boolean;
  includeCaulkAndFiller?: boolean;
}

export interface BaseboardTrimPreset {
  id: string;
  label: string;
  profileType: TrimProfileType;
  roomShape: TrimRoomShape;
  roomLengthMm: number;
  roomWidthMm: number;
  cutoutLengthMm: number;
  cutoutWidthMm: number;
  doorCount: number;
  doorWidthMm: number;
  doorHeightMm: number;
  includeDoorCasing: boolean;
}

export interface BaseboardTrimResult {
  input: BaseboardTrimInput;
  grossPerimeterM: number;
  doorDeductionM: number;
  netLinearM: number;
  insideCorners: number;
  outsideCorners: number;
  trimSticks: number;
  cutList: LinearCutLayoutResult;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
}

export const BASEBOARD_STOCK_LENGTHS: Record<
  MarketStandard,
  Array<{ id: string; label: string; lengthMm: number; price: number }>
> = {
  us: [
    { id: "us-8ft", label: '8 ft Stick (96")', lengthMm: 8 * MM_PER_FOOT, price: 0 },
    { id: "us-12ft", label: '12 ft Stick (144")', lengthMm: 12 * MM_PER_FOOT, price: 0 },
    { id: "us-16ft", label: '16 ft Pro Length (192")', lengthMm: 16 * MM_PER_FOOT, price: 0 },
  ],
  uk: [
    { id: "uk-2400", label: "2.4 m Skirting Length", lengthMm: 2400, price: 0 },
    { id: "uk-3000", label: "3.0 m Skirting Length", lengthMm: 3000, price: 0 },
    { id: "uk-4200", label: "4.2 m Pro Length", lengthMm: 4200, price: 0 },
  ],
  eu: [
    { id: "eu-2400", label: "2.40 m Sockelleiste", lengthMm: 2400, price: 0 },
    { id: "eu-2500", label: "2.50 m Standardleiste", lengthMm: 2500, price: 0 },
    { id: "eu-3000", label: "3.00 m Pro-Leiste", lengthMm: 3000, price: 0 },
  ],
};

export const BASEBOARD_PRESETS: Record<MarketStandard, BaseboardTrimPreset[]> = {
  us: [
    {
      id: "us-bedroom-12x14",
      label: "12×14 Bedroom Baseboard",
      profileType: "baseboard",
      roomShape: "rect",
      roomLengthMm: 14 * MM_PER_FOOT,
      roomWidthMm: 12 * MM_PER_FOOT,
      cutoutLengthMm: 0,
      cutoutWidthMm: 0,
      doorCount: 2,
      doorWidthMm: 32 * MM_PER_INCH,
      doorHeightMm: 80 * MM_PER_INCH,
      includeDoorCasing: true,
    },
    {
      id: "us-l-living-crown",
      label: "18×20 L-Shape Crown Molding",
      profileType: "crown",
      roomShape: "l-shape",
      roomLengthMm: 20 * MM_PER_FOOT,
      roomWidthMm: 18 * MM_PER_FOOT,
      cutoutLengthMm: 6 * MM_PER_FOOT,
      cutoutWidthMm: 7 * MM_PER_FOOT,
      doorCount: 2,
      doorWidthMm: 36 * MM_PER_INCH,
      doorHeightMm: 80 * MM_PER_INCH,
      includeDoorCasing: false,
    },
  ],
  uk: [
    {
      id: "uk-lounge-skirting",
      label: "4.5×3.8 m Lounge Skirting",
      profileType: "baseboard",
      roomShape: "rect",
      roomLengthMm: 4500,
      roomWidthMm: 3800,
      cutoutLengthMm: 0,
      cutoutWidthMm: 0,
      doorCount: 2,
      doorWidthMm: 830,
      doorHeightMm: 1981,
      includeDoorCasing: true,
    },
    {
      id: "uk-l-hall-coving",
      label: "L-Shaped Hallway Coving",
      profileType: "crown",
      roomShape: "l-shape",
      roomLengthMm: 5200,
      roomWidthMm: 4000,
      cutoutLengthMm: 2200,
      cutoutWidthMm: 1600,
      doorCount: 3,
      doorWidthMm: 762,
      doorHeightMm: 1981,
      includeDoorCasing: false,
    },
  ],
  eu: [
    {
      id: "eu-wohnzimmer",
      label: "5.2×4.0 m Wohnzimmer",
      profileType: "baseboard",
      roomShape: "rect",
      roomLengthMm: 5200,
      roomWidthMm: 4000,
      cutoutLengthMm: 0,
      cutoutWidthMm: 0,
      doorCount: 2,
      doorWidthMm: 900,
      doorHeightMm: 2000,
      includeDoorCasing: false,
    },
    {
      id: "eu-l-flur",
      label: "L-Flur Sockelleisten",
      profileType: "baseboard",
      roomShape: "l-shape",
      roomLengthMm: 6000,
      roomWidthMm: 4400,
      cutoutLengthMm: 2500,
      cutoutWidthMm: 1800,
      doorCount: 3,
      doorWidthMm: 880,
      doorHeightMm: 2000,
      includeDoorCasing: false,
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

export function createDefaultBaseboardTrimInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = marketStandard === "us" ? "imperial_frac" : "metric",
): BaseboardTrimInput {
  const preset = BASEBOARD_PRESETS[marketStandard][0]!;
  const stock = BASEBOARD_STOCK_LENGTHS[marketStandard][1]!;
  return {
    marketStandard,
    unitSystem,
    profileType: preset.profileType,
    roomShape: preset.roomShape,
    roomLengthMm: preset.roomLengthMm,
    roomWidthMm: preset.roomWidthMm,
    cutoutLengthMm: preset.cutoutLengthMm,
    cutoutWidthMm: preset.cutoutWidthMm,
    doorCount: preset.doorCount,
    doorWidthMm: preset.doorWidthMm,
    doorHeightMm: preset.doorHeightMm,
    includeDoorCasing: preset.includeDoorCasing,
    extraOutsideCorners: 0,
    stockLengthMm: stock.lengthMm,
    kerfMm: marketStandard === "us" ? 3.175 : 3,
    scenario: "recommended",
    includeShoeMolding: false,
    includeAdhesive: true,
    includeCaulkAndFiller: true,
  };
}

function splitWallRunIfLong(
  label: string,
  idPrefix: string,
  runMm: number,
  stockLengthMm: number,
  balanced = false,
): LinearCutPartInput[] {
  if (runMm < 1) return [];
  const chunks = purchaseCeil(runMm / stockLengthMm);
  if (chunks === 1) {
    return [{ id: idPrefix, label, lengthMm: Math.min(runMm, stockLengthMm), quantity: 1 }];
  }
  // An uncut stick has no saw loss. Pack the short ends from multiple walls together.
  const tail = Math.min(stockLengthMm, runMm - (chunks - 1) * stockLengthMm);
  if (balanced || tail < 300) {
    return [{ id: idPrefix, label: `${label} (scarf)`, lengthMm: runMm / chunks, quantity: chunks }];
  }
  return [
    { id: idPrefix, label: `${label} (scarf)`, lengthMm: stockLengthMm, quantity: chunks - 1 },
    { id: `${idPrefix}-end`, label: `${label} (end)`, lengthMm: tail, quantity: 1 },
  ];
}

export function computeBaseboardTrim(raw: BaseboardTrimInput): BaseboardTrimResult {
  const isUs = raw.marketStandard === "us";
  const terms = getTerminology(raw.marketStandard);

  const roomLengthMm = clamp(raw.roomLengthMm, 1000, 30_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 1000, 30_000);
  const cutoutLengthMm =
    raw.roomShape === "l-shape"
      ? clamp(raw.cutoutLengthMm || roomLengthMm * 0.35, 300, Math.max(300, roomLengthMm - 400))
      : 0;
  const cutoutWidthMm =
    raw.roomShape === "l-shape"
      ? clamp(raw.cutoutWidthMm || roomWidthMm * 0.35, 300, Math.max(300, roomWidthMm - 400))
      : 0;

  const doorCount = clamp(Math.round(raw.doorCount), 0, 20);
  const doorWidthMm = clamp(raw.doorWidthMm, 500, 3500);
  const doorHeightMm = clamp(raw.doorHeightMm, 1500, 3200);
  const extraOutsideCorners = clamp(Math.round(raw.extraOutsideCorners), 0, 20);
  const stockLengthMm = clamp(raw.stockLengthMm, 1000, 6500);
  const kerfMm = clamp(raw.kerfMm, 0, 12);
  const includeShoeMolding = raw.includeShoeMolding ?? false;
  const includeAdhesive = raw.includeAdhesive ?? true;
  const includeCaulkAndFiller = raw.includeCaulkAndFiller ?? true;

  // Rectilinear L-shape keeps the same outer perimeter as its bounding box
  const grossPerimeterMm = 2 * (roomLengthMm + roomWidthMm);
  const deductDoors = raw.profileType !== "crown";
  const doorDeductionMm = deductDoors
    ? Math.min(grossPerimeterMm - 600, doorCount * doorWidthMm)
    : 0;
  const netLinearMm = Math.max(500, grossPerimeterMm - doorDeductionMm);

  const insideCorners = raw.roomShape === "l-shape" ? 5 : 4;
  const outsideCorners = (raw.roomShape === "l-shape" ? 1 : 0) + extraOutsideCorners;

  // Build wall-run cut segments for 1D bin packing, distributing doorway deductions across walls
  const rawWalls: Array<{ label: string; lengthMm: number }> =
    raw.roomShape === "l-shape"
      ? [
          { label: "North Wall", lengthMm: roomLengthMm },
          { label: "West Wall", lengthMm: roomWidthMm },
          { label: "South Main", lengthMm: Math.max(200, roomLengthMm - cutoutLengthMm) },
          { label: "East Wing", lengthMm: Math.max(200, roomWidthMm - cutoutWidthMm) },
          { label: "Inner Return L", lengthMm: cutoutLengthMm },
          { label: "Inner Return W", lengthMm: cutoutWidthMm },
        ]
      : [
          { label: "North Wall", lengthMm: roomLengthMm },
          { label: "South Wall", lengthMm: roomLengthMm },
          { label: "East Wall", lengthMm: roomWidthMm },
          { label: "West Wall", lengthMm: roomWidthMm },
        ];

  const segments = rawWalls.map((w) => ({ ...w }));
  if (doorDeductionMm > 0 && segments.length > 0) {
    let remainingDeduct = doorDeductionMm;
    const perDoor = doorCount > 0 ? doorDeductionMm / doorCount : doorDeductionMm;
    // Distribute doors round-robin across walls first
    for (let d = 0; d < doorCount && remainingDeduct > 0.5; d++) {
      const idx = d % segments.length;
      const seg = segments[idx]!;
      const take = Math.min(seg.lengthMm, Math.min(perDoor, remainingDeduct));
      seg.lengthMm = round(seg.lengthMm - take, 2);
      remainingDeduct = round(remainingDeduct - take, 2);
    }
    // Absorb any carry-over deduction from remaining wall lengths
    for (let i = 0; i < segments.length && remainingDeduct > 0.5; i++) {
      const seg = segments[i]!;
      const take = Math.min(seg.lengthMm, remainingDeduct);
      seg.lengthMm = round(seg.lengthMm - take, 2);
      remainingDeduct = round(remainingDeduct - take, 2);
    }
  }

  const pack = (balanced: boolean) => calculateLinearCutLayout({
    stockLengthMm,
    sawKerfMm: kerfMm,
    reusableOffcutMm: isUs ? 304.8 : 300,
    parts: segments.flatMap((seg, idx) =>
      splitWallRunIfLong(seg.label, `wall-${idx + 1}`, seg.lengthMm, stockLengthMm, balanced)),
  });
  const fullFirst = pack(false);
  const equalCuts = segments.some(seg => seg.lengthMm > stockLengthMm) ? pack(true) : fullFirst;
  const cutList = equalCuts.stockCount < fullFirst.stockCount ? equalCuts : fullFirst;

  const wasteFactor = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const stockPrice =
    BASEBOARD_STOCK_LENGTHS[raw.marketStandard].find((s) => Math.abs(s.lengthMm - stockLengthMm) < 5)
      ?.price ?? 18;
  const trimSticks = Math.max(cutList.stockCount, purchaseCeil((netLinearMm * wasteFactor) / stockLengthMm));

  const profileLabel =
    raw.profileType === "crown"
      ? isUs
        ? "Crown Molding"
        : "Ceiling Coving / Crown"
      : raw.profileType === "quarter-round"
        ? "Quarter-Round / Shoe Molding"
        : `${terms.baseboard} Molding`;

  const materials: MaterialLineItem[] = [
    {
      id: "trim-sticks",
      category: "framing",
      name: `${profileLabel} (${formatMm(stockLengthMm, raw.unitSystem, { metricUnit: "m" })} sticks)`,
      subtitle: `${SCENARIOS[raw.scenario].label} · ${cutList.stockCount} exact cut-list sticks`,
      exactQtyLabel: formatLinear(netLinearMm / 1000, raw.unitSystem),
      purchaseCount: trimSticks,
      purchaseUnitLabel: trimSticks === 1 ? "stick" : "sticks",
      packSizeLabel: formatMm(stockLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery:
        raw.profileType === "crown"
          ? "crown molding"
          : isUs
            ? "primed baseboard molding"
            : "skirting board",
    },
  ];

  // Optional door casing trim (2 vertical legs + 1 top header per door)
  if (raw.includeDoorCasing && doorCount > 0 && raw.profileType !== "crown") {
    const casingPerDoorMm = 2 * doorHeightMm + doorWidthMm + 250;
    const totalCasingMm = doorCount * casingPerDoorMm;
    const casingStickMm = isUs ? 7 * MM_PER_FOOT : 2200;
    // Door legs must avoid mid-leg joints -> 2 full leg sticks + shared header pieces
    const casingSticks = Math.max(doorCount * 2, purchaseCeil((totalCasingMm * 1.1) / casingStickMm));
    materials.push({
      id: "trim-door-casing",
      category: "framing",
      name: isUs
        ? `Door Casing Trim (${doorCount} doors)`
        : `Door Architrave Sets (${doorCount} doors)`,
      subtitle: "2 full legs + header per doorway (+10%)",
      exactQtyLabel: formatLinear(totalCasingMm / 1000, raw.unitSystem),
      purchaseCount: casingSticks,
      purchaseUnitLabel: casingSticks === 1 ? "stick" : "sticks",
      packSizeLabel: isUs ? "7 ft casing leg" : "2.2 m architrave",
      defaultUnitPrice: 0,
      affiliateQuery: isUs ? "door casing trim" : "door architrave set",
    });
  }

  // Optional Quarter-Round / Shoe Molding (when profile is baseboard)
  if (includeShoeMolding && raw.profileType === "baseboard") {
    const shoeSticks = Math.max(cutList.stockCount, purchaseCeil((netLinearMm * 1.1) / stockLengthMm));
    materials.push({
      id: "trim-shoe",
      category: "framing",
      name: isUs
        ? `Quarter-Round / Shoe Molding (${formatMm(stockLengthMm, raw.unitSystem)})`
        : `Floor Expansion Scotia / Quadrant (${formatMm(stockLengthMm, raw.unitSystem, { metricUnit: "m" })})`,
      subtitle: "Covers floor-to-baseboard expansion gap (+10%)",
      exactQtyLabel: formatLinear(netLinearMm / 1000, raw.unitSystem),
      purchaseCount: shoeSticks,
      purchaseUnitLabel: shoeSticks === 1 ? "stick" : "sticks",
      packSizeLabel: formatMm(stockLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "quarter round shoe molding trim",
    });
  }

  // Optional construction adhesive
  if (includeAdhesive) {
    const adhesiveTubes = Math.max(1, purchaseCeil(netLinearMm / 1000 / 12));
    materials.push({
      id: "trim-adhesive",
      category: "finishing",
      name: isUs ? "Heavy-Duty Trim & Panel Adhesive (10 oz)" : "Grab Adhesive Cartridge (290 ml)",
      subtitle: "Bonds trim over masonry, metal studs, or uneven plaster",
      exactQtyLabel: formatLinear(netLinearMm / 1000, raw.unitSystem),
      purchaseCount: adhesiveTubes,
      purchaseUnitLabel: adhesiveTubes === 1 ? "tube" : "tubes",
      packSizeLabel: isUs ? "10 oz cartridge" : "290 ml cartridge",
      defaultUnitPrice: 0,
      affiliateQuery: "trim panel construction adhesive",
    });
  }

  if (includeCaulkAndFiller) {
    // Painter's acrylic caulk (1 tube per ~10 m of trim joint)
    const caulkTubes = Math.max(1, purchaseCeil(netLinearMm / 1000 / 10));
    materials.push({
      id: "trim-caulk",
      category: "finishing",
      name: "Paintable Acrylic Latex Caulk + Wood Filler",
      subtitle: "Top wall gap, miter joints & countersunk nail holes",
      exactQtyLabel: `${caulkTubes * 300} ml`,
      purchaseCount: caulkTubes,
      purchaseUnitLabel: caulkTubes === 1 ? "tube" : "tubes",
      packSizeLabel: isUs ? "10.1 oz cartridge" : "300 ml cartridge",
      defaultUnitPrice: 0,
      affiliateQuery: "paintable acrylic latex caulk",
    });
  }

  // Brad nails (18ga 2" / 50 mm, ~1 nail every 400 mm = 2.5/m)
  const nailsNeeded = Math.max(50, purchaseCeil((netLinearMm / 1000) * 3));
  const nailBoxes = Math.max(1, purchaseCeil(nailsNeeded / 500));
  materials.push({
    id: "trim-nails",
    category: "fasteners",
    name: isUs ? '18-Gauge 2" Brad Nails (500/box)' : "18G 50 mm Brad Nails / Pins (500/box)",
    subtitle: `~${nailsNeeded} finish nails into studs & plates`,
    exactQtyLabel: `${nailsNeeded} nails`,
    purchaseCount: nailBoxes,
    purchaseUnitLabel: nailBoxes === 1 ? "box" : "boxes",
    packSizeLabel: "500 brads / box",
    defaultUnitPrice: 0,
    affiliateQuery: "18 gauge 2 inch brad nails",
  });

  const mathProof: MathProofStep[] = [
    {
      step: "1. Gross room perimeter",
      formula:
        raw.roomShape === "l-shape"
          ? `L-shape bounding 2 × (${formatMm(roomLengthMm, raw.unitSystem)} + ${formatMm(roomWidthMm, raw.unitSystem)})`
          : `2 × (${formatMm(roomLengthMm, raw.unitSystem)} + ${formatMm(roomWidthMm, raw.unitSystem)})`,
      result: formatLinear(grossPerimeterMm / 1000, raw.unitSystem),
    },
    {
      step: "2. Net trim run",
      formula: deductDoors
        ? `${formatLinear(grossPerimeterMm / 1000, raw.unitSystem)} - (${doorCount} × ${formatMm(doorWidthMm, raw.unitSystem)} doors)`
        : "Crown molding runs continuously across doorways",
      result: formatLinear(netLinearMm / 1000, raw.unitSystem),
    },
    {
      step: "3. Corner miters & 1D cut optimization",
      formula: `${insideCorners} inside + ${outsideCorners} outside miters across ${formatMm(stockLengthMm, raw.unitSystem)} sticks`,
      result: `${cutList.stockCount} exact cut-list sticks (${cutList.wastePercent}% waste)`,
    },
  ];

  return {
    input: {
      ...raw,
      roomLengthMm,
      roomWidthMm,
      cutoutLengthMm,
      cutoutWidthMm,
      doorCount,
      doorWidthMm,
      doorHeightMm,
      extraOutsideCorners,
      stockLengthMm,
      kerfMm,
      includeShoeMolding,
      includeAdhesive,
      includeCaulkAndFiller,
    },
    grossPerimeterM: grossPerimeterMm / 1000,
    doorDeductionM: doorDeductionMm / 1000,
    netLinearM: netLinearMm / 1000,
    insideCorners,
    outsideCorners,
    trimSticks,
    cutList,
    materials,
    mathProof,
  };
}
