import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import { pickOptimalSinglePack, purchaseCeil } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "../calculators/drywall";
import { formatArea, formatLinear, formatMm, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type DeckOrientation = "along-length" | "along-width";
export type DeckStagger = "half" | "aligned";

export interface DeckBoardPreset {
  id: string;
  label: string;
  materialKind: "wood" | "composite";
  boardWidthMm: number;
  defaultLengthMm: number;
  lengthOptionsMm: number[];
  defaultGapMm: number;
  recommendedJoistSpacingMm: number;
  unitPricePerBoard: number;
}

export interface DeckMarketStandard {
  market: MarketStandard;
  boards: DeckBoardPreset[];
  defaultBoardId: string;
  joistSpacings: Array<{ valueMm: number; label: string }>;
  defaultJoistSpacingMm: number;
  joistBoardLabel: string;
  joistStockLengthMm: number;
  beamBoardLabel: string;
  beamStockLengthMm: number;
  postLabel: string;
  postStockLengthMm: number;
  joistTapeLabel: string;
  joistTapeRollMm: number;
  fasciaLabel: string;
  fasciaStockLengthMm: number;
  fastenerBoxes: Array<{ count: number; label: string; unitPrice: number }>;
  hiddenClipBoxes: Array<{ count: number; label: string; unitPrice: number }>;
  defaultPrices: {
    joist: number;
    beam: number;
    post: number;
    postBase: number;
    hanger: number;
    pierBlock: number;
    concreteBag: number;
    ledgerHardwarePack: number;
    joistTapeRoll: number;
    fasciaBoard: number;
    railingRail: number;
    balusterPack: number;
  };
}

export const DECK_STANDARDS: Record<MarketStandard, DeckMarketStandard> = {
  us: {
    market: "us",
    boards: [
      {
        id: "us-pt-54x6-16",
        label: '5/4×6 Treated Pine (5-1/2" actual)',
        materialKind: "wood",
        boardWidthMm: 5.5 * MM_PER_INCH,
        defaultLengthMm: 16 * MM_PER_FOOT,
        lengthOptionsMm: [8 * MM_PER_FOOT, 12 * MM_PER_FOOT, 16 * MM_PER_FOOT],
        defaultGapMm: 0.125 * MM_PER_INCH, // 1/8"
        recommendedJoistSpacingMm: 16 * MM_PER_INCH,
        unitPricePerBoard: 0,
      },
      {
        id: "us-comp-16",
        label: 'Composite 1×6 Grooved (5-1/2" actual)',
        materialKind: "composite",
        boardWidthMm: 5.5 * MM_PER_INCH,
        defaultLengthMm: 16 * MM_PER_FOOT,
        lengthOptionsMm: [12 * MM_PER_FOOT, 16 * MM_PER_FOOT, 20 * MM_PER_FOOT],
        defaultGapMm: 0.1875 * MM_PER_INCH, // 3/16"
        recommendedJoistSpacingMm: 12 * MM_PER_INCH,
        unitPricePerBoard: 0,
      },
    ],
    defaultBoardId: "us-pt-54x6-16",
    joistSpacings: [
      { valueMm: 16 * MM_PER_INCH, label: '16" OC (Wood Standard)' },
      { valueMm: 12 * MM_PER_INCH, label: '12" OC (Composite / Diagonal)' },
    ],
    defaultJoistSpacingMm: 16 * MM_PER_INCH,
    joistBoardLabel: "2×8 Pressure-Treated Joist (12')",
    joistStockLengthMm: 12 * MM_PER_FOOT,
    beamBoardLabel: "2×10 PT Support Beam Lumber (12')",
    beamStockLengthMm: 12 * MM_PER_FOOT,
    postLabel: "4×4 Pressure-Treated Support Post (8')",
    postStockLengthMm: 8 * MM_PER_FOOT,
    joistTapeLabel: '2" Butyl Joist Flashing Tape (50\' Roll)',
    joistTapeRollMm: 50 * MM_PER_FOOT,
    fasciaLabel: '1×8 Rim Fascia Trim Board (12\')',
    fasciaStockLengthMm: 12 * MM_PER_FOOT,
    fastenerBoxes: [
      { count: 350, label: "350-ct #10×2-1/2\" Deck Screw Tub", unitPrice: 0 },
      { count: 700, label: "700-ct Contractor Tub", unitPrice: 0 },
    ],
    hiddenClipBoxes: [
      { count: 90, label: "90-ct Hidden Composite Clip Box (~50 sq ft)", unitPrice: 0 },
      { count: 175, label: "175-ct Hidden Composite Clip Bucket (~100 sq ft)", unitPrice: 0 },
    ],
    defaultPrices: {
      joist: 0,
      beam: 0,
      post: 0,
      postBase: 0,
      hanger: 0,
      pierBlock: 0,
      concreteBag: 0,
      ledgerHardwarePack: 0,
      joistTapeRoll: 0,
      fasciaBoard: 0,
      railingRail: 0,
      balusterPack: 0,
    },
  },
  uk: {
    market: "uk",
    boards: [
      {
        id: "uk-softwood-145",
        label: "28×145 mm Treated Softwood",
        materialKind: "wood",
        boardWidthMm: 145,
        defaultLengthMm: 3600,
        lengthOptionsMm: [2400, 3600, 4800],
        defaultGapMm: 5,
        recommendedJoistSpacingMm: 400,
        unitPricePerBoard: 0,
      },
      {
        id: "uk-comp-140",
        label: "25×140 mm Composite Board",
        materialKind: "composite",
        boardWidthMm: 140,
        defaultLengthMm: 3600,
        lengthOptionsMm: [3000, 3600, 4000],
        defaultGapMm: 5,
        recommendedJoistSpacingMm: 300,
        unitPricePerBoard: 0,
      },
    ],
    defaultBoardId: "uk-softwood-145",
    joistSpacings: [
      { valueMm: 400, label: "400 mm centres (Wood)" },
      { valueMm: 300, label: "300 mm centres (Composite)" },
    ],
    defaultJoistSpacingMm: 400,
    joistBoardLabel: "47×150 mm C24 Treated Joist (3.6 m)",
    joistStockLengthMm: 3600,
    beamBoardLabel: "47×200 mm C24 Support Beam (3.6 m)",
    beamStockLengthMm: 3600,
    postLabel: "100×100 mm Treated Support Post (2.4 m)",
    postStockLengthMm: 2400,
    joistTapeLabel: "50 mm Butyl Joist Protection Tape (20 m Roll)",
    joistTapeRollMm: 20_000,
    fasciaLabel: "22×175 mm Perimeter Fascia Board (3.6 m)",
    fasciaStockLengthMm: 3600,
    fastenerBoxes: [
      { count: 200, label: "Box of 200 Decking Screws", unitPrice: 0 },
      { count: 500, label: "Trade Tub of 500", unitPrice: 0 },
    ],
    hiddenClipBoxes: [
      { count: 100, label: "100-Pack Hidden T-Clips + Screws", unitPrice: 0 },
      { count: 250, label: "250-Pack Trade Hidden T-Clips", unitPrice: 0 },
    ],
    defaultPrices: {
      joist: 0,
      beam: 0,
      post: 0,
      postBase: 0,
      hanger: 0,
      pierBlock: 0,
      concreteBag: 0,
      ledgerHardwarePack: 0,
      joistTapeRoll: 0,
      fasciaBoard: 0,
      railingRail: 0,
      balusterPack: 0,
    },
  },
  eu: {
    market: "eu",
    boards: [
      {
        id: "eu-larch-140",
        label: "26×140 mm Larch / Pine",
        materialKind: "wood",
        boardWidthMm: 140,
        defaultLengthMm: 4000,
        lengthOptionsMm: [3000, 4000, 5000],
        defaultGapMm: 5,
        recommendedJoistSpacingMm: 400,
        unitPricePerBoard: 0,
      },
      {
        id: "eu-wpc-140",
        label: "25×140 mm WPC Composite",
        materialKind: "composite",
        boardWidthMm: 140,
        defaultLengthMm: 4000,
        lengthOptionsMm: [3000, 4000],
        defaultGapMm: 5,
        recommendedJoistSpacingMm: 350,
        unitPricePerBoard: 0,
      },
    ],
    defaultBoardId: "eu-larch-140",
    joistSpacings: [
      { valueMm: 400, label: "400 mm spacing (Timber)" },
      { valueMm: 350, label: "350 mm spacing (WPC)" },
    ],
    defaultJoistSpacingMm: 400,
    joistBoardLabel: "60×120 mm KVH Substructure Beam (4.0 m)",
    joistStockLengthMm: 4000,
    beamBoardLabel: "80×160 mm KVH Support Girder (4.0 m)",
    beamStockLengthMm: 4000,
    postLabel: "100×100 mm KVH Treated Post (2.5 m)",
    postStockLengthMm: 2500,
    joistTapeLabel: "50 mm EPDM / Butyl Joist Tape (20 m Roll)",
    joistTapeRollMm: 20_000,
    fasciaLabel: "24×180 mm Perimeter Fascia Board (4.0 m)",
    fasciaStockLengthMm: 4000,
    fastenerBoxes: [
      { count: 200, label: "Box of 200 Stainless Screws", unitPrice: 0 },
      { count: 500, label: "Box of 500 Stainless Screws", unitPrice: 0 },
    ],
    hiddenClipBoxes: [
      { count: 100, label: "100-Pack Stainless WPC Clips", unitPrice: 0 },
      { count: 250, label: "250-Pack Stainless WPC Clips", unitPrice: 0 },
    ],
    defaultPrices: {
      joist: 0,
      beam: 0,
      post: 0,
      postBase: 0,
      hanger: 0,
      pierBlock: 0,
      concreteBag: 0,
      ledgerHardwarePack: 0,
      joistTapeRoll: 0,
      fasciaBoard: 0,
      railingRail: 0,
      balusterPack: 0,
    },
  },
};

export interface DeckCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  deckLengthMm: number;
  deckWidthMm: number;
  boardPresetId: string;
  boardLengthMm: number;
  boardWidthMm: number;
  gapMm: number;
  orientation: DeckOrientation;
  stagger: DeckStagger;
  sawKerfMm: number;
  joistSpacingMm: number;
  scenario: ScenarioId;
  includeFraming: boolean;
  includeFasteners: boolean;
  deckElevationMm?: number;
  attachedToHouse?: boolean;
  includeJoistTape?: boolean;
  includeFascia?: boolean;
  includeRailing?: boolean;
  railingSides?: 1 | 2 | 3 | 4;
}

