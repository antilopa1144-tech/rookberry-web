import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatLinear, formatMm, LINEAR_FT_PER_M, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type StudSize = "2x4" | "2x6";
export type WallType = "exterior" | "interior";

export interface FramingOpeningInput {
  id: string;
  kind: "door" | "window";
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
}

export interface FramingCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  wallLengthMm: number;
  wallHeightMm: number;
  studSize: StudSize;
  studSpacingMm: number;
  doubleTopPlate: boolean;
  openings: FramingOpeningInput[];
  includeSheathing: boolean;
  scenario: ScenarioId;
  wallType?: WallType;
  cornerCount?: 0 | 1 | 2;
  includeBlocking?: boolean;
  includeSillGasket?: boolean;
  includeHousewrap?: boolean;
  includeInsulation?: boolean;
}

export interface FramingOpeningFrame {
  id: string;
  kind: "door" | "window";
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
  kingStudsX: [number, number];
  jackStudsX: [number, number];
  headerHeightMm: number;
  headerSizeLabel: string;
  cripplesAboveX: number[];
  cripplesBelowX: number[];
}

export interface FramingCalculatorResult {
  input: FramingCalculatorInput;
  studLengthMm: number;
  studStockLenMm: number | null;
  exceedsStockLength: boolean;
  platePieces: number;
  fullStudCount: number;
  kingStudCount: number;
  jackStudCount: number;
  crippleStudCount: number;
  cornerStudCount: number;
  blockingPieces: number;
  headerSummaryLabel: string;
  netCavityAreaM2: number;
  baseStudSticks: number;
  totalStudSticks: number;
  totalBoardFeet: number;
  sheathingSheets: number;
  studPositionsMm: number[];
  openingFrames: FramingOpeningFrame[];
  materials: MaterialLineItem[];
  warnings: string[];
  mathProof: MathProofStep[];
}

export interface FramingPreset {
  id: string;
  label: string;
  wallLengthMm: number;
  wallHeightMm: number;
  studSize: StudSize;
  doubleTopPlate: boolean;
  openings: FramingOpeningInput[];
}

export const FRAMING_PRESETS: Record<MarketStandard, FramingPreset[]> = {
  us: [
    {
      id: "us-ext-16",
      label: "16' Exterior 2×6 Wall (Door + Window)",
      wallLengthMm: 16 * MM_PER_FOOT,
      wallHeightMm: 8 * MM_PER_FOOT,
      studSize: "2x6",
      doubleTopPlate: true,
      openings: [
        {
          id: "door-1",
          kind: "door",
          offsetMm: 24 * MM_PER_INCH,
          widthMm: 36 * MM_PER_INCH,
          heightMm: 80 * MM_PER_INCH,
          sillHeightMm: 0,
        },
        {
          id: "win-1",
          kind: "window",
          offsetMm: 100 * MM_PER_INCH,
          widthMm: 48 * MM_PER_INCH,
          heightMm: 48 * MM_PER_INCH,
          sillHeightMm: 32 * MM_PER_INCH,
        },
      ],
    },
    {
      id: "us-int-12",
      label: "12' Interior 2×4 Partition",
      wallLengthMm: 12 * MM_PER_FOOT,
      wallHeightMm: 8 * MM_PER_FOOT,
      studSize: "2x4",
      doubleTopPlate: true,
      openings: [
        {
          id: "door-1",
          kind: "door",
          offsetMm: 18 * MM_PER_INCH,
          widthMm: 32 * MM_PER_INCH,
          heightMm: 80 * MM_PER_INCH,
          sillHeightMm: 0,
        },
      ],
    },
  ],
  uk: [
    {
      id: "uk-part-4m",
      label: "4.0 m Stud Wall (Door + Window)",
      wallLengthMm: 4000,
      wallHeightMm: 2400,
      studSize: "2x4",
      doubleTopPlate: true,
      openings: [
        { id: "door-1", kind: "door", offsetMm: 500, widthMm: 838, heightMm: 1981, sillHeightMm: 0 },
        { id: "win-1", kind: "window", offsetMm: 2100, widthMm: 1200, heightMm: 1100, sillHeightMm: 900 },
      ],
    },
  ],
  eu: [
    {
      id: "eu-wall-45m",
      label: "4.5 m Timber Frame Wall",
      wallLengthMm: 4500,
      wallHeightMm: 2600,
      studSize: "2x6",
      doubleTopPlate: true,
      openings: [
        { id: "door-1", kind: "door", offsetMm: 600, widthMm: 900, heightMm: 2050, sillHeightMm: 0 },
        { id: "win-1", kind: "window", offsetMm: 2200, widthMm: 1400, heightMm: 1200, sillHeightMm: 850 },
      ],
    },
  ],
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round(v: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round((v + Number.EPSILON) * f) / f;
}

export function createDefaultFramingInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): FramingCalculatorInput {
  const preset = FRAMING_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    wallLengthMm: preset.wallLengthMm,
    wallHeightMm: preset.wallHeightMm,
    studSize: preset.studSize,
    studSpacingMm: marketStandard === "us" ? 16 * MM_PER_INCH : 600,
    doubleTopPlate: preset.doubleTopPlate,
    openings: preset.openings.map((o) => ({ ...o })),
    includeSheathing: true,
    scenario: "recommended",
    wallType: "exterior",
    cornerCount: 2,
    includeBlocking: false,
    includeSillGasket: true,
    includeHousewrap: true,
    includeInsulation: true,
  };
}

