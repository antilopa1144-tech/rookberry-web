import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import type { ScenarioId } from "../engine/scenarios";
import { encodeShareState } from "../share/codec";
import { formatArea, formatLinear, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";
import {
  computeDrywall,
  createDefaultDrywallInput,
  type DrywallOpeningInput,
  type MaterialLineItem,
} from "./drywall";
import { computePaint, createDefaultPaintInput } from "./paint";
import { computeTile, createDefaultTileInput, type TilePattern } from "../layouts/tile";
import { computeBaseboardTrim, createDefaultBaseboardTrimInput } from "./baseboard-trim";
import { computeFraming, createDefaultFramingInput, type FramingOpeningInput } from "./framing";
import { computeInsulation, createDefaultInsulationInput } from "./insulation";
import { computeFlooring, createDefaultFlooringInput } from "./flooring";
import { computeLighting, createDefaultLightingInput } from "../layouts/lighting";

export type RoomProjectShape = "rect" | "l-shape";
export type RoomTradeId =
  | "framing"
  | "drywall"
  | "insulation"
  | "paint"
  | "flooring"
  | "tile"
  | "baseboard"
  | "lighting";

export interface RoomProjectInput {
  roomName: string;
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  scenario: ScenarioId;
  roomShape: RoomProjectShape;
  roomLengthMm: number;
  roomWidthMm: number;
  cutoutLengthMm: number;
  cutoutWidthMm: number;
  ceilingHeightMm: number;
  doorCount: number;
  windowCount: number;
  doorWidthMm: number;
  doorHeightMm: number;
  windowWidthMm: number;
  windowHeightMm: number;
  trades: Record<RoomTradeId, boolean>;
  drywallIncludeCeiling: boolean;
  drywallIncludeFraming: boolean;
  paintCoats: 1 | 2 | 3;
  paintIncludeCeiling: boolean;
  paintIncludePrimer: boolean;
  tilePattern: TilePattern;
  baseboardIncludeCasing: boolean;
}

export interface RoomProjectGeometry {
  floorAreaM2: number;
  ceilingAreaM2: number;
  perimeterM: number;
  grossWallAreaM2: number;
  openingsAreaM2: number;
  netWallAreaM2: number;
  noWallArea: boolean;
}

export interface RoomTradeTakeoff {
  id: RoomTradeId;
  title: string;
  badge: string;
  enabled: boolean;
  headlineMetric: string;
  summary: string;
  deepLinkHref: string;
  materials: MaterialLineItem[];
  estimatedCost: number;
}

export interface RoomProjectResult {
  input: RoomProjectInput;
  currencyCode: string;
  currencySymbol: string;
  geometry: RoomProjectGeometry;
  trades: RoomTradeTakeoff[];
  combinedMaterials: MaterialLineItem[];
  estimatedTotalCost: number;
}

export interface RoomProjectPreset {
  id: string;
  label: string;
  roomName: string;
  roomShape: RoomProjectShape;
  roomLengthMm: number;
  roomWidthMm: number;
  cutoutLengthMm: number;
  cutoutWidthMm: number;
  ceilingHeightMm: number;
  doorCount: number;
  windowCount: number;
}

export const ROOM_PROJECT_PRESETS: Record<MarketStandard, RoomProjectPreset[]> = {
  us: [
    {
      id: "us-master-bed",
      label: "Master Bedroom (14' × 16')",
      roomName: "Master Bedroom Remodel",
      roomShape: "rect",
      roomLengthMm: 16 * MM_PER_FOOT,
      roomWidthMm: 14 * MM_PER_FOOT,
      cutoutLengthMm: 0,
      cutoutWidthMm: 0,
      ceilingHeightMm: 8 * MM_PER_FOOT,
      doorCount: 2,
      windowCount: 2,
    },
    {
      id: "us-bath",
      label: "Primary Bath (8' × 10')",
      roomName: "Primary Bathroom",
      roomShape: "rect",
      roomLengthMm: 10 * MM_PER_FOOT,
      roomWidthMm: 8 * MM_PER_FOOT,
      cutoutLengthMm: 0,
      cutoutWidthMm: 0,
      ceilingHeightMm: 8 * MM_PER_FOOT,
      doorCount: 1,
      windowCount: 1,
    },
    {
      id: "us-l-living",
      label: "L-Shaped Living (18' × 14')",
      roomName: "L-Shaped Living Room",
      roomShape: "l-shape",
      roomLengthMm: 18 * MM_PER_FOOT,
      roomWidthMm: 14 * MM_PER_FOOT,
      cutoutLengthMm: 6 * MM_PER_FOOT,
      cutoutWidthMm: 5 * MM_PER_FOOT,
      ceilingHeightMm: 9 * MM_PER_FOOT,
      doorCount: 2,
      windowCount: 3,
    },
  ],
  uk: [
    {
      id: "uk-double-bed",
      label: "Double Bedroom (4.2m × 3.6m)",
      roomName: "Double Bedroom Refurb",
      roomShape: "rect",
      roomLengthMm: 4200,
      roomWidthMm: 3600,
      cutoutLengthMm: 0,
      cutoutWidthMm: 0,
      ceilingHeightMm: 2400,
      doorCount: 1,
      windowCount: 1,
    },
    {
      id: "uk-kitchen-diner",
      label: "L-Shape Kitchen-Diner (5.4m × 4.0m)",
      roomName: "Kitchen-Diner Refurb",
      roomShape: "l-shape",
      roomLengthMm: 5400,
      roomWidthMm: 4000,
      cutoutLengthMm: 2000,
      cutoutWidthMm: 1500,
      ceilingHeightMm: 2400,
      doorCount: 2,
      windowCount: 2,
    },
  ],
  eu: [
    {
      id: "eu-living",
      label: "Wohnzimmer / Living (5.0m × 4.0m)",
      roomName: "Living Room Renovation",
      roomShape: "rect",
      roomLengthMm: 5000,
      roomWidthMm: 4000,
      cutoutLengthMm: 0,
      cutoutWidthMm: 0,
      ceilingHeightMm: 2600,
      doorCount: 1,
      windowCount: 2,
    },
    {
      id: "eu-l-studio",
      label: "L-Shaped Room (6.0m × 4.5m)",
      roomName: "L-Shaped Apartment Room",
      roomShape: "l-shape",
      roomLengthMm: 6000,
      roomWidthMm: 4500,
      cutoutLengthMm: 2200,
      cutoutWidthMm: 1800,
      ceilingHeightMm: 2600,
      doorCount: 2,
      windowCount: 2,
    },
  ],
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

export function createDefaultRoomProjectInput(
  market: MarketStandard,
  unitSystem?: UnitSystem,
): RoomProjectInput {
  const preset = REGION_PRESETS[market];
  const isUs = market === "us";
  const starter = ROOM_PROJECT_PRESETS[market][0]!;
  return {
    roomName: starter.roomName,
    marketStandard: market,
    unitSystem: unitSystem ?? preset.unitSystem,
    scenario: "recommended",
    roomShape: starter.roomShape,
    roomLengthMm: starter.roomLengthMm,
    roomWidthMm: starter.roomWidthMm,
    cutoutLengthMm: starter.cutoutLengthMm,
    cutoutWidthMm: starter.cutoutWidthMm,
    ceilingHeightMm: starter.ceilingHeightMm,
    doorCount: starter.doorCount,
    windowCount: starter.windowCount,
    doorWidthMm: isUs ? 36 * MM_PER_INCH : 830,
    doorHeightMm: isUs ? 80 * MM_PER_INCH : 2000,
    windowWidthMm: isUs ? 36 * MM_PER_INCH : 1200,
    windowHeightMm: isUs ? 48 * MM_PER_INCH : 1200,
    trades: {
      framing: false,
      drywall: true,
      insulation: false,
      paint: true,
      flooring: false,
      tile: true,
      baseboard: true,
      lighting: false,
    },
    drywallIncludeCeiling: false,
    drywallIncludeFraming: false,
    paintCoats: 2,
    paintIncludeCeiling: true,
    paintIncludePrimer: true,
    tilePattern: "offset-half",
    baseboardIncludeCasing: true,
  };
}

/**
 * Rookberry Pro Single-Measurement Multi-Trade Engine:
 * Takes ONE SI room measurement and feeds the exact same dimensions & openings into
 * Drywall, Paint, Tile/Flooring, and Baseboard Trim with zero duplicated trade formulas.
 */
export function computeRoomProject(raw: RoomProjectInput): RoomProjectResult {
  const market = raw.marketStandard;
  const unitSystem = raw.unitSystem;
  const cfg = REGION_PRESETS[market];

  const roomLengthMm = clamp(raw.roomLengthMm, 1200, 30_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 1200, 30_000);
  const ceilingHeightMm = clamp(raw.ceilingHeightMm, 1800, 6000);
  const roomShape: RoomProjectShape = raw.roomShape === "l-shape" ? "l-shape" : "rect";
  const cutoutLengthMm =
    roomShape === "l-shape"
      ? clamp(raw.cutoutLengthMm || Math.round(roomLengthMm * 0.35), 300, Math.max(300, roomLengthMm - 600))
      : 0;
  const cutoutWidthMm =
    roomShape === "l-shape"
      ? clamp(raw.cutoutWidthMm || Math.round(roomWidthMm * 0.35), 300, Math.max(300, roomWidthMm - 600))
      : 0;

  const doorCount = Math.max(0, Math.min(12, Math.round(raw.doorCount)));
  const windowCount = Math.max(0, Math.min(20, Math.round(raw.windowCount)));
  const doorWidthMm = clamp(raw.doorWidthMm, 500, 2400);
  const doorHeightMm = clamp(raw.doorHeightMm, 1500, ceilingHeightMm);
  const windowWidthMm = clamp(raw.windowWidthMm, 400, 4000);
  const windowHeightMm = clamp(raw.windowHeightMm, 400, ceilingHeightMm);

  const tradesEnabled: Record<RoomTradeId, boolean> = {
    framing: Boolean(raw.trades?.framing),
    drywall: Boolean(raw.trades?.drywall),
    insulation: Boolean(raw.trades?.insulation),
    paint: Boolean(raw.trades?.paint),
    flooring: Boolean(raw.trades?.flooring),
    tile: Boolean(raw.trades?.tile),
    baseboard: Boolean(raw.trades?.baseboard),
    lighting: Boolean(raw.trades?.lighting),
  };

  const normalized: RoomProjectInput = {
    ...raw,
    trades: tradesEnabled,
    roomLengthMm,
    roomWidthMm,
    ceilingHeightMm,
    roomShape,
    cutoutLengthMm,
    cutoutWidthMm,
    doorCount,
    windowCount,
    doorWidthMm,
    doorHeightMm,
    windowWidthMm,
    windowHeightMm,
  };

  // Shared SI geometry
  const boundingFloorM2 = (roomLengthMm * roomWidthMm) / 1_000_000;
  const cutoutFloorM2 = (cutoutLengthMm * cutoutWidthMm) / 1_000_000;
  const floorAreaM2 = Math.max(0.5, boundingFloorM2 - cutoutFloorM2);
  const ceilingAreaM2 = floorAreaM2;
  // Any rectilinear L-shape has the exact same wall perimeter as its bounding rectangle.
  const perimeterM = (2 * (roomLengthMm + roomWidthMm)) / 1000;
  const grossWallAreaM2 = perimeterM * (ceilingHeightMm / 1000);
  const rawOpeningsM2 =
    (doorCount * doorWidthMm * doorHeightMm + windowCount * windowWidthMm * windowHeightMm) /
    1_000_000;
  const openingsAreaM2 = Math.min(rawOpeningsM2, grossWallAreaM2);
  const netWallAreaM2 = Math.max(0, grossWallAreaM2 - openingsAreaM2);

  const geometry: RoomProjectGeometry = {
    floorAreaM2: round2(floorAreaM2),
    ceilingAreaM2: round2(ceilingAreaM2),
    perimeterM: round2(perimeterM),
    grossWallAreaM2: round2(grossWallAreaM2),
    openingsAreaM2: round2(openingsAreaM2),
    netWallAreaM2: round2(netWallAreaM2),
    noWallArea: netWallAreaM2 === 0,
  };

  const trades: RoomTradeTakeoff[] = [];

  // 1. Wall Framing
  const totalWallPerimMm = 2 * (roomLengthMm + roomWidthMm);
  const framingOpenings: FramingOpeningInput[] = [];
  let cursorMm = 450;
  for (let i = 0; i < doorCount; i++) {
    if (cursorMm + doorWidthMm + 250 <= totalWallPerimMm) {
      framingOpenings.push({
        id: `rp-fr-door-${i}`,
        kind: "door",
        offsetMm: cursorMm,
        widthMm: doorWidthMm,
        heightMm: Math.min(doorHeightMm, ceilingHeightMm - 250),
        sillHeightMm: 0,
      });
      cursorMm += doorWidthMm + 450;
    }
  }
  for (let i = 0; i < windowCount; i++) {
    if (cursorMm + windowWidthMm + 250 <= totalWallPerimMm) {
      framingOpenings.push({
        id: `rp-fr-win-${i}`,
        kind: "window",
        offsetMm: cursorMm,
        widthMm: windowWidthMm,
        heightMm: Math.min(windowHeightMm, ceilingHeightMm - 500),
        sillHeightMm: Math.min(850, Math.max(200, Math.round(ceilingHeightMm * 0.3))),
      });
      cursorMm += windowWidthMm + 450;
    }
  }
  const framingInput = {
    ...createDefaultFramingInput(market, unitSystem),
    wallLengthMm: totalWallPerimMm,
    wallHeightMm: ceilingHeightMm,
    openings: framingOpenings,
    includeInsulation: false,
    scenario: raw.scenario,
  };
  const framingRes = computeFraming(framingInput);
  const framingMaterials = framingRes.materials.map((m) => ({ ...m, id: `rp-framing-${m.id}` }));
  trades.push({
    id: "framing",
    title: "Wall Stud Framing & Sheathing",
    badge: `${framingInput.studSize} @ ${Math.round(framingInput.studSpacingMm)} mm`,
    enabled: tradesEnabled.framing,
    headlineMetric: `${framingRes.totalStudSticks} studs`,
    summary: `${framingOpenings.length < doorCount + windowCount ? "Some openings do not fit. Check manually. " : ""}Perimeter ${formatLinear(totalWallPerimMm / 1000, unitSystem)} · ${framingRes.platePieces} plates + ${framingRes.sheathingSheets} sheathing`,
    deepLinkHref: `/calculators/wall-framing-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: framingInput }))}`,
    materials: framingMaterials,
    estimatedCost: round2(framingMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0)),
  });

  // 2. Drywall
  const drywallOpenings: DrywallOpeningInput[] = [];
  if (doorCount > 0) {
    drywallOpenings.push({
      id: "rm-doors",
      label: "Doors",
      widthMm: doorWidthMm,
      heightMm: doorHeightMm,
      count: doorCount,
    });
  }
  if (windowCount > 0) {
    drywallOpenings.push({
      id: "rm-windows",
      label: "Windows",
      widthMm: windowWidthMm,
      heightMm: windowHeightMm,
      count: windowCount,
    });
  }
  if (raw.drywallIncludeCeiling && roomShape === "l-shape" && cutoutLengthMm > 0 && cutoutWidthMm > 0) {
    drywallOpenings.push({
      id: "rm-l-ceiling-cutout",
      label: "L-Shape Ceiling Cutout",
      widthMm: cutoutLengthMm,
      heightMm: cutoutWidthMm,
      count: 1,
    });
  }
  const drywallInput = {
    ...createDefaultDrywallInput(market, unitSystem),
    scope: (raw.drywallIncludeCeiling ? "room-and-ceiling" : "room-walls") as
      | "room-walls"
      | "room-and-ceiling",
    wallLengthMm: roomLengthMm,
    roomWidthMm,
    wallHeightMm: ceilingHeightMm,
    openings: drywallOpenings,
    includeFraming: raw.drywallIncludeFraming && !tradesEnabled.framing,
    outsideCornersCount: roomShape === "l-shape" ? 1 : 0,
    includeFinishing: true,
    scenario: raw.scenario,
  };
  const drywallRes = computeDrywall(drywallInput);
  const drywallMaterials = drywallRes.materials
    .filter(item => !(item.id === "drywall-primer" && tradesEnabled.paint && raw.paintIncludePrimer &&
      (!raw.drywallIncludeCeiling || raw.paintIncludeCeiling)))
    .map((m) => ({ ...m, id: `rp-drywall-${m.id}` }));
  trades.push({
    id: "drywall",
    title: market === "uk" ? "Plasterboard & Drylining" : "Drywall & Finishing",
    badge: raw.drywallIncludeCeiling ? "Walls & Ceiling" : "Walls only",
    enabled: tradesEnabled.drywall,
    headlineMetric: `${drywallRes.activeScenario.purchaseSheets} ${drywallRes.activeScenario.purchaseSheets === 1 ? "sheet" : "sheets"}`,
    summary: `Coverage ${formatArea(drywallRes.geometry.totalCoverageAreaM2, unitSystem)} · ${drywallInput.scope === "room-and-ceiling" ? "Walls + Ceiling" : "Walls only"}`,
    deepLinkHref: `/calculators/drywall-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: drywallInput }))}`,
    materials: drywallMaterials,
    estimatedCost: round2(
      drywallMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0),
    ),
  });

  // 3. Thermal & Acoustic Insulation
  const insInput = {
    ...createDefaultInsulationInput(market, unitSystem),
    application: "wall" as const,
    areaLengthMm: totalWallPerimMm,
    includeBaffles: false,
    includeWireSupports: false,
    areaWidthMm: ceilingHeightMm,
    openingsAreaM2,
    scenario: raw.scenario,
  };
  const insRes = computeInsulation(insInput);
  const insMaterials = insRes.materials.map((m) => ({ ...m, id: `rp-ins-${m.id}` }));
  trades.push({
    id: "insulation",
    title: "Wall & Cavity Insulation",
    badge: `R-${insRes.rValueUs} / U=${insRes.uValueWm2K}`,
    enabled: tradesEnabled.insulation,
    headlineMetric: `${insRes.activeScenario.purchasePacks} ${insRes.spec.packUnitLabel}s`,
    summary: `Net walls ${formatArea(netWallAreaM2, unitSystem)} · ${insRes.spec.shortLabel}`,
    deepLinkHref: `/calculators/insulation-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: insInput }))}`,
    materials: insMaterials,
    estimatedCost: round2(insMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0)),
  });

  // 4. Paint & Primer
  const paintInput = {
    ...createDefaultPaintInput(market, unitSystem),
    roomLengthMm,
    roomWidthMm,
    wallHeightMm: ceilingHeightMm,
    doorCount,
    windowCount,
    measuredRoom: { roomLengthMm, roomWidthMm, wallHeightMm: ceilingHeightMm, openingsAreaM2, ceilingAreaM2, doorCount, windowCount },
    coats: raw.paintCoats,
    includeCeiling: raw.paintIncludeCeiling,
    includePrimer: raw.paintIncludePrimer,
    accentWall: false,
    scenario: raw.scenario,
  };
  const paintRes = computePaint(paintInput);
  const paintMaterials = paintRes.materials.map((m) => ({ ...m, id: `rp-paint-${m.id}` }));
  trades.push({
    id: "paint",
    title: "Paint & Primer",
    badge: `${raw.paintCoats} Coats`,
    enabled: tradesEnabled.paint,
    headlineMetric: paintRes.wallPaintPlan.displayName || "1 can",
    summary: `Net walls ${formatArea(paintRes.netWallAreaM2, unitSystem)}${raw.paintIncludeCeiling ? ` + ceiling ${formatArea(ceilingAreaM2, unitSystem)}` : ""}`,
    deepLinkHref: `/calculators/paint-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: paintInput }))}`,
    materials: paintMaterials,
    estimatedCost: round2(
      paintMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0),
    ),
  });

  // 5. LVP / Hardwood / Laminate Flooring
  const floorInput = {
    ...createDefaultFlooringInput(market, unitSystem),
    roomShape: roomShape === "l-shape" ? ("l_shape" as const) : ("rect" as const),
    roomLengthMm,
    roomWidthMm,
    cutoutLengthMm,
    cutoutWidthMm,
    doorwayCount: doorCount,
    wasteMode: raw.scenario,
  };
  const floorRes = computeFlooring(floorInput);
  const floorMaterials: MaterialLineItem[] = floorRes.materials.map((m) => ({
    id: `rp-floor-${m.id}`,
    category: m.category === "fasteners" ? "fasteners" : m.category === "finishing" ? "finishing" : "sheets",
    name: m.name,
    subtitle: m.packSizeLabel,
    exactQtyLabel: m.exactQtyLabel,
    purchaseCount: m.purchaseCount,
    purchaseUnitLabel: m.purchaseUnitLabel,
    packSizeLabel: m.packSizeLabel,
    defaultUnitPrice: m.defaultUnitPrice,
    affiliateQuery: m.name,
  }));
  trades.push({
    id: "flooring",
    title: "Hardwood / LVP Flooring",
    badge: floorRes.preset.shortLabel,
    enabled: tradesEnabled.flooring,
    headlineMetric: `${floorRes.boxesToOrder} ${floorRes.boxesToOrder === 1 ? "box" : "boxes"}`,
    summary: `Floor ${formatArea(floorAreaM2, unitSystem)} · ${floorRes.underlaymentRolls} underlay rolls + trims`,
    deepLinkHref: `/calculators/flooring-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: floorInput }))}`,
    materials: floorMaterials,
    estimatedCost: round2(floorMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0)),
  });

  // 6. Floor Tile (uses exact L-shape net floor area when roomShape === "l-shape")
  const effectiveTileLengthMm =
    roomShape === "l-shape"
      ? (floorAreaM2 * 1_000_000) / roomWidthMm
      : roomLengthMm;
  const tileInput = {
    ...createDefaultTileInput(market, unitSystem),
    roomLengthMm: effectiveTileLengthMm,
    roomWidthMm,
    pattern: raw.tilePattern,
    scenario: raw.scenario,
  };
  const tileRes = computeTile(tileInput);
  const tileMaterials = tileRes.materials.map((m) => ({ ...m, id: `rp-tile-${m.id}` }));
  trades.push({
    id: "tile",
    title: "Floor Tile & Setting Materials",
    badge: raw.tilePattern,
    enabled: tradesEnabled.tile,
    headlineMetric: `${tileRes.activeScenario.purchaseBoxes} ${tileRes.activeScenario.purchaseBoxes === 1 ? "box" : "boxes"}`,
    summary: `${roomShape === "l-shape" ? "Equal-area rectangle, verify cuts. " : ""}Floor ${formatArea(floorAreaM2, unitSystem)} · ${tileRes.activeScenario.purchaseTiles} tiles + adhesive & grout`,
    deepLinkHref: `/calculators/tile-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: tileInput }))}`,
    materials: tileMaterials,
    estimatedCost: round2(
      tileMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0),
    ),
  });

  // 7. Baseboard & Door Casing Trim
  const trimInput = {
    ...createDefaultBaseboardTrimInput(market, unitSystem),
    roomShape,
    roomLengthMm,
    roomWidthMm,
    cutoutLengthMm,
    cutoutWidthMm,
    doorCount,
    doorWidthMm,
    doorHeightMm,
    includeDoorCasing: raw.baseboardIncludeCasing,
    scenario: raw.scenario,
  };
  const trimRes = computeBaseboardTrim(trimInput);
  const trimMaterials = trimRes.materials.map((m) => ({ ...m, id: `rp-trim-${m.id}` }));
  trades.push({
    id: "baseboard",
    title: market === "uk" ? "Skirting Board & Architrave" : "Baseboard & Door Casing",
    badge: `${trimRes.insideCorners} in / ${trimRes.outsideCorners} out`,
    enabled: tradesEnabled.baseboard,
    headlineMetric: `${trimRes.materials[0]?.purchaseCount ?? 0} ${trimRes.materials[0]?.purchaseUnitLabel ?? "sticks"}`,
    summary: `Net run ${formatLinear(trimRes.netLinearM, unitSystem)} · 1D cut list optimized`,
    deepLinkHref: `/calculators/baseboard-trim-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: trimInput }))}`,
    materials: trimMaterials,
    estimatedCost: round2(
      trimMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0),
    ),
  });

  // 8. Recessed Lighting Layout
  const lightInput = {
    ...createDefaultLightingInput(market, unitSystem),
    roomLengthMm,
    roomWidthMm,
    ceilingHeightMm,
  };
  const lightRes = computeLighting(lightInput, floorAreaM2);
  const lightMaterials = lightRes.materials.map((m) => ({ ...m, id: `rp-light-${m.id}` }));
  trades.push({
    id: "lighting",
    title: "Recessed Ceiling Lighting",
    badge: roomShape === "l-shape" ? "Net area, check layout" : `${lightRes.columns}×${lightRes.rows} grid`,
    enabled: tradesEnabled.lighting,
    headlineMetric: `${lightRes.actualCount} fixtures`,
    summary: `Target ${lightRes.targetLux} lx · ~${lightRes.achievedLux} lx achieved + dimmer & cable`,
    deepLinkHref: `/tools/lighting-layout-calculator?s=${encodeURIComponent(encodeShareState({ v: 1, input: lightInput }))}`,
    materials: lightMaterials,
    estimatedCost: round2(lightMaterials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0)),
  });

  if (!netWallAreaM2) {
    for (const trade of trades) {
      if (["framing", "drywall", "paint", "insulation", "baseboard"].includes(trade.id)) {
        trade.materials = [];
        trade.estimatedCost = 0;
        trade.headlineMetric = "Check openings";
        trade.summary = "No net wall area. Wall-related trades are excluded until dimensions are corrected.";
      }
    }
  }
  const combinedMaterials = trades.filter((t) => t.enabled).flatMap((t) => t.materials);
  const estimatedTotalCost = round2(
    trades.filter((t) => t.enabled).reduce((s, t) => s + t.estimatedCost, 0),
  );

  return {
    input: normalized,
    currencyCode: cfg.currency,
    currencySymbol: cfg.currencySymbol,
    geometry,
    trades,
    combinedMaterials,
    estimatedTotalCost,
  };
}