export interface DeckFramingSummary {
  deckElevationMm: number;
  attachedToHouse: boolean;
  beamRows: number;
  beamPositionsCrossMm: number[];
  postPositionsRunMm: number[];
  postCount: number;
  postHeightMm: number;
  pierCount: number;
  concreteBagsForPiers: number;
  joistTapeLinearM: number;
  fasciaLinearM: number;
  railingSides: number;
  railingLinearM: number;
  railingPostCount: number;
  balusterCount: number;
}

export interface DeckPlacement {
  id: string;
  row: number;
  xMm: number;
  yMm: number;
  lengthMm: number;
  widthMm: number;
  cut: boolean;
  sourceBoard: number;
}

export interface DeckStockBoard {
  index: number;
  pieces: Array<{ pieceId: string; xMm: number; lengthMm: number }>;
  offcutMm: number;
}

export interface DeckScenarioSummary {
  id: ScenarioId;
  label: string;
  wastePercent: number;
  reserveBoards: number;
  purchaseBoards: number;
}

export interface DeckCalculatorResult {
  input: DeckCalculatorInput;
  boardPreset: DeckBoardPreset;
  runLengthMm: number;
  crossWidthMm: number;
  rows: number;
  placements: DeckPlacement[];
  stock: DeckStockBoard[];
  deckAreaM2: number;
  exactLinearM: number;
  baseBoards: number;
  offcutLinearM: number;
  wastePercent: number;
  lastRowWidthMm: number;
  joistPositionsMm: number[];
  joistCount: number;
  framingSummary: DeckFramingSummary;
  scenarios: Record<ScenarioId, DeckScenarioSummary>;
  activeScenario: DeckScenarioSummary;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
  warnings: string[];
}

