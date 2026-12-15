import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatLinear, formatMm, LINEAR_FT_PER_M, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type StudSize = "2x4" | "2x6";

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
  };
}

export function computeFraming(raw: FramingCalculatorInput): FramingCalculatorResult {
  const isUs = raw.marketStandard === "us";
  const wallLengthMm = clamp(raw.wallLengthMm, 600, 30_000);
  const wallHeightMm = clamp(raw.wallHeightMm, 1200, 5_000);
  const studSpacingMm = clamp(raw.studSpacingMm, 300, 800);

  const plateThicknessMm = 38.1; // 1.5"
  const numPlates = raw.doubleTopPlate ? 3 : 2;
  const studLengthMm = Math.max(600, wallHeightMm - numPlates * plateThicknessMm);

  const stdStudStocksMm = isUs
    ? [8, 10, 12, 14, 16].map((ft) => ft * MM_PER_FOOT)
    : [2400, 3000, 3600, 4200, 4800];
  const matchedStudStockMm = stdStudStocksMm.find((len) => len >= studLengthMm - 0.5) ?? null;
  const stockLenMm = matchedStudStockMm ?? stdStudStocksMm[stdStudStocksMm.length - 1]!;
  const exceedsStudStock = matchedStudStockMm === null;

  const openings = raw.openings.slice(0, 10).map((o) => {
    const offsetMm = clamp(o.offsetMm, 100, Math.max(100, wallLengthMm - 300));
    const widthMm = clamp(o.widthMm, 300, Math.max(300, wallLengthMm - offsetMm - 100));
    const sillHeightMm = o.kind === "door" ? 0 : clamp(o.sillHeightMm, 0, wallHeightMm - 500);
    const heightMm = clamp(o.heightMm, 400, wallHeightMm - sillHeightMm - 250);
    return { ...o, offsetMm, widthMm, heightMm, sillHeightMm };
  });

  // Regular layout stud positions (skipping interior of openings)
  const studPositionsMm: number[] = [0];
  for (let x = studSpacingMm; x < wallLengthMm - 40; x += studSpacingMm) {
    const insideOpening = openings.some((o) => x > o.offsetMm + 20 && x < o.offsetMm + o.widthMm - 20);
    if (!insideOpening) studPositionsMm.push(round(x, 1));
  }
  studPositionsMm.push(round(wallLengthMm - 38.1, 1));

  // Build opening frames
  const openingFrames: FramingOpeningFrame[] = openings.map((o) => {
    const kingLeft = round(o.offsetMm - 38.1, 1);
    const kingRight = round(o.offsetMm + o.widthMm + 38.1, 1);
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

    return {
      ...o,
      kingStudsX: [kingLeft, kingRight],
      jackStudsX: [jackLeft, jackRight],
      headerHeightMm: 235, // doubled 2x10 visual header depth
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

  // Cripples pack roughly 2–3 per full stud stock
  const crippleStock = Math.ceil(crippleStudCount * 0.45);
  const wasteFactor = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const baseStudSticks = fullStudCount + kingStudCount + jackStudCount + crippleStock;
  const totalStudSticks = Math.max(2, Math.ceil(baseStudSticks * wasteFactor));

  const plateLengthTotalMm = wallLengthMm * numPlates;
  const plateStockLenMm = isUs ? 12 * MM_PER_FOOT : 3000;
  const platePieces = Math.max(2, Math.ceil((plateLengthTotalMm * wasteFactor) / plateStockLenMm));

  // Header lumber (2 plies across opening widths + bearing)
  const totalHeaderMm = openingFrames.reduce((sum, f) => sum + (f.widthMm + 150) * 2, 0);
  const maxOpeningSpanMm = openingFrames.reduce((m, f) => Math.max(m, f.widthMm + 150), 0);
  const matchedHeaderStockMm =
    maxOpeningSpanMm > 0
      ? (stdStudStocksMm.find((len) => len >= maxOpeningSpanMm) ?? null)
      : stdStudStocksMm[0]!;
  const exceedsHeaderStock = maxOpeningSpanMm > 0 && matchedHeaderStockMm === null;
  const headerStockLenMm = matchedHeaderStockMm ?? stdStudStocksMm[stdStudStocksMm.length - 1]!;
  const headerBoards =
    totalHeaderMm > 0 && !exceedsHeaderStock
      ? Math.max(1, Math.ceil(totalHeaderMm / headerStockLenMm))
      : 0;
  const exceedsStockLength = exceedsStudStock || exceedsHeaderStock;

  // Board Feet: 2x4 = (2*4)/12 = 0.6667 BF/ft, 2x6 = (2*6)/12 = 1.0 BF/ft
  const bfPerFoot = raw.studSize === "2x6" ? 1.0 : 2 / 3;
  const totalLinearFt =
    (totalStudSticks * (stockLenMm / 1000) + platePieces * (plateStockLenMm / 1000)) * LINEAR_FT_PER_M +
    headerBoards * (headerStockLenMm / MM_PER_FOOT) * 1.66;
  const totalBoardFeet = Math.round(totalLinearFt * bfPerFoot);

  const wallAreaM2 = (wallLengthMm * wallHeightMm) / 1_000_000;
  const sheetAreaM2 = isUs ? 2.9729 : raw.marketStandard === "uk" ? 2.9768 : 3.125; // 4x8 ft vs 1220x2440 vs 1250x2500
  const sheathingSheets = raw.includeSheathing ? Math.max(1, Math.ceil((wallAreaM2 * wasteFactor) / sheetAreaM2)) : 0;

  const warnings: string[] = [];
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
          subtitle: `${fullStudCount} layout + ${kingStudCount} king + ${jackStudCount} jack + ${crippleStudCount} cripples (${SCENARIOS[raw.scenario].label})`,
          exactQtyLabel: `${baseStudSticks} pcs`,
          purchaseCount: totalStudSticks,
          purchaseUnitLabel: totalStudSticks === 1 ? "stud" : "studs",
          packSizeLabel: formatMm(stockLenMm, raw.unitSystem, { metricUnit: "m" }),
          defaultUnitPrice: raw.studSize === "2x6" ? 7.8 : 4.5,
          affiliateQuery: `${raw.studSize} framing lumber stud`,
        },
        {
          id: "frame-plates",
          category: "framing",
          name: `${raw.studSize} Top & Bottom Plates (${formatMm(plateStockLenMm, raw.unitSystem, { metricUnit: "m" })})`,
          subtitle: raw.doubleTopPlate ? "Single bottom + double top plate" : "Single bottom + single top plate",
          exactQtyLabel: formatLinear(plateLengthTotalMm / 1000, raw.unitSystem),
          purchaseCount: platePieces,
          purchaseUnitLabel: platePieces === 1 ? "board" : "boards",
          packSizeLabel: formatMm(plateStockLenMm, raw.unitSystem, { metricUnit: "m" }),
          defaultUnitPrice: raw.studSize === "2x6" ? 11 : 6.8,
          affiliateQuery: `${raw.studSize} framing lumber`,
        },
      ];

  if (!exceedsStockLength && headerBoards > 0) {
    materials.push({
      id: "frame-headers",
      category: "framing",
      name: isUs
        ? `2×10 Structural Header Lumber (${Math.round(headerStockLenMm / MM_PER_FOOT)}')`
        : `47×225 mm C24 Lintel Beam (${(headerStockLenMm / 1000).toFixed(1)} m)`,
      subtitle: `Doubled headers for ${openingFrames.length} opening${openingFrames.length > 1 ? "s" : ""}`,
      exactQtyLabel: formatLinear(totalHeaderMm / 1000, raw.unitSystem),
      purchaseCount: headerBoards,
      purchaseUnitLabel: headerBoards === 1 ? "board" : "boards",
      packSizeLabel: isUs ? `${Math.round(headerStockLenMm / MM_PER_FOOT)} ft` : `${(headerStockLenMm / 1000).toFixed(1)} m`,
      defaultUnitPrice: Math.round(22 * (headerStockLenMm / (isUs ? 8 * MM_PER_FOOT : 2400))),
      affiliateQuery: "2x10 framing lumber",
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
      defaultUnitPrice: 18,
      affiliateQuery: "osb structural sheathing panel",
    });
  }

  const nailsBox = Math.max(1, Math.ceil((totalStudSticks * 6 + sheathingSheets * 40) / 500));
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
      defaultUnitPrice: 24,
      affiliateQuery: "16d framing nails",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Layout & opening framing studs",
      formula: `${fullStudCount} on-center + ${kingStudCount} king + ${jackStudCount} jack + ${crippleStudCount} cripples`,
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
      formula: `${totalLinearFt.toFixed(1)} linear ft (${raw.studSize})`,
      result: `${totalBoardFeet} Board Feet`,
    },
  ];

  return {
    input: { ...raw, wallLengthMm, wallHeightMm, studSpacingMm, openings },
    studLengthMm: round(studLengthMm, 1),
    studStockLenMm: matchedStudStockMm,
    exceedsStockLength,
    platePieces,
    fullStudCount,
    kingStudCount,
    jackStudCount,
    crippleStudCount,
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
