import {
  calculatePanelCutLayout,
  PANEL_STOCK_PRESETS,
  type PanelCutPartInput,
  type PanelCutResult,
} from "../layouts/panel-cut";
import type { EdgeBandingPreset } from "../layouts/workshop-quote";
import type { MaterialLineItem } from "./drywall";
import { purchaseCeil } from "../engine/packaging";
import { encodeShareState } from "../share/codec";
import type { MarketStandard, UnitSystem } from "../types/region";
import { MM_PER_INCH } from "../units/dimension";

export type CabinetStyle = "bookshelf" | "base_cabinet" | "wall_cabinet" | "credenza";
export type CabinetJoinery = "butt" | "dado" | "top_over";
export type CabinetBackStyle = "inset_rabbet" | "overlay" | "none";
export type CabinetHingeStyle = "soft_close" | "standard";

export interface CabinetBoxInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  style: CabinetStyle;
  /** Overall exterior width in mm */
  widthMm: number;
  /** Overall exterior height in mm (including toe kick if enabled) */
  heightMm: number;
  /** Overall exterior box depth in mm (excluding doors) */
  depthMm: number;
  /** Sheet thickness for sides, top, bottom, shelves & doors (e.g. 18 mm or 18.2 mm / 3/4") */
  materialThicknessMm: number;
  /** Joinery method between sides and top/bottom/shelves */
  joinery: CabinetJoinery;
  /** Dado groove depth per side when joinery="dado" (default 6 mm / 1/4") */
  dadoDepthMm: number;
  /** Number of interior adjustable shelves (per bay) */
  shelfCount: number;
  /** Number of vertical center dividers (0 for single bay, 1 for 2 bays, 2 for 3 bays) */
  dividerCount: number;
  /** Toe kick plinth height in mm (0 disables toe kick) */
  toeKickHeightMm: number;
  /** Back panel construction style */
  backStyle: CabinetBackStyle;
  /** Back panel thickness in mm (typically 6 mm / 1/4" ply or HDF) */
  backThicknessMm: number;
  /** Include frameless overlay doors */
  includeDoors: boolean;
  frontMode?: "hinged" | "sliding";
  overlapMm?: number;
  trackDeductionMm?: number;
  /** Total door count when includeDoors is true (1, 2, 3, or 4) */
  doorCount: number;
  /** Gap/reveal between doors and edges in mm (default 3 mm / 1/8") */
  doorRevealMm: number;
  /** Lock grain direction on exterior sides & doors */
  lockGrainOnExterior: boolean;
  /** European 35 mm cup hinge spec when doors are included */
  hingeStyle?: CabinetHingeStyle;
}

export interface CabinetHardwareSummary {
  euroHinges: number;
  hingesPerDoor: number;
  shelfPins: number;
  assemblyScrews: number;
  backPanelFasteners: number;
  doorPulls: number;
  edgeBandingRolls: number;
  edgeBandingRollLengthM: number;
  estimatedHardwareCost: number;
}

export interface CabinetGeneratedPart extends PanelCutPartInput {
  thicknessGroup: "carcass" | "back";
  edgeBanding: EdgeBandingPreset;
  formulaNote: string;
}

export interface CabinetBoxResult {
  input: CabinetBoxInput;
  carcassParts: CabinetGeneratedPart[];
  backParts: CabinetGeneratedPart[];
  allParts: CabinetGeneratedPart[];
  totalCarcassPieces: number;
  totalEdgeBandingMeters: number;
  stockPresetLabel: string;
  carcassNesting: PanelCutResult;
  estimatedCarcassSheetCost: number;
  hardware: CabinetHardwareSummary;
  hardwareMaterials: MaterialLineItem[];
  /** Direct URL into /tools/sheet-cut-optimizer with all carcass parts preloaded */
  sheetOptimizerHref: string;
  backOptimizerHref: string | null;
}

export interface CabinetPreset {
  id: string;
  label: string;
  desc: string;
  patch: Partial<CabinetBoxInput>;
}