export interface DeckStarterPreset {
  id: string;
  label: string;
  deckLengthMm: number;
  deckWidthMm: number;
}

export const DECK_STARTERS: Record<MarketStandard, DeckStarterPreset[]> = {
  us: [
    { id: "us-12x16", label: "12×16 Backyard Deck", deckLengthMm: 16 * MM_PER_FOOT, deckWidthMm: 12 * MM_PER_FOOT },
    { id: "us-10x12", label: "10×12 Patio Deck", deckLengthMm: 12 * MM_PER_FOOT, deckWidthMm: 10 * MM_PER_FOOT },
    { id: "us-14x20", label: "14×20 Large Entertaining", deckLengthMm: 20 * MM_PER_FOOT, deckWidthMm: 14 * MM_PER_FOOT },
  ],
  uk: [
    { id: "uk-4x3", label: "4.0×3.0 m Garden Deck", deckLengthMm: 4000, deckWidthMm: 3000 },
    { id: "uk-48x36", label: "4.8×3.6 m Patio Deck", deckLengthMm: 4800, deckWidthMm: 3600 },
  ],
  eu: [
    { id: "eu-5x35", label: "5.0×3.5 m Terrace", deckLengthMm: 5000, deckWidthMm: 3500 },
    { id: "eu-4x3", label: "4.0×3.0 m Compact Terrace", deckLengthMm: 4000, deckWidthMm: 3000 },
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

interface RawPiece {
  id: string;
  row: number;
  xMm: number;
  yMm: number;
  lengthMm: number;
  widthMm: number;
  cut: boolean;
}

function packDeckPieces(
  pieces: RawPiece[],
  stockLength: number,
  kerf: number,
): { stock: DeckStockBoard[]; source: Map<string, number> } {
  const bins: Array<{ cursor: number; pieces: DeckStockBoard["pieces"] }> = [];
  const source = new Map<string, number>();
  const sorted = [...pieces].sort((a, b) => b.lengthMm - a.lengthMm || a.row - b.row);

  for (const piece of sorted) {
    let bestIndex = -1;
    let bestRemain = Number.POSITIVE_INFINITY;
    bins.forEach((bin, index) => {
      const needed = piece.lengthMm + (bin.pieces.length > 0 ? kerf : 0);
      const remain = stockLength - bin.cursor - needed;
      if (remain >= -1e-8 && remain < bestRemain) {
        bestIndex = index;
        bestRemain = remain;
      }
    });
    if (bestIndex < 0) {
      bins.push({ cursor: 0, pieces: [] });
      bestIndex = bins.length - 1;
    }
    const bin = bins[bestIndex]!;
    const start = bin.cursor + (bin.pieces.length > 0 ? kerf : 0);
    bin.pieces.push({ pieceId: piece.id, xMm: start, lengthMm: piece.lengthMm });
    bin.cursor = start + piece.lengthMm;
    source.set(piece.id, bestIndex + 1);
  }

  return {
    stock: bins.map((bin, index) => {
      const rawOffcut = Math.max(0, stockLength - bin.cursor);
      return {
        index: index + 1,
        pieces: bin.pieces,
        offcutMm: Math.max(0, rawOffcut - kerf),
      };
    }),
    source,
  };
}

export function createDefaultDeckInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): DeckCalculatorInput {
  const std = DECK_STANDARDS[marketStandard];
  const board = std.boards.find((b) => b.id === std.defaultBoardId) ?? std.boards[0]!;
  const starter = DECK_STARTERS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    deckLengthMm: starter.deckLengthMm,
    deckWidthMm: starter.deckWidthMm,
    boardPresetId: board.id,
    boardLengthMm: board.defaultLengthMm,
    boardWidthMm: board.boardWidthMm,
    gapMm: board.defaultGapMm,
    orientation: "along-length",
    stagger: "half",
    sawKerfMm: 3.175,
    joistSpacingMm: std.defaultJoistSpacingMm,
    scenario: "recommended",
    includeFraming: true,
    includeFasteners: true,
    deckElevationMm: marketStandard === "us" ? 24 * MM_PER_INCH : 600,
    attachedToHouse: true,
    includeJoistTape: true,
    includeFascia: true,
    includeRailing: false,
    railingSides: 3,
  };
}