function sizeHeaderForSpan(widthMm: number, isUs: boolean): { depthMm: number; label: string; unitPriceMultiplier: number } {
  if (widthMm <= 1220) {
    return { depthMm: isUs ? 140 : 150, label: isUs ? "2×6" : "47×150 mm", unitPriceMultiplier: 0.72 };
  }
  if (widthMm <= 1830) {
    return { depthMm: isUs ? 184 : 200, label: isUs ? "2×8" : "47×200 mm", unitPriceMultiplier: 0.86 };
  }
  if (widthMm <= 2440) {
    return { depthMm: isUs ? 235 : 225, label: isUs ? "2×10" : "47×225 mm", unitPriceMultiplier: 1.0 };
  }
  return { depthMm: isUs ? 286 : 250, label: isUs ? "2×12" : "47×250 mm", unitPriceMultiplier: 1.24 };
}

export function computeFraming(raw: FramingCalculatorInput): FramingCalculatorResult {
  const isUs = raw.marketStandard === "us";
  const wallLengthMm = clamp(raw.wallLengthMm, 600, 120_000);
  const wallHeightMm = clamp(raw.wallHeightMm, 1200, 6_000);
  const studSpacingMm = clamp(raw.studSpacingMm, 300, 800);
  const wallType: WallType = raw.wallType ?? "exterior";
  const cornerCount = Math.max(0, Math.min(2, Math.round(raw.cornerCount ?? 2))) as 0 | 1 | 2;
  const includeBlocking = raw.includeBlocking ?? false;
  const includeSillGasket = raw.includeSillGasket ?? (wallType === "exterior");
  const includeHousewrap = raw.includeHousewrap ?? (wallType === "exterior" && raw.includeSheathing);
  const includeInsulation = raw.includeInsulation ?? (wallType === "exterior");

  const plateThicknessMm = isUs ? 38.1 : 45;
  const numPlates = raw.doubleTopPlate ? 3 : 2;
  const studLengthMm = Math.max(600, wallHeightMm - numPlates * plateThicknessMm);

  const stdStudStocksMm = isUs
    ? [8, 10, 12, 14, 16].map((ft) => ft * MM_PER_FOOT)
    : [2400, 3000, 3600, 4200, 4800];
  const matchedStudStockMm = stdStudStocksMm.find((len) => len >= studLengthMm - 1e-9) ?? null;
  const stockLenMm = matchedStudStockMm ?? stdStudStocksMm[stdStudStocksMm.length - 1]!;
  const exceedsStudStock = matchedStudStockMm === null;

  const openings = raw.openings.slice(0, 32).map((o) => {
    const offsetMm = clamp(o.offsetMm, 100, Math.max(100, wallLengthMm - 400));
    const widthMm = clamp(o.widthMm, 300, Math.max(300, wallLengthMm - offsetMm - 100));
    const sillHeightMm = o.kind === "door" ? 0 : clamp(o.sillHeightMm, 0, wallHeightMm - 650);
    const heightMm = clamp(o.heightMm, 400, wallHeightMm - sillHeightMm - 250);
    return { ...o, offsetMm, widthMm, heightMm, sillHeightMm };
  });

  // Regular layout stud positions (skipping interior of openings)
  const studPositionsMm: number[] = [0];
  for (let x = studSpacingMm; x < wallLengthMm - 40; x += studSpacingMm) {
    const insideOpening = openings.some((o) => x > o.offsetMm + 20 && x < o.offsetMm + o.widthMm - 20);
    if (!insideOpening) studPositionsMm.push(round(x, 1));
  }
  studPositionsMm.push(round(wallLengthMm - plateThicknessMm, 1));

  // Build opening frames
  const openingFrames: FramingOpeningFrame[] = openings.map((o) => {
    const kingLeft = round(o.offsetMm - plateThicknessMm, 1);
    const kingRight = round(o.offsetMm + o.widthMm + plateThicknessMm, 1);
    const jackLeft = round(o.offsetMm, 1);
    const jackRight = round(o.offsetMm + o.widthMm, 1);
    const cripplesAboveX: number[] = [];
    const cripplesBelowX: number[] = [];

    for (let x = studSpacingMm; x < wallLengthMm; x += studSpacingMm) {
      if (x > o.offsetMm + 40 && x < o.offsetMm + o.widthMm - 40) {
        cripplesAboveX.push(round(x, 1));
        if (o.kind === "window" && o.sillHeightMm > 150) {
          cripplesBelowX.push(round(x, 1));
        }
      }
    }

    const headerSpec = sizeHeaderForSpan(o.widthMm, isUs);
    return {
      ...o,
      kingStudsX: [kingLeft, kingRight],
      jackStudsX: [jackLeft, jackRight],
      headerHeightMm: headerSpec.depthMm,
      headerSizeLabel: headerSpec.label,
      cripplesAboveX,
      cripplesBelowX,
    };
  });

  const fullStudCount = studPositionsMm.length;
  const kingStudCount = openingFrames.length * 2;
  const jackStudCount = openingFrames.length * 2;
  const crippleStudCount = openingFrames.reduce(
    (sum, f) => sum + f.cripplesAboveX.length + f.cripplesBelowX.length,
    0,
  );
  // 3-stud California corner assemblies add 2 backing studs per corner
  const cornerStudCount = cornerCount * 2;
  const openingsWidthMm = openingFrames.reduce((sum, f) => sum + f.widthMm, 0);
  const blockingLinearMm = includeBlocking ? Math.max(0, wallLengthMm - openingsWidthMm) : 0;
  const blockingPieces = includeBlocking ? Math.max(1, purchaseCeil(blockingLinearMm / stockLenMm)) : 0;

  // Cripples pack roughly 2–3 per full stud stock
  const crippleStock = purchaseCeil(crippleStudCount * 0.45);
  const wasteFactor = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const baseStudSticks = fullStudCount + kingStudCount + jackStudCount + crippleStock + cornerStudCount + blockingPieces;
  const totalStudSticks = Math.max(2, purchaseCeil(baseStudSticks * wasteFactor));

  const plateLengthTotalMm = wallLengthMm * numPlates;
  const plateStockLenMm = isUs ? 12 * MM_PER_FOOT : 3000;
  const platePieces = Math.max(2, purchaseCeil((plateLengthTotalMm * wasteFactor) / plateStockLenMm));

  // Header lumber (2 plies across opening widths + bearing, span-sized)
  const totalHeaderMm = openingFrames.reduce((sum, f) => sum + (f.widthMm + 150) * 2, 0);
  const maxOpeningWidthMm = openingFrames.reduce((m, f) => Math.max(m, f.widthMm), 0);
  const maxOpeningSpanMm = openingFrames.reduce((m, f) => Math.max(m, f.widthMm + 150), 0);
  const maxHeaderSpec = sizeHeaderForSpan(maxOpeningWidthMm, isUs);
  const headerSummaryLabel = openingFrames.length > 0 ? maxHeaderSpec.label : (isUs ? "2×8" : "47×200 mm");
  const matchedHeaderStockMm =
    maxOpeningSpanMm > 0
      ? (stdStudStocksMm.find((len) => len >= maxOpeningSpanMm) ?? null)
      : stdStudStocksMm[0]!;
  const exceedsHeaderStock = maxOpeningSpanMm > 0 && matchedHeaderStockMm === null;
  const headerStockLenMm = matchedHeaderStockMm ?? stdStudStocksMm[stdStudStocksMm.length - 1]!;
  // A two-ply header needs two uninterrupted pieces. Pack cuts with a 3 mm kerf.
  const freeLengths: number[] = [];
  if (!exceedsHeaderStock) {
    const cuts = openingFrames.flatMap(f => [f.widthMm + 150, f.widthMm + 150]).sort((a,b) => b-a);
    for (const length of cuts) {
      const idx = freeLengths.findIndex(free => free >= length);
      if (idx < 0) freeLengths.push(headerStockLenMm - length - 3);
      else freeLengths[idx] = freeLengths[idx]! - length - 3;
    }
  }
  const headerBoards = freeLengths.length;
  const exceedsStockLength = exceedsStudStock || exceedsHeaderStock;

  // Board Feet: 2x4 = (2*4)/12 = 0.6667 BF/ft, 2x6 = (2*6)/12 = 1.0 BF/ft
  const bfPerFoot = isUs ? (raw.studSize === "2x6" ? 1 : 2 / 3)
    : 45 * (raw.studSize === "2x6" ? 145 : 95) / (12 * 25.4 ** 2);
  const headerBfPerFoot = isUs ? Number(maxHeaderSpec.label.split("×")[1]) / 6
    : 47 * maxHeaderSpec.depthMm / (12 * 25.4 ** 2);
  const totalLinearFt =
    (totalStudSticks * (stockLenMm / 1000) + platePieces * (plateStockLenMm / 1000)) * LINEAR_FT_PER_M;
  const headerFeet = headerBoards * headerStockLenMm / MM_PER_FOOT;
  const totalBoardFeet = Math.round(totalLinearFt * bfPerFoot + headerFeet * headerBfPerFoot);

  const wallAreaM2 = (wallLengthMm * wallHeightMm) / 1_000_000;
  const openingsAreaM2 = openingFrames.reduce(
    (sum, f) => sum + (f.widthMm * f.heightMm) / 1_000_000,
    0,
  );
  const netCavityAreaM2 = Math.max(0.2, wallAreaM2 - openingsAreaM2);
  const sheetAreaM2 = isUs ? 2.9729 : raw.marketStandard === "uk" ? 2.9768 : 3.125; // 4x8 ft vs 1220x2440 vs 1250x2500
  const sheathingSheets = raw.includeSheathing ? Math.max(1, purchaseCeil((wallAreaM2 * wasteFactor) / sheetAreaM2)) : 0;

  const warnings: string[] = [];
  if (openingFrames.length) warnings.push("Header sizes and bearing are takeoff allowances. Check loads, species, supports and local structural requirements.");
  const overlaps = openings.some((a,i) => openings.slice(i+1).some(b =>
    Math.max(a.offsetMm,b.offsetMm) < Math.min(a.offsetMm+a.widthMm,b.offsetMm+b.widthMm)));
  if (overlaps) warnings.push("Openings overlap along the wall. Separate their framing zones before ordering.");

  if (exceedsStudStock) {
    warnings.push(
      `Required stud cut length (${round(studLengthMm, 1)} mm) exceeds longest standard single-piece stock (${isUs ? "16 ft" : "4800 mm"}). Specify engineered LVL / steel studs or reduce unsupported wall height.`,
    );
  }
  if (exceedsHeaderStock) {
    warnings.push(
      `Opening header span (${round(maxOpeningSpanMm, 0)} mm) exceeds longest standard sawn header stock (${isUs ? "16 ft" : "4800 mm"}). Specify an engineered LVL or steel beam.`,
    );
  }

  const studLabel = isUs
    ? `${raw.studSize} × ${Math.round(stockLenMm / MM_PER_FOOT)}' Framing Studs`
    : `${raw.studSize === "2x6" ? "45×145 mm" : "45×95 mm"} Timber Studs (${(stockLenMm / 1000).toFixed(1)} m)`;

  const materials: MaterialLineItem[] = exceedsStockLength
    ? []
    : [
        {
          id: "frame-studs",
          category: "framing",
          name: studLabel,
          subtitle: `${fullStudCount} on-center + ${kingStudCount} king + ${jackStudCount} jack + ${crippleStudCount} cripples${cornerStudCount > 0 ? ` + ${cornerStudCount} corner` : ""}${blockingPieces > 0 ? ` + ${blockingPieces} blocking` : ""} (${SCENARIOS[raw.scenario].label})`,
          exactQtyLabel: `${baseStudSticks} pcs`,
          purchaseCount: totalStudSticks,
          purchaseUnitLabel: totalStudSticks === 1 ? "stud" : "studs",
          packSizeLabel: formatMm(stockLenMm, raw.unitSystem, { metricUnit: "m" }),
          defaultUnitPrice: 0,
          affiliateQuery: `${raw.studSize} framing lumber stud`,
        },
        {
          id: "frame-plates",
          category: "framing",
          name: `${isUs ? raw.studSize : raw.studSize === "2x6" ? "45×145 mm" : "45×95 mm"} Top & Bottom Plates (${formatMm(plateStockLenMm, raw.unitSystem, { metricUnit: "m" })})`,
          subtitle: raw.doubleTopPlate ? "Single bottom + double top plate" : "Single bottom + single top plate",
          exactQtyLabel: formatLinear(plateLengthTotalMm / 1000, raw.unitSystem),
          purchaseCount: platePieces,
          purchaseUnitLabel: platePieces === 1 ? "board" : "boards",
          packSizeLabel: formatMm(plateStockLenMm, raw.unitSystem, { metricUnit: "m" }),
          defaultUnitPrice: 0,
          affiliateQuery: `${raw.studSize} framing lumber`,
        },
      ];

  if (!exceedsStockLength && headerBoards > 0) {
    materials.push({
      id: "frame-headers",
      category: "framing",
      name: isUs
        ? `${maxHeaderSpec.label} Structural Header Lumber (${Math.round(headerStockLenMm / MM_PER_FOOT)}')`
        : `${maxHeaderSpec.label} C24 Lintel Beam (${(headerStockLenMm / 1000).toFixed(1)} m)`,
      subtitle: `Doubled span-sized headers for ${openingFrames.length} opening${openingFrames.length > 1 ? "s" : ""}`,
      exactQtyLabel: formatLinear(totalHeaderMm / 1000, raw.unitSystem),
      purchaseCount: headerBoards,
      purchaseUnitLabel: headerBoards === 1 ? "board" : "boards",
      packSizeLabel: isUs ? `${Math.round(headerStockLenMm / MM_PER_FOOT)} ft` : `${(headerStockLenMm / 1000).toFixed(1)} m`,
      defaultUnitPrice: 0,
      affiliateQuery: `${maxHeaderSpec.label} framing lumber`,
    });
  }

  if (!exceedsStockLength && raw.includeSheathing) {
    materials.push({
      id: "frame-sheathing",
      category: "sheets",
      name: isUs ? '7/16" OSB Structural Sheathing (4×8 ft)' : "12 mm Structural OSB3 Board",
      subtitle: `Covers ${formatArea(wallAreaM2, raw.unitSystem)} exterior wall`,
      exactQtyLabel: formatArea(wallAreaM2, raw.unitSystem),
      purchaseCount: sheathingSheets,
      purchaseUnitLabel: sheathingSheets === 1 ? "sheet" : "sheets",
      packSizeLabel: isUs ? "4×8 ft" : "1220×2440 mm",
      defaultUnitPrice: 0,
      affiliateQuery: "osb structural sheathing panel",
    });

    const sheathingNailsCount = sheathingSheets * 40;
    const sheathingNailBoxes = Math.max(1, purchaseCeil(sheathingNailsCount / 500));
    materials.push({
      id: "frame-sheathing-nails",
      category: "fasteners",
      name: isUs ? '2-3/8" (8d) Ring-Shank Sheathing Nails' : "65 mm Galvanized Ring Nails (500-pk)",
      subtitle: `~40 nails/sheet across perimeter & field studs (~${sheathingNailsCount} nails)`,
      exactQtyLabel: `${sheathingNailsCount} nails`,
      purchaseCount: sheathingNailBoxes,
      purchaseUnitLabel: sheathingNailBoxes === 1 ? "box" : "boxes",
      packSizeLabel: "500-ct box",
      defaultUnitPrice: 0,
      affiliateQuery: "8d ring shank sheathing nails",
    });
  }

  const nailsBox = Math.max(1, purchaseCeil((totalStudSticks * 6) / 500));
  if (!exceedsStockLength) {
    materials.push({
      id: "frame-nails",
      category: "fasteners",
      name: isUs ? '3-1/4" (16d) Framing Nails (5 lb Box)' : "90 mm Framing Ring Nails (500-pk)",
      subtitle: "For plates, studs, headers & jack connections",
      exactQtyLabel: `~${totalStudSticks * 6} nails`,
      purchaseCount: nailsBox,
      purchaseUnitLabel: nailsBox === 1 ? "box" : "boxes",
      packSizeLabel: "500-ct box",
      defaultUnitPrice: 0,
      affiliateQuery: "16d framing nails",
    });
  }

  if (!exceedsStockLength && includeSillGasket) {
    const rollMm = isUs ? 50 * MM_PER_FOOT : 15_000;
    const gasketRolls = Math.max(1, purchaseCeil(wallLengthMm / rollMm));
    const anchorBolts = Math.max(2, purchaseCeil(wallLengthMm / 1200) + 1);
    materials.push({
      id: "frame-sill-gasket",
      category: "finishing",
      name: isUs
        ? `Foam Sill Sealer (${raw.studSize === "2x6" ? '5-1/2"' : '3-1/2"'} × 50' Roll) + Anchors`
        : "DPC / Foam Sill Gasket (15 m Roll) + Masonry Anchors",
      subtitle: `Air/moisture break under bottom plate + ~${anchorBolts} slab anchors`,
      exactQtyLabel: formatLinear(wallLengthMm / 1000, raw.unitSystem),
      purchaseCount: gasketRolls,
      purchaseUnitLabel: gasketRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "50 ft roll" : "15 m roll",
      defaultUnitPrice: 0,
      affiliateQuery: "foam sill sealer gasket anchor bolts",
    });
  }

  if (!exceedsStockLength && includeHousewrap && raw.includeSheathing) {
    const wrapAreaM2 = wallAreaM2 * 1.15; // +15% lap seams & window returns
    const rollAreaM2 = isUs ? 83.6 : 75; // 9x100 ft = 900 sq ft vs 1.5x50 m = 75 m2
    const wrapRolls = Math.max(1, purchaseCeil(wrapAreaM2 / rollAreaM2));
    materials.push({
      id: "frame-housewrap",
      category: "finishing",
      name: isUs ? "Breathable WRB Housewrap (9×100' Roll)" : "Breathable Wall Breather Membrane (75 m²)",
      subtitle: "Weather-resistive barrier over OSB (+15% seam lap)",
      exactQtyLabel: formatArea(wrapAreaM2, raw.unitSystem),
      purchaseCount: wrapRolls,
      purchaseUnitLabel: wrapRolls === 1 ? "roll" : "rolls",
      packSizeLabel: isUs ? "900 sq ft" : "75 m²",
      defaultUnitPrice: 0,
      affiliateQuery: "housewrap weather resistive barrier roll",
    });
  }

  if (!exceedsStockLength && includeInsulation) {
    const packAreaM2 = isUs ? 3.716 : 5.0; // 40 sq ft batt bag vs 5.0 m2 EU pack
    const insulAreaM2 = netCavityAreaM2 * 1.05;
    const battPacks = Math.max(1, purchaseCeil(insulAreaM2 / packAreaM2));
    const rLabel = isUs
      ? raw.studSize === "2x6"
        ? "R-19 / R-21 (2×6)"
        : "R-13 / R-15 (2×4)"
      : raw.studSize === "2x6"
        ? "140 mm Thermal"
        : "100 mm Thermal";
    materials.push({
      id: "frame-insulation",
      category: "finishing",
      name: `Cavity Batt Insulation — ${rLabel}`,
      subtitle: `Fits ${formatArea(netCavityAreaM2, raw.unitSystem)} net stud cavities (openings deducted)`,
      exactQtyLabel: formatArea(netCavityAreaM2, raw.unitSystem),
      purchaseCount: battPacks,
      purchaseUnitLabel: battPacks === 1 ? "pack" : "packs",
      packSizeLabel: isUs ? "40 sq ft/bag" : "5.0 m²/pack",
      defaultUnitPrice: 0,
      affiliateQuery: "fiberglass mineral wool stud wall insulation batts",
    });
  }

  if (overlaps) materials.length = 0;
  const mathProof: MathProofStep[] = [
    {
      step: "1. Layout & opening framing studs",
      formula: `${fullStudCount} on-center + ${kingStudCount} king + ${jackStudCount} jack + ${crippleStudCount} cripples${cornerStudCount > 0 ? ` + ${cornerStudCount} corners` : ""}${blockingPieces > 0 ? ` + ${blockingPieces} blocking` : ""}`,
      result: `${totalStudSticks} studs (${SCENARIOS[raw.scenario].label})`,
    },
    {
      step: "2. Stock length match",
      formula: `cut ${round(studLengthMm, 1)} mm <= stock`,
      result: matchedStudStockMm ? formatMm(matchedStudStockMm, raw.unitSystem, { metricUnit: "m" }) : "Exceeds stock table",
    },
    {
      step: "3. Top & bottom plates",
      formula: `${numPlates} × ${formatMm(wallLengthMm, raw.unitSystem)}`,
      result: `${platePieces} boards`,
    },
    {
      step: "4. Total lumber volume",
      formula: `${totalLinearFt.toFixed(1)} ft × ${bfPerFoot.toFixed(3)} BF/ft + ${headerFeet.toFixed(1)} ft × ${headerBfPerFoot.toFixed(3)} BF/ft`,
      result: `${totalBoardFeet} Board Feet`,
    },
    {
      step: "5. Span-sized headers & wall envelope",
      formula: `Headers ${headerSummaryLabel}; net cavity ${formatArea(netCavityAreaM2, raw.unitSystem)}`,
      result: `${sheathingSheets} OSB · ${includeInsulation ? "Insulated" : "Uninsulated"}`,
    },
  ];

  return {
    input: {
      ...raw,
      wallLengthMm,
      wallHeightMm,
      studSpacingMm,
      openings,
      wallType,
      cornerCount,
      includeBlocking,
      includeSillGasket,
      includeHousewrap,
      includeInsulation,
    },
    studLengthMm: round(studLengthMm, 1),
    studStockLenMm: matchedStudStockMm,
    exceedsStockLength,
    platePieces,
    fullStudCount,
    kingStudCount,
    jackStudCount,
    crippleStudCount,
    cornerStudCount,
    blockingPieces,
    headerSummaryLabel,
    netCavityAreaM2: round(netCavityAreaM2, 2),
    baseStudSticks,
    totalStudSticks,
    totalBoardFeet,
    sheathingSheets,
    studPositionsMm,
    openingFrames,
    materials,
    warnings,
    mathProof,
  };
}