export const CABINET_BOX_PRESETS: Record<MarketStandard, CabinetPreset[]> = {
  us: [
    {
      id: "us-bookshelf",
      label: 'Bookshelf 36"×72"×12"',
      desc: "4 shelves, toe kick, rabbet back",
      patch: {
        style: "bookshelf",
        widthMm: 36 * MM_PER_INCH,
        heightMm: 72 * MM_PER_INCH,
        depthMm: 12 * MM_PER_INCH,
        materialThicknessMm: 18.2, // 23/32" actual 3/4" ply
        shelfCount: 4,
        dividerCount: 0,
        toeKickHeightMm: 4 * MM_PER_INCH,
        includeDoors: false,
      },
    },
    {
      id: "us-base-30",
      label: 'Base Cabinet 30"×34.5"×24"',
      desc: "Top stretchers, 1 shelf, 2 frameless doors",
      patch: {
        style: "base_cabinet",
        widthMm: 30 * MM_PER_INCH,
        heightMm: 34.5 * MM_PER_INCH,
        depthMm: 24 * MM_PER_INCH,
        materialThicknessMm: 18.2,
        shelfCount: 1,
        dividerCount: 0,
        toeKickHeightMm: 4 * MM_PER_INCH,
        includeDoors: true,
        doorCount: 2,
      },
    },
    {
      id: "us-wall-36",
      label: 'Wall Upper 36"×30"×12"',
      desc: "2 shelves, 2 doors, no toe kick",
      patch: {
        style: "wall_cabinet",
        widthMm: 36 * MM_PER_INCH,
        heightMm: 30 * MM_PER_INCH,
        depthMm: 12 * MM_PER_INCH,
        materialThicknessMm: 18.2,
        shelfCount: 2,
        dividerCount: 0,
        toeKickHeightMm: 0,
        includeDoors: true,
        doorCount: 2,
      },
    },
    {
      id: "us-credenza",
      label: 'Media Credenza 60"×28"×18"',
      desc: "Center divider, 2 shelves/bay, 3 doors",
      patch: {
        style: "credenza",
        widthMm: 60 * MM_PER_INCH,
        heightMm: 28 * MM_PER_INCH,
        depthMm: 18 * MM_PER_INCH,
        materialThicknessMm: 18.2,
        shelfCount: 1,
        dividerCount: 1,
        toeKickHeightMm: 3.5 * MM_PER_INCH,
        includeDoors: true,
        doorCount: 3,
      },
    },
  ],
  uk: [
    {
      id: "uk-bookshelf",
      label: "Bookcase 900×1800×300 mm",
      desc: "4 shelves, 100 mm plinth, 18 mm birch",
      patch: {
        style: "bookshelf",
        widthMm: 900,
        heightMm: 1800,
        depthMm: 300,
        materialThicknessMm: 18,
        shelfCount: 4,
        dividerCount: 0,
        toeKickHeightMm: 100,
        includeDoors: false,
      },
    },
    {
      id: "uk-base-600",
      label: "Base Unit 600×870×560 mm",
      desc: "150 mm plinth, 1 shelf, 1 door",
      patch: {
        style: "base_cabinet",
        widthMm: 600,
        heightMm: 870,
        depthMm: 560,
        materialThicknessMm: 18,
        shelfCount: 1,
        dividerCount: 0,
        toeKickHeightMm: 150,
        includeDoors: true,
        doorCount: 1,
      },
    },
    {
      id: "uk-wall-800",
      label: "Wall Unit 800×720×300 mm",
      desc: "2 shelves, 2 doors, 18 mm MDF/ply",
      patch: {
        style: "wall_cabinet",
        widthMm: 800,
        heightMm: 720,
        depthMm: 300,
        materialThicknessMm: 18,
        shelfCount: 2,
        dividerCount: 0,
        toeKickHeightMm: 0,
        includeDoors: true,
        doorCount: 2,
      },
    },
    {
      id: "uk-sideboard",
      label: "Sideboard 1500×750×450 mm",
      desc: "1 divider, 2 shelves/bay, 3 doors",
      patch: {
        style: "credenza",
        widthMm: 1500,
        heightMm: 750,
        depthMm: 450,
        materialThicknessMm: 18,
        shelfCount: 1,
        dividerCount: 1,
        toeKickHeightMm: 100,
        includeDoors: true,
        doorCount: 3,
      },
    },
  ],
  eu: [
    {
      id: "eu-bookshelf",
      label: "Regal 900×2000×320 mm",
      desc: "5 shelves, 100 mm plinth, 18 mm board",
      patch: {
        style: "bookshelf",
        widthMm: 900,
        heightMm: 2000,
        depthMm: 320,
        materialThicknessMm: 18,
        shelfCount: 5,
        dividerCount: 0,
        toeKickHeightMm: 100,
        includeDoors: false,
      },
    },
    {
      id: "eu-base-800",
      label: "Unterschrank 800×850×560 mm",
      desc: "100 mm plinth, 1 shelf, 2 doors",
      patch: {
        style: "base_cabinet",
        widthMm: 800,
        heightMm: 850,
        depthMm: 560,
        materialThicknessMm: 18,
        shelfCount: 1,
        dividerCount: 0,
        toeKickHeightMm: 100,
        includeDoors: true,
        doorCount: 2,
      },
    },
    {
      id: "eu-wall-800",
      label: "Oberschrank 800×720×320 mm",
      desc: "2 shelves, 2 doors",
      patch: {
        style: "wall_cabinet",
        widthMm: 800,
        heightMm: 720,
        depthMm: 320,
        materialThicknessMm: 18,
        shelfCount: 2,
        dividerCount: 0,
        toeKickHeightMm: 0,
        includeDoors: true,
        doorCount: 2,
      },
    },
    {
      id: "eu-sideboard",
      label: "Sideboard 1600×780×450 mm",
      desc: "1 divider, 3 doors",
      patch: {
        style: "credenza",
        widthMm: 1600,
        heightMm: 780,
        depthMm: 450,
        materialThicknessMm: 18,
        shelfCount: 1,
        dividerCount: 1,
        toeKickHeightMm: 100,
        includeDoors: true,
        doorCount: 3,
      },
    },
  ],
};