export function computeDeck(raw: DeckCalculatorInput): DeckCalculatorResult {
  const std = DECK_STANDARDS[raw.marketStandard];
  const boardPreset = std.boards.find((b) => b.id === raw.boardPresetId) ?? std.boards[0]!;

  const deckLengthMm = clamp(raw.deckLengthMm, 500, 30_000);
  const deckWidthMm = clamp(raw.deckWidthMm, 500, 30_000);
  const boardLengthMm = clamp(raw.boardLengthMm, 500, 12_000);
  const boardWidthMm = clamp(raw.boardWidthMm, 40, 400);
  const gapMm = clamp(raw.gapMm, 0, 30);
  const sawKerfMm = clamp(raw.sawKerfMm, 0, 12);
  const joistSpacingMm = clamp(raw.joistSpacingMm || std.defaultJoistSpacingMm, 200, 900);
  const deckElevationMm = clamp(
    raw.deckElevationMm ?? (raw.marketStandard === "us" ? 24 * MM_PER_INCH : 600),
    200,
    3_600,
  );
  const attachedToHouse = raw.attachedToHouse ?? true;
  const includeJoistTape = raw.includeJoistTape ?? true;
  const includeFascia = raw.includeFascia ?? true;
  const includeRailing = raw.includeRailing ?? false;
  const railingSides = Math.round(
    clamp(raw.railingSides ?? (attachedToHouse ? 3 : 4), 1, 4),
  ) as 1 | 2 | 3 | 4;

  const runLengthMm = raw.orientation === "along-length" ? deckLengthMm : deckWidthMm;
  const crossWidthMm = raw.orientation === "along-length" ? deckWidthMm : deckLengthMm;

  const rows = Math.max(1, purchaseCeil((crossWidthMm + gapMm) / (boardWidthMm + gapMm)));
  const lastRowWidthMm = Math.min(
    boardWidthMm,
    Math.max(1, crossWidthMm - (rows - 1) * (boardWidthMm + gapMm)),
  );

  const rawPieces: RawPiece[] = [];
  for (let row = 0; row < rows; row += 1) {
    let x = 0;
    const firstTarget = raw.stagger === "half" && row % 2 === 1 ? boardLengthMm / 2 : boardLengthMm;
    let pieceIndex = 0;
    while (x < runLengthMm - 1e-8) {
      const target = pieceIndex === 0 ? firstTarget : boardLengthMm;
      const lengthMm = Math.min(target, runLengthMm - x);
      rawPieces.push({
        id: `deck-${row + 1}-${pieceIndex + 1}`,
        row: row + 1,
        xMm: x,
        yMm: round(row * (boardWidthMm + gapMm), 1),
        lengthMm,
        widthMm: row === rows - 1 ? lastRowWidthMm : boardWidthMm,
        cut: lengthMm < boardLengthMm - 1e-8,
      });
      x += lengthMm;
      pieceIndex += 1;
    }
  }

  const packed = packDeckPieces(rawPieces, boardLengthMm, sawKerfMm);
  const placements: DeckPlacement[] = rawPieces.map((piece) => ({
    ...piece,
    sourceBoard: packed.source.get(piece.id) ?? 1,
  }));

  const baseBoards = packed.stock.length;
  const exactLinearMm = rawPieces.reduce((sum, p) => sum + p.lengthMm, 0);
  const purchasedLinearMm = baseBoards * boardLengthMm;
  const deckAreaM2 = (deckLengthMm * deckWidthMm) / 1_000_000;
  const offcutLinearM = packed.stock.reduce((sum, b) => sum + b.offcutMm, 0) / 1000;

  const scenarios = (["tight", "recommended", "safe"] as const).reduce(
    (acc, id) => {
      const meta = SCENARIOS[id];
      const reserveBoards = baseBoards > 0 ? purchaseCeil((baseBoards * meta.wastePercent) / 100) : 0;
      acc[id] = {
        id,
        label: meta.label,
        wastePercent: meta.wastePercent,
        reserveBoards,
        purchaseBoards: baseBoards + reserveBoards,
      };
      return acc;
    },
    {} as Record<ScenarioId, DeckScenarioSummary>,
  );

  if (scenarios.recommended.purchaseBoards < scenarios.tight.purchaseBoards) {
    scenarios.recommended.purchaseBoards = scenarios.tight.purchaseBoards;
  }
  if (scenarios.safe.purchaseBoards < scenarios.recommended.purchaseBoards) {
    scenarios.safe.purchaseBoards = scenarios.recommended.purchaseBoards;
  }

  const activeScenario = scenarios[raw.scenario];

  // Joists run perpendicular to decking boards (spanning crossWidthMm along runLengthMm)
  const joistPositionsMm: number[] = [];
  for (let pos = 0; pos < runLengthMm - 1e-8; pos += joistSpacingMm) {
    joistPositionsMm.push(pos);
  }
  joistPositionsMm.push(runLengthMm);
  const joistCount = joistPositionsMm.length;

  // Support beams run parallel to decking (along runLengthMm) beneath joists
  const beamPositionsCrossMm: number[] = [];
  if (attachedToHouse) {
    // Ledger holds y=0; first beam sits near outer edge (with ~300mm cantilever) and intermediate beams every <=2400mm
    const maxSpan = 2400;
    const beamRows = Math.max(1, purchaseCeil((crossWidthMm - 300) / maxSpan));
    const outerBeamY = Math.max(300, crossWidthMm - Math.min(350, crossWidthMm * 0.12));
    for (let i = 1; i <= beamRows; i += 1) {
      beamPositionsCrossMm.push(round((outerBeamY * i) / beamRows, 1));
    }
  } else {
    const maxSpan = 2400;
    const beamRows = Math.max(2, purchaseCeil(crossWidthMm / maxSpan) + 1);
    const inset = Math.min(300, crossWidthMm * 0.12);
    const usable = Math.max(200, crossWidthMm - inset * 2);
    for (let i = 0; i < beamRows; i += 1) {
      beamPositionsCrossMm.push(round(inset + (usable * i) / (beamRows - 1), 1));
    }
  }
  const beamRows = beamPositionsCrossMm.length;

  // Posts under each support beam spaced <= 2400 mm (8') along runLengthMm
  const postInset = Math.min(250, runLengthMm * 0.1);
  const postSpan = Math.max(200, runLengthMm - postInset * 2);
  const postsPerBeam = Math.max(2, purchaseCeil(postSpan / 2400) + 1);
  const postPositionsRunMm: number[] = [];
  for (let i = 0; i < postsPerBeam; i += 1) {
    postPositionsRunMm.push(round(postInset + (postSpan * i) / (postsPerBeam - 1), 1));
  }

  const postCount = beamRows * postsPerBeam;
  const pierCount = postCount;
  // Approximate dropped-beam stack, excluding footings and connection hardware.
  const stackMm = 28 + ({ us: 184 + 235, uk: 150 + 200, eu: 120 + 160 })[raw.marketStandard];
  const postHeightMm = Math.max(0, deckElevationMm - stackMm);
  const customPosts = postHeightMm + 150 > std.postStockLengthMm;
  const concreteBagsForPiers = Math.max(pierCount * 2, purchaseCeil(pierCount * 3.5));

  const joistTapeLinearM = (joistCount * crossWidthMm + (2 + beamRows) * runLengthMm) / 1000;
  const fasciaLinearM = ((attachedToHouse ? 1 : 2) * runLengthMm + 2 * crossWidthMm) / 1000;
  const sides = includeRailing
    ? [runLengthMm, crossWidthMm, crossWidthMm, runLengthMm].slice(0, railingSides)
    : [];
  const railingLinearMm = sides.reduce((sum, length) => sum + length, 0);
  const railingLinearM = railingLinearMm / 1000;
  const railingPostCount = includeRailing
    ? sides.reduce((n, mm) => n + purchaseCeil(mm / 1800), railingSides === 4 ? 0 : 1)
    : 0;
  // IRC 4" (100 mm) max clear gap with 38 mm balusters => ~1 baluster per 135 mm
  const balusterCount = sides.reduce((n, mm) => n + purchaseCeil(mm / 135), 0);

  const framingSummary: DeckFramingSummary = {
    deckElevationMm,
    attachedToHouse,
    beamRows,
    beamPositionsCrossMm,
    postPositionsRunMm,
    postCount,
    postHeightMm,
    pierCount,
    concreteBagsForPiers,
    joistTapeLinearM,
    fasciaLinearM,
    railingSides: includeRailing ? railingSides : 0,
    railingLinearM,
    railingPostCount,
    balusterCount,
  };

  const materials: MaterialLineItem[] = [
    {
      id: "deck-boards",
      category: "sheets",
      name: `${boardPreset.label} (${formatMm(boardLengthMm, raw.unitSystem, { metricUnit: "m" })})`,
      subtitle: `${rows} rows · ${baseBoards} boards in cut plan + ${activeScenario.reserveBoards} spare (${activeScenario.label})`,
      exactQtyLabel: formatLinear(exactLinearMm / 1000, raw.unitSystem),
      purchaseCount: activeScenario.purchaseBoards,
      purchaseUnitLabel: activeScenario.purchaseBoards === 1 ? "board" : "boards",
      packSizeLabel: formatMm(boardLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: `${boardPreset.materialKind} decking board`,
    },
  ];

  if (raw.includeFraming) {
    // Interior joists + 2 rim/ledger boards around runLengthMm
    const totalJoistMm = joistCount * crossWidthMm + 2 * runLengthMm;
    const joistsPerBoard = Math.floor((std.joistStockLengthMm + sawKerfMm) / (crossWidthMm + sawKerfMm));
    const joistBoards = Math.max(
      joistsPerBoard ? purchaseCeil(joistCount / joistsPerBoard) : 0,
      purchaseCeil((totalJoistMm * 1.05) / std.joistStockLengthMm),
    );
    const hangers = attachedToHouse ? joistCount : joistCount * 2;

    // Doubled support beams (2 plies per beam row)
    const totalBeamMm = beamRows * 2 * runLengthMm;
    const beamBoards = Math.max(1, purchaseCeil((totalBeamMm * 1.05) / std.beamStockLengthMm));

    // Support posts (sized from postHeightMm + 150mm trim margin)
    const postsPerStock = Math.max(1, Math.floor((std.postStockLengthMm + sawKerfMm) / (postHeightMm + 150 + sawKerfMm)));
    const postSticks = Math.max(1, purchaseCeil(postCount / postsPerStock));

    materials.push(
      {
        id: "deck-joists",
        category: "framing",
        name: std.joistBoardLabel,
        subtitle: `${joistCount} interior joists + ${attachedToHouse ? "ledger & front rim" : "2 rim joists"} (+5%)`,
        exactQtyLabel: formatLinear(totalJoistMm / 1000, raw.unitSystem),
        purchaseCount: joistBoards,
        purchaseUnitLabel: joistBoards === 1 ? "board" : "boards",
        packSizeLabel: formatMm(std.joistStockLengthMm, raw.unitSystem, { metricUnit: "m" }),
        defaultUnitPrice: 0,
        affiliateQuery: "treated framing joist lumber",
      },
      {
        id: "deck-beams",
        category: "framing",
        name: std.beamBoardLabel,
        subtitle: `${beamRows} doubled support girder${beamRows === 1 ? "" : "s"} (2-ply)`,
        exactQtyLabel: formatLinear(totalBeamMm / 1000, raw.unitSystem),
        purchaseCount: beamBoards,
        purchaseUnitLabel: beamBoards === 1 ? "board" : "boards",
        packSizeLabel: formatMm(std.beamStockLengthMm, raw.unitSystem, { metricUnit: "m" }),
        defaultUnitPrice: 0,
        affiliateQuery: "2x10 pressure treated beam lumber",
      },
      {
        id: "deck-posts",
        category: "framing",
        name: customPosts ? "Long support post (verify section and length)" : std.postLabel,
        subtitle: `${postCount} posts @ ${formatMm(postHeightMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} clear height`,
        exactQtyLabel: `${postCount} posts`,
        purchaseCount: postSticks,
        purchaseUnitLabel: postSticks === 1 ? "post" : "posts",
        packSizeLabel: formatMm(customPosts ? postHeightMm + 150 : std.postStockLengthMm, raw.unitSystem, { metricUnit: "m" }),
        defaultUnitPrice: 0,
        affiliateQuery: "4x4 pressure treated post",
      },
      {
        id: "deck-hangers",
        category: "fasteners",
        name: "Joist Hangers (2×8 / C24) + Post Bases",
        subtitle: `${hangers} joist hangers + ${postCount} galvanized post bases`,
        exactQtyLabel: `${hangers + postCount} brackets`,
        purchaseCount: hangers + postCount,
        purchaseUnitLabel: "pcs",
        packSizeLabel: "1 each",
        defaultUnitPrice: 0,
        affiliateQuery: "joist hanger post base bracket",
      },
      {
        id: "deck-piers",
        category: "framing",
        name: "Concrete Footings / Sonotube Piers (80 lb / 25 kg Bags)",
        subtitle: `${pierCount} concrete piers (~3.5 bags per footing)`,
        exactQtyLabel: `${pierCount} piers`,
        purchaseCount: concreteBagsForPiers,
        purchaseUnitLabel: "bags",
        packSizeLabel: `${pierCount} piers`,
        defaultUnitPrice: 0,
        affiliateQuery: "concrete mix deck footing pier",
      },
    );

    if (attachedToHouse) {
      const ledgerFasteners = Math.max(12, purchaseCeil((runLengthMm / 400) * 2));
      const ledgerPacks = Math.max(1, purchaseCeil(ledgerFasteners / 25));
      materials.push({
        id: "deck-ledger-kit",
        category: "fasteners",
        name: "Structural Ledger Screws + Z-Flashing Kit",
        subtitle: `~${ledgerFasteners} structural lag screws + ${formatLinear(runLengthMm / 1000, raw.unitSystem)} flashing`,
        exactQtyLabel: `${ledgerFasteners} lags`,
        purchaseCount: ledgerPacks,
        purchaseUnitLabel: ledgerPacks === 1 ? "kit" : "kits",
        packSizeLabel: "25 lags + flashing",
        defaultUnitPrice: 0,
        affiliateQuery: "structural deck ledger screws flashing",
      });
    }
  }

  if (includeJoistTape) {
    const tapeRolls = Math.max(1, purchaseCeil((joistTapeLinearM * 1000 * 1.05) / std.joistTapeRollMm));
    materials.push({
      id: "deck-joist-tape",
      category: "finishing",
      name: std.joistTapeLabel,
      subtitle: "Seals joist & beam tops against moisture rot (+5%)",
      exactQtyLabel: formatLinear(joistTapeLinearM, raw.unitSystem),
      purchaseCount: tapeRolls,
      purchaseUnitLabel: tapeRolls === 1 ? "roll" : "rolls",
      packSizeLabel: formatMm(std.joistTapeRollMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "butyl deck joist flashing tape",
    });
  }

  if (includeFascia) {
    const fasciaBoards = Math.max(1, purchaseCeil((fasciaLinearM * 1000 * 1.08) / std.fasciaStockLengthMm));
    materials.push({
      id: "deck-fascia",
      category: "finishing",
      name: std.fasciaLabel,
      subtitle: `Covers ${attachedToHouse ? "3 exposed sides" : "4 perimeter sides"} (+8% miters)`,
      exactQtyLabel: formatLinear(fasciaLinearM, raw.unitSystem),
      purchaseCount: fasciaBoards,
      purchaseUnitLabel: fasciaBoards === 1 ? "board" : "boards",
      packSizeLabel: formatMm(std.fasciaStockLengthMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "deck fascia trim board",
    });
  }

  if (includeRailing) {
    const railStockMm = std.joistStockLengthMm;
    const railBoards = Math.max(2, purchaseCeil((railingLinearMm * 2 * 1.08) / railStockMm));
    const railPostSticks = Math.max(1, purchaseCeil(railingPostCount / 2)); // 2 rail posts per 8'/2.4m 4x4
    const balusterPacks = Math.max(1, purchaseCeil(balusterCount / 10));
    materials.push(
      {
        id: "deck-railing-rails",
        category: "framing",
        name: "Guardrail Posts & Top/Bottom Rails",
        subtitle: `${railingPostCount} rail posts + ${railBoards} rail boards (${formatLinear(railingLinearM, raw.unitSystem)} run)`,
        exactQtyLabel: formatLinear(railingLinearM, raw.unitSystem),
        purchaseCount: railBoards + railPostSticks,
        purchaseUnitLabel: "pcs",
        packSizeLabel: `${railingSides} side${railingSides === 1 ? "" : "s"}`,
        defaultUnitPrice: 0,
        affiliateQuery: "deck guardrail post rail kit",
      },
      {
        id: "deck-balusters",
        category: "finishing",
        name: 'Deck Balusters / Spindles (10-Pack, <4" / 100 mm Gap)',
        subtitle: `${balusterCount} vertical balusters across ${formatLinear(railingLinearM, raw.unitSystem)}`,
        exactQtyLabel: `${balusterCount} pcs`,
        purchaseCount: balusterPacks,
        purchaseUnitLabel: balusterPacks === 1 ? "pack" : "packs",
        packSizeLabel: "10 / pack",
        defaultUnitPrice: 0,
        affiliateQuery: "deck railing balusters pack",
      },
    );
  }

  if (raw.includeFasteners) {
    if (boardPreset.materialKind === "composite") {
      // Grooved composite uses 1 hidden clip per joist crossing between rows + perimeter starter clips
      const clipsNeeded = purchaseCeil((rows * joistCount + joistCount * 2) * 1.05);
      const clipPlan = pickOptimalSinglePack(
        clipsNeeded,
        std.hiddenClipBoxes.map((f) => ({ size: f.count, label: f.label, unitPrice: f.unitPrice })),
      );
      materials.push({
        id: "deck-screws",
        category: "fasteners",
        name: "Hidden Composite Deck Fastener Clips + Starter Clips",
        subtitle: `${rows} rows × ${joistCount} joists + starter clips (+5%)`,
        exactQtyLabel: `${clipsNeeded.toLocaleString("en-US")} clips`,
        purchaseCount: clipPlan.count,
        purchaseUnitLabel: clipPlan.count === 1 ? "box" : "boxes",
        packSizeLabel: clipPlan.option.label,
        defaultUnitPrice: 0,
        affiliateQuery: "hidden composite deck fastener clips",
      });
    } else {
      // 2 exterior screws at every joist crossing per row
      const fastenersNeeded = purchaseCeil(rows * joistCount * 2 * 1.05);
      const fastPlan = pickOptimalSinglePack(
        fastenersNeeded,
        std.fastenerBoxes.map((f) => ({ size: f.count, label: f.label, unitPrice: f.unitPrice })),
      );
      materials.push({
        id: "deck-screws",
        category: "fasteners",
        name: "Exterior Deck Screws (Coated / Stainless)",
        subtitle: `${rows} rows × ${joistCount} joists × 2 per crossing (+5%)`,
        exactQtyLabel: `${fastenersNeeded.toLocaleString("en-US")} pcs`,
        purchaseCount: fastPlan.count,
        purchaseUnitLabel: fastPlan.count === 1 ? "box" : "boxes",
        packSizeLabel: fastPlan.option.label,
        defaultUnitPrice: 0,
        affiliateQuery: "exterior deck screws",
      });
    }
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Deck footprint & board rows",
      formula: `(${formatMm(crossWidthMm, raw.unitSystem)} + one gap) ÷ (${formatMm(boardWidthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} + ${formatMm(gapMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} gap)`,
      result: `${rows} rows (${formatArea(deckAreaM2, raw.unitSystem)})`,
    },
    {
      step: "2. Cut-list bin packing with offcut reuse",
      formula: `${rawPieces.length} board segments packed into ${formatMm(boardLengthMm, raw.unitSystem, { metricUnit: "m" })} stock`,
      result: `${baseBoards} base boards (${round(((purchasedLinearMm - exactLinearMm) / purchasedLinearMm) * 100, 1)}% waste)`,
    },
    {
      step: "3. Add jobsite reserve scenario",
      formula: `${baseBoards} boards + ${activeScenario.reserveBoards} spare (${activeScenario.label})`,
      result: `${activeScenario.purchaseBoards} boards`,
    },
    ...(raw.includeFraming
      ? [
          {
            step: "4. Substructure beams, posts & footings",
            formula: `${beamRows} doubled girder${beamRows === 1 ? "" : "s"} × ${postsPerBeam} posts (@ ${formatMm(deckElevationMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} height) + ${joistCount} joists`,
            result: `${pierCount} concrete piers (${concreteBagsForPiers} bags)`,
          },
        ]
      : []),
  ];

  const warnings: string[] = [];
  if (lastRowWidthMm < boardWidthMm * 0.4) {
    warnings.push(
      `Final board row rips down to ${formatMm(lastRowWidthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} (<40% width). Consider trimming the first and last rows symmetrically.`,
    );
  }
  if (raw.stagger === "aligned" && runLengthMm > boardLengthMm) {
    warnings.push(
      "Butt joints align across every row. Make sure a double joist or blocking supports the seam.",
    );
  }
  if (boardPreset.materialKind === "composite" && joistSpacingMm > 360) {
    warnings.push(
      `Composite decking usually requires tighter ${raw.marketStandard === "us" ? '12" OC' : "300 mm"} joist spacing to prevent sagging.`,
    );
  }
  if (raw.includeFraming && postHeightMm === 0) {
    warnings.push("No clearance for posts below the assumed dropped beam. Revise the framing before ordering.");
  }
  if (raw.includeFraming && customPosts) {
    warnings.push("Support posts exceed standard stock. Confirm longer stock and structural sizing.");
  }
  if (raw.includeFraming && crossWidthMm > std.joistStockLengthMm) {
    warnings.push("Joists exceed stock length. Linear allowance only. Confirm longer stock or a supported joint layout.");
  }
  if (raw.marketStandard !== "us" && !includeRailing) {
    warnings.push("Check local guard requirements against actual drops at all exposed edges.");
  }
  if (raw.marketStandard === "us" && deckElevationMm > 762 && !includeRailing) {
    warnings.push(
      `Deck height (${formatMm(deckElevationMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })}) exceeds 30" (762 mm): building codes (IRC R312.1) typically require a perimeter guardrail.`,
    );
  }

  return {
    input: {
      ...raw,
      deckLengthMm,
      deckWidthMm,
      boardLengthMm,
      boardWidthMm,
      gapMm,
      sawKerfMm,
      joistSpacingMm,
      deckElevationMm,
      attachedToHouse,
      includeJoistTape,
      includeFascia,
      includeRailing,
      railingSides,
    },
    boardPreset,
    runLengthMm,
    crossWidthMm,
    rows,
    placements,
    stock: packed.stock,
    deckAreaM2: round(deckAreaM2, 2),
    exactLinearM: round(exactLinearMm / 1000, 2),
    baseBoards,
    offcutLinearM: round(offcutLinearM, 2),
    wastePercent:
      purchasedLinearMm > 0
        ? round(((purchasedLinearMm - exactLinearMm) / purchasedLinearMm) * 100, 1)
        : 0,
    lastRowWidthMm: round(lastRowWidthMm, 1),
    joistPositionsMm,
    joistCount,
    framingSummary,
    scenarios,
    activeScenario,
    materials: postHeightMm > 0 ? materials : materials.filter((item) => item.id !== "deck-posts"),
    mathProof,
    warnings,
  };
}