export function createDefaultCabinetBoxInput(
  market: MarketStandard,
  unitSystem?: UnitSystem,
): CabinetBoxInput {
  const units = unitSystem ?? (market === "us" ? "imperial_frac" : "metric");
  const base: CabinetBoxInput = {
    marketStandard: market,
    unitSystem: units,
    style: "bookshelf",
    widthMm: market === "us" ? 36 * MM_PER_INCH : 900,
    heightMm: market === "us" ? 72 * MM_PER_INCH : 1800,
    depthMm: market === "us" ? 12 * MM_PER_INCH : 300,
    materialThicknessMm: market === "us" ? 18.2 : 18,
    joinery: "butt",
    dadoDepthMm: market === "us" ? 6.35 : 6,
    shelfCount: 4,
    dividerCount: 0,
    toeKickHeightMm: market === "us" ? 4 * MM_PER_INCH : 100,
    backStyle: "inset_rabbet",
    backThicknessMm: market === "us" ? 6.35 : 6,
    includeDoors: false,
    doorCount: 2,
    doorRevealMm: market === "us" ? 3.175 : 3,
    lockGrainOnExterior: true,
    hingeStyle: "soft_close",
  };
  return base;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function edgeLengthM(wMm: number, hMm: number, qty: number, preset: EdgeBandingPreset): number {
  if (preset === "none") return 0;
  const longSide = Math.max(wMm, hMm);
  if (preset === "two_long") return (2 * longSide * qty) / 1000;
  return (2 * (wMm + hMm) * qty) / 1000;
}

/** External two-track bypass system with equal leaves. */
export function cabinetFrontGeometry(input: CabinetBoxInput) {
  const sliding = input.includeDoors && input.frontMode === "sliding";
  const reveal = Math.max(1, Math.min(10, input.doorRevealMm));
  const kick = Math.max(0, Math.min(Math.floor(input.heightMm * 0.3), input.toeKickHeightMm));
  const count = !input.includeDoors ? 0 : sliding ? 2 : Math.max(1, Math.min(4, Math.round(input.doorCount)));
  const overlap = sliding ? Math.max(5, Math.min(80, input.overlapMm ?? 25)) : 0;
  const deduction = sliding ? Math.max(0, Math.min(60, input.trackDeductionMm ?? 12)) : 0;
  const span = input.widthMm - 2 * reveal;
  const width = count ? (span + (count - 1) * (sliding ? overlap : -reveal)) / count : 0;
  const height = input.heightMm - kick - 2 * reveal - deduction;
  return { sliding, count, reveal, kick, overlap, deduction, span, width, height, travel: sliding ? span - width : 0 };
}

export function computeCabinetBox(input: CabinetBoxInput): CabinetBoxResult {
  const t = Math.max(9, Math.min(38, input.materialThicknessMm));
  const W = Math.max(250, Math.min(3000, input.widthMm));
  const H = Math.max(250, Math.min(2600, input.heightMm));
  const D = Math.max(150, Math.min(1000, input.depthMm));
  const toeKick = Math.max(0, Math.min(Math.floor(H * 0.3), input.toeKickHeightMm));
  const dado = input.joinery === "dado" ? Math.max(2, Math.min(t * 0.5, input.dadoDepthMm)) : 0;
  const dividers = Math.max(0, Math.min(3, Math.round(input.dividerCount || 0)));
  const shelvesPerBay = Math.max(0, Math.min(10, Math.round(input.shelfCount || 0)));
  const backThick = input.backStyle === "none" ? 0 : Math.max(3, Math.min(19, input.backThicknessMm));
  const reveal = Math.max(1, Math.min(10, input.doorRevealMm));

  // Box height excludes toe kick plinth when cabinet sits on separate kick rails;
  // for full-height sides (bookshelf/credenza/base) sides run full height H, bottom sits at toeKick.
  const isTopOver = input.joinery === "top_over";
  const sideHeight = isTopOver ? H - 2 * t : H;
  const horizontalWidth = isTopOver ? W : W - 2 * t + 2 * dado;

  // Interior depth accounts for inset/rabbet back panel
  const backRecess = input.backStyle === "inset_rabbet" ? backThick : 0;
  const interiorClearDepth = Math.max(80, D - backRecess);

  const carcassParts: CabinetGeneratedPart[] = [];
  const backParts: CabinetGeneratedPart[] = [];

  // 1. Left & Right Side Panels
  carcassParts.push({
    id: "cab-sides",
    label: "Side Panel",
    widthMm: round1(D),
    heightMm: round1(sideHeight),
    quantity: 2,
    canRotate: !input.lockGrainOnExterior,
    thicknessGroup: "carcass",
    edgeBanding: "two_long",
    formulaNote: isTopOver ? "Full depth × (Height − 2×T)" : "Full depth × Full height",
  });

  // 2. Bottom Panel
  carcassParts.push({
    id: "cab-bottom",
    label: "Bottom Panel",
    widthMm: round1(horizontalWidth),
    heightMm: round1(D),
    quantity: 1,
    canRotate: true,
    thicknessGroup: "carcass",
    edgeBanding: "two_long",
    formulaNote: isTopOver
      ? "Full width × Depth"
      : dado > 0
        ? "(Width − 2×T + 2×Dado) × Depth"
        : "(Width − 2×T) × Depth",
  });

  // 3. Top Panel OR Top Stretchers (for Base Cabinets under a countertop)
  if (input.style === "base_cabinet") {
    const stretcherDepth = input.marketStandard === "us" ? 4 * MM_PER_INCH : 100;
    carcassParts.push({
      id: "cab-stretchers",
      label: "Top Stretcher Rail",
      widthMm: round1(W - 2 * t + 2 * dado),
      heightMm: round1(stretcherDepth),
      quantity: 2,
      canRotate: true,
      thicknessGroup: "carcass",
      edgeBanding: "none",
      formulaNote: "Front & rear countertop nailer rails between sides",
    });
  } else {
    carcassParts.push({
      id: "cab-top",
      label: "Top Panel",
      widthMm: round1(horizontalWidth),
      heightMm: round1(D),
      quantity: 1,
      canRotate: !input.lockGrainOnExterior,
      thicknessGroup: "carcass",
      edgeBanding: "two_long",
      formulaNote: isTopOver ? "Full width × Depth" : "Inset between sides",
    });
  }

  // 4. Vertical Center Dividers
  const interiorClearHeight = Math.max(120, H - toeKick - 2 * t);
  if (dividers > 0) {
    const divH = interiorClearHeight + 2 * dado;
    const divD = Math.max(80, interiorClearDepth - 2);
    carcassParts.push({
      id: "cab-dividers",
      label: "Vertical Divider",
      widthMm: round1(divD),
      heightMm: round1(divH),
      quantity: dividers,
      canRotate: true,
      thicknessGroup: "carcass",
      edgeBanding: "two_long",
      formulaNote: "Interior height between bottom & top panels",
    });
  }

  // 5. Adjustable Shelves (divided evenly across bays, 2mm clearance + 12mm front setback)
  const bayCount = dividers + 1;
  const totalShelves = shelvesPerBay * bayCount;
  if (totalShelves > 0) {
    const interiorTotalWidth = Math.max(100, W - 2 * t - dividers * t);
    const bayWidth = interiorTotalWidth / bayCount;
    const shelfWidth = Math.max(60, bayWidth - 2); // 1mm clearance per side for shelf pins
    const shelfDepth = Math.max(80, interiorClearDepth - 12); // 12mm front setback
    carcassParts.push({
      id: "cab-shelves",
      label: "Adjustable Shelf",
      widthMm: round1(shelfWidth),
      heightMm: round1(shelfDepth),
      quantity: totalShelves,
      canRotate: true,
      thicknessGroup: "carcass",
      edgeBanding: "two_long",
      formulaNote: `${bayCount} bay(s) × ${shelvesPerBay} shelf(ves), 2 mm pin clearance & 12 mm setback`,
    });
  }

  // 6. Toe Kick Front & Rear Plinth Rails
  if (toeKick > 0) {
    carcassParts.push({
      id: "cab-toekick",
      label: "Toe Kick Rail",
      widthMm: round1(W - 2 * t),
      heightMm: round1(toeKick),
      quantity: 2,
      canRotate: true,
      thicknessGroup: "carcass",
      edgeBanding: "none",
      formulaNote: "Front & rear kick rails beneath bottom panel",
    });
  }

  const front = cabinetFrontGeometry({ ...input, widthMm: W, heightMm: H });
  if (input.includeDoors) {
    const { count: doors, width: doorW, height: doorH } = front;
    carcassParts.push({
      id: "cab-doors",
      label: front.sliding ? "Bypass Door" : "Overlay Door",
      widthMm: round1(doorW),
      heightMm: round1(doorH),
      quantity: doors,
      canRotate: !input.lockGrainOnExterior,
      thicknessGroup: "carcass",
      edgeBanding: "all_four",
      formulaNote: front.sliding ? `(${front.span} + ${front.overlap}) / 2 mm, track deduction ${front.deduction} mm` : `${doors} frameless overlay door(s) with ${round1(reveal)} mm reveals`,
    });
  }

  // 8. Back Panel (separate thin sheet group: 1/4" or 6 mm ply/HDF)
  if (input.backStyle !== "none") {
    const rabbetOverlap = input.backStyle === "inset_rabbet" ? 10 : 0;
    const backW =
      input.backStyle === "overlay"
        ? W - 2
        : W - 2 * t + rabbetOverlap;
    const backH =
      input.backStyle === "overlay"
        ? H - toeKick - 2
        : H - toeKick - 2 * t + rabbetOverlap;
    backParts.push({
      id: "cab-back",
      label: input.backStyle === "inset_rabbet" ? "Back Panel (Rabbet)" : "Back Panel (Overlay)",
      widthMm: round1(Math.max(100, backW)),
      heightMm: round1(Math.max(100, backH)),
      quantity: 1,
      canRotate: true,
      thicknessGroup: "back",
      edgeBanding: "none",
      formulaNote: `${round1(backThick)} mm back sheet (${input.backStyle === "inset_rabbet" ? "sits in 5 mm side rabbets" : "nailed flush to rear"})`,
    });
  }

  const allParts = [...carcassParts, ...backParts];
  const totalCarcassPieces = carcassParts.reduce((sum, p) => sum + p.quantity, 0);
  const totalEdgeBandingMeters = carcassParts.reduce(
    (sum, p) => sum + edgeLengthM(p.widthMm, p.heightMm, p.quantity, p.edgeBanding), 0,
  );

  // Live 2D sheet nesting preview on the market's default full sheet
  const stockPreset = PANEL_STOCK_PRESETS[input.marketStandard][0]!;
  const carcassNesting = calculatePanelCutLayout({
    stockWidthMm: stockPreset.widthMm,
    stockHeightMm: stockPreset.heightMm,
    kerfMm: stockPreset.kerfMm,
    edgeTrimMm: 0,
    minReusableOffcutMm: stockPreset.minReusableOffcutMm,
    allowRotation: true,
    parts: carcassParts.map((p) => ({
      id: p.id,
      label: p.label,
      widthMm: p.widthMm,
      heightMm: p.heightMm,
      quantity: p.quantity,
      canRotate: p.canRotate,
    })),
  });

  const sheetOptimizerHref = optimizerHref(input.marketStandard, carcassParts);
  const backOptimizerHref = backParts.length ? optimizerHref(input.marketStandard, backParts) : null;

  const hingeStyle: CabinetHingeStyle = input.hingeStyle ?? "soft_close";
  const doorsCount = front.count;
  const hingesPerDoor = !doorsCount || front.sliding ? 0 : front.height <= 1000 ? 2 : front.height <= 1600 ? 3 : 4;
  const euroHinges = hingesPerDoor * doorsCount;
  const shelfPins = totalShelves * 4;
  const assemblyJoints = 4 + dividers * 2 + (toeKick > 0 ? 4 : 0);
  const assemblyScrews = assemblyJoints * 3;
  const backPanelFasteners =
    input.backStyle === "none" ? 0 : Math.max(12, purchaseCeil((2 * (W + H)) / 180));
  const doorPulls = doorsCount;
  const edgeBandingRollLengthM = input.marketStandard === "us" ? 7.62 : 10;
  const edgeBandingRolls =
    totalEdgeBandingMeters > 0
      ? Math.max(1, purchaseCeil((totalEdgeBandingMeters * 1.15) / edgeBandingRollLengthM))
      : 0;

  const hardwareMaterials: MaterialLineItem[] = [];
  if (edgeBandingRolls > 0) {
    hardwareMaterials.push({
      id: "cab-edge-banding",
      category: "finishing",
      name:
        input.marketStandard === "us"
          ? 'Iron-On / PVC Edge Banding (7/8" × 25\' Roll)'
          : "PVC / Iron-On Wood Edge Banding (22 mm × 10 m Roll)",
      subtitle: `${totalEdgeBandingMeters.toFixed(1)} m net exposed edges (+15% trim waste)`,
      exactQtyLabel: `${totalEdgeBandingMeters.toFixed(1)} m`,
      purchaseCount: edgeBandingRolls,
      purchaseUnitLabel: edgeBandingRolls === 1 ? "roll" : "rolls",
      packSizeLabel: input.marketStandard === "us" ? "25 ft roll" : "10 m roll",
      defaultUnitPrice: 0,
      affiliateQuery: "iron on wood edge banding roll",
    });
  }
  if (euroHinges > 0) {
    hardwareMaterials.push({
      id: "cab-euro-hinges",
      category: "fasteners",
      name:
        hingeStyle === "soft_close"
          ? "35 mm Soft-Close Full-Overlay Euro Hinges + Plates"
          : "35 mm Standard Full-Overlay Euro Hinges + Plates",
      subtitle: `${hingesPerDoor} per door × ${doorsCount} door${doorsCount === 1 ? "" : "s"}`,
      exactQtyLabel: `${euroHinges} hinges`,
      purchaseCount: euroHinges,
      purchaseUnitLabel: euroHinges === 1 ? "hinge" : "hinges",
      packSizeLabel: "1 cup + plate",
      defaultUnitPrice: 0,
      affiliateQuery: "35mm soft close euro cabinet hinge",
    });
  }
  if (front.sliding) {
    hardwareMaterials.push({
      id: "cab-bypass", category: "fasteners", name: "Face-mounted bypass kit for two panels",
      subtitle: `Upper and lower tracks, each ${round1(front.span)} mm. Check panel weight and thickness.`,
      exactQtyLabel: "1 set", purchaseCount: 1, purchaseUnitLabel: "kit",
      packSizeLabel: "Tracks, guides, stops and rollers", defaultUnitPrice: 0,
      affiliateQuery: "two door bypass cabinet track kit",
    });
  }
  if (doorPulls > 0) {
    hardwareMaterials.push({
      id: "cab-pulls",
      category: "finishing",
      name: front.sliding ? "Flush recessed pulls" : "Cabinet Bar Pulls / Handles (128 mm Center)",
      subtitle: front.sliding ? "Check clearance between panels" : `Includes M4 machine mounting bolts`,
      exactQtyLabel: `${doorPulls} pulls`,
      purchaseCount: doorPulls,
      purchaseUnitLabel: doorPulls === 1 ? "pull" : "pulls",
      packSizeLabel: "1 each",
      defaultUnitPrice: 0,
      affiliateQuery: front.sliding ? "flush sliding door pulls" : "128mm cabinet bar pull handle",
    });
  }
  if (shelfPins > 0) {
    const pinPacks = Math.max(1, purchaseCeil(shelfPins / 20));
    hardwareMaterials.push({
      id: "cab-shelf-pins",
      category: "fasteners",
      name: "5 mm Spoon Shelf Support Pins (20-Pack)",
      subtitle: `4 pins per adjustable shelf (${totalShelves} shelves)`,
      exactQtyLabel: `${shelfPins} pins`,
      purchaseCount: pinPacks,
      purchaseUnitLabel: pinPacks === 1 ? "pack" : "packs",
      packSizeLabel: "20 / pack",
      defaultUnitPrice: 0,
      affiliateQuery: "5mm cabinet shelf support pins",
    });
  }
  const screwBoxes = Math.max(1, purchaseCeil((assemblyScrews + backPanelFasteners) / 50));
  hardwareMaterials.push({
    id: "cab-confirmat-screws",
    category: "fasteners",
    name: "Confirmat / Cabinet Carcass Screws + Back Brads (50-ct)",
    subtitle: `~${assemblyScrews} box screws + ${backPanelFasteners} back fasteners`,
    exactQtyLabel: `${assemblyScrews + backPanelFasteners} pcs`,
    purchaseCount: screwBoxes,
    purchaseUnitLabel: screwBoxes === 1 ? "box" : "boxes",
    packSizeLabel: "50 / box",
    defaultUnitPrice: 0,
    affiliateQuery: "confirmat cabinet assembly screws",
  });

  const estimatedHardwareCost = Math.round(
    hardwareMaterials.reduce((sum, item) => sum + item.purchaseCount * item.defaultUnitPrice, 0),
  );

  const hardware: CabinetHardwareSummary = {
    euroHinges,
    hingesPerDoor,
    shelfPins,
    assemblyScrews,
    backPanelFasteners,
    doorPulls,
    edgeBandingRolls,
    edgeBandingRollLengthM,
    estimatedHardwareCost,
  };

  return {
    input: { ...input, dividerCount: dividers, shelfCount: shelvesPerBay, widthMm: W, heightMm: H, depthMm: D, toeKickHeightMm: toeKick, materialThicknessMm: t, doorCount: front.count || input.doorCount, hingeStyle },
    carcassParts,
    backParts,
    allParts,
    totalCarcassPieces,
    totalEdgeBandingMeters,
    stockPresetLabel: stockPreset.shortLabel,
    carcassNesting,
    estimatedCarcassSheetCost: Math.round(carcassNesting.totalSheets * stockPreset.unitPrice),
    hardware,
    hardwareMaterials,
    sheetOptimizerHref,
    backOptimizerHref,
  };
}

function optimizerHref(market: MarketStandard, parts: CabinetGeneratedPart[]) {
    const stockPreset = PANEL_STOCK_PRESETS[market][0]!;
    const sharePayload = {
      v: 1,
      market,
      stockPresetId: stockPreset.id,
      stockWidthMm: stockPreset.widthMm,
      stockHeightMm: stockPreset.heightMm,
      kerfMm: stockPreset.kerfMm,
      edgeTrimMm: 0,
      minReusableOffcutMm: stockPreset.minReusableOffcutMm,
      allowRotation: true,
      parts: parts.map((p) => ({
        id: p.id,
        label: p.label,
        widthMm: p.widthMm,
        heightMm: p.heightMm,
        quantity: p.quantity,
        canRotate: p.canRotate,
        edgeBanding: p.edgeBanding,
      })),
    };
    return `/tools/sheet-cut-optimizer?s=${encodeShareState(sharePayload)}`;
}

/** Keep thin backs on separate stock and preserve the original grain locks. */
export function compareCabinetBatch(box: CabinetBoxResult, quantity: 1 | 2 | 3 | 4) {
  const repeat = (parts: CabinetGeneratedPart[]) => parts.map(p => ({ ...p, quantity: p.quantity * quantity }));
  const main = repeat(box.carcassParts);
  const backs = repeat(box.backParts);
  const nest = (parts: CabinetGeneratedPart[]) => calculatePanelCutLayout({ ...box.carcassNesting.input, parts });
  const combined = nest(main);
  const back = backs.length ? nest(backs) : null;
  const separate = box.carcassNesting.totalSheets * quantity;
  const bandingM = box.totalEdgeBandingMeters * quantity;
  return {
    back, mainSheets: combined.totalSheets, backSheets: back?.totalSheets ?? 0, separate,
    incomplete: Boolean(combined.unplacedParts.length || back?.unplacedParts.length),
    bandingM, rolls: purchaseCeil(bandingM * 1.15 / box.hardware.edgeBandingRollLengthM),
    mainHref: optimizerHref(box.input.marketStandard, main),
    backHref: backs.length ? optimizerHref(box.input.marketStandard, backs) : null,
  };
}
