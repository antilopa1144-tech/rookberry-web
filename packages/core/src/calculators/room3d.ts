import { purchaseCeil } from "../engine/packaging";
import { getTerminology, REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import { pickOptimalContainers } from "../engine/packaging";
import { DRYWALL_STANDARDS } from "../standards/materials";
import { TILE_STANDARDS } from "../layouts/tile";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatLinear, formatLiquid, formatMm, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type RoomFloorFinish = "tile" | "lvp" | "hardwood";
export type RoomWallFinish = "paint" | "bathroom-tile" | "wood-slats";
export type WallCardinal = "north" | "south" | "east" | "west";
export type RoomShape3D = "rect" | "l-shape";

export interface RoomOpening3D {
  id: string;
  kind: "door" | "window";
  wall: WallCardinal;
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
}

export interface Room3DInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  roomShape?: RoomShape3D;
  roomLengthMm: number;
  roomWidthMm: number;
  cutoutLengthMm?: number;
  cutoutWidthMm?: number;
  ceilingHeightMm: number;
  openings: RoomOpening3D[];
  floorFinish: RoomFloorFinish;
  wallFinish: RoomWallFinish;
  paintCoats: 2 | 3;
  scenario: ScenarioId;
}

export interface Room3DResult {
  input: Room3DInput;
  floorAreaM2: number;
  grossWallAreaM2: number;
  openingsAreaM2: number;
  netWallAreaM2: number;
  perimeterM: number;
  baseboardRunM: number;
  materials: MaterialLineItem[];
  warnings: string[];
  mathProof: MathProofStep[];
}

export interface Room3DPreset {
  id: string;
  label: string;
  roomShape?: RoomShape3D;
  roomLengthMm: number;
  roomWidthMm: number;
  cutoutLengthMm?: number;
  cutoutWidthMm?: number;
  ceilingHeightMm: number;
  floorFinish: RoomFloorFinish;
  wallFinish: RoomWallFinish;
  openings: RoomOpening3D[];
}

export const ROOM3D_PRESETS: Record<MarketStandard, Room3DPreset[]> = {
  us: [
    {
      id: "us-bath-5x8",
      label: "5×8 Full Bathroom",
      roomLengthMm: 8 * MM_PER_FOOT,
      roomWidthMm: 5 * MM_PER_FOOT,
      ceilingHeightMm: 8 * MM_PER_FOOT,
      floorFinish: "tile",
      wallFinish: "bathroom-tile",
      openings: [
        {
          id: "door-1",
          kind: "door",
          wall: "north",
          offsetMm: 12 * MM_PER_INCH,
          widthMm: 30 * MM_PER_INCH,
          heightMm: 80 * MM_PER_INCH,
          sillHeightMm: 0,
        },
        {
          id: "win-1",
          kind: "window",
          wall: "east",
          offsetMm: 14 * MM_PER_INCH,
          widthMm: 30 * MM_PER_INCH,
          heightMm: 36 * MM_PER_INCH,
          sillHeightMm: 42 * MM_PER_INCH,
        },
      ],
    },
    {
      id: "us-bedroom-10x12",
      label: "10×12 Bedroom (LVP + Paint)",
      roomLengthMm: 12 * MM_PER_FOOT,
      roomWidthMm: 10 * MM_PER_FOOT,
      ceilingHeightMm: 8 * MM_PER_FOOT,
      floorFinish: "lvp",
      wallFinish: "paint",
      openings: [
        {
          id: "door-1",
          kind: "door",
          wall: "north",
          offsetMm: 16 * MM_PER_INCH,
          widthMm: 36 * MM_PER_INCH,
          heightMm: 80 * MM_PER_INCH,
          sillHeightMm: 0,
        },
        {
          id: "win-1",
          kind: "window",
          wall: "east",
          offsetMm: 32 * MM_PER_INCH,
          widthMm: 48 * MM_PER_INCH,
          heightMm: 48 * MM_PER_INCH,
          sillHeightMm: 30 * MM_PER_INCH,
        },
      ],
    },
    {
      id: "us-living-12x16",
      label: "12×16 Living Room (Hardwood)",
      roomLengthMm: 16 * MM_PER_FOOT,
      roomWidthMm: 12 * MM_PER_FOOT,
      ceilingHeightMm: 9 * MM_PER_FOOT,
      floorFinish: "hardwood",
      wallFinish: "wood-slats",
      openings: [
        {
          id: "door-1",
          kind: "door",
          wall: "north",
          offsetMm: 20 * MM_PER_INCH,
          widthMm: 42 * MM_PER_INCH,
          heightMm: 80 * MM_PER_INCH,
          sillHeightMm: 0,
        },
        {
          id: "win-1",
          kind: "window",
          wall: "west",
          offsetMm: 30 * MM_PER_INCH,
          widthMm: 60 * MM_PER_INCH,
          heightMm: 54 * MM_PER_INCH,
          sillHeightMm: 28 * MM_PER_INCH,
        },
      ],
    },
    {
      id: "us-l-kitchen-14x16",
      label: "14×16 L-Shaped Kitchen/Living",
      roomShape: "l-shape",
      roomLengthMm: 16 * MM_PER_FOOT,
      roomWidthMm: 14 * MM_PER_FOOT,
      cutoutLengthMm: 6 * MM_PER_FOOT,
      cutoutWidthMm: 5 * MM_PER_FOOT,
      ceilingHeightMm: 9 * MM_PER_FOOT,
      floorFinish: "lvp",
      wallFinish: "paint",
      openings: [
        {
          id: "door-1",
          kind: "door",
          wall: "west",
          offsetMm: 20 * MM_PER_INCH,
          widthMm: 36 * MM_PER_INCH,
          heightMm: 80 * MM_PER_INCH,
          sillHeightMm: 0,
        },
        {
          id: "win-1",
          kind: "window",
          wall: "north",
          offsetMm: 36 * MM_PER_INCH,
          widthMm: 60 * MM_PER_INCH,
          heightMm: 48 * MM_PER_INCH,
          sillHeightMm: 36 * MM_PER_INCH,
        },
      ],
    },
  ],
  uk: [
    {
      id: "uk-bath-24x18",
      label: "2.4×1.8 m Bathroom",
      roomLengthMm: 2400,
      roomWidthMm: 1800,
      ceilingHeightMm: 2400,
      floorFinish: "tile",
      wallFinish: "bathroom-tile",
      openings: [
        { id: "door-1", kind: "door", wall: "north", offsetMm: 300, widthMm: 762, heightMm: 1981, sillHeightMm: 0 },
        { id: "win-1", kind: "window", wall: "east", offsetMm: 400, widthMm: 800, heightMm: 1000, sillHeightMm: 1000 },
      ],
    },
    {
      id: "uk-bedroom-4x32",
      label: "4.0×3.2 m Bedroom",
      roomLengthMm: 4000,
      roomWidthMm: 3200,
      ceilingHeightMm: 2400,
      floorFinish: "lvp",
      wallFinish: "paint",
      openings: [
        { id: "door-1", kind: "door", wall: "north", offsetMm: 400, widthMm: 838, heightMm: 1981, sillHeightMm: 0 },
        { id: "win-1", kind: "window", wall: "east", offsetMm: 900, widthMm: 1400, heightMm: 1200, sillHeightMm: 850 },
      ],
    },
    {
      id: "uk-l-living-45x50",
      label: "4.5×5.0 m L-Shaped Kitchen",
      roomShape: "l-shape",
      roomLengthMm: 5000,
      roomWidthMm: 4500,
      cutoutLengthMm: 2000,
      cutoutWidthMm: 1700,
      ceilingHeightMm: 2450,
      floorFinish: "tile",
      wallFinish: "paint",
      openings: [
        { id: "door-1", kind: "door", wall: "west", offsetMm: 450, widthMm: 838, heightMm: 1981, sillHeightMm: 0 },
        { id: "win-1", kind: "window", wall: "north", offsetMm: 900, widthMm: 1600, heightMm: 1200, sillHeightMm: 850 },
      ],
    },
  ],
  eu: [
    {
      id: "eu-bath-25x20",
      label: "2.5×2.0 m Bathroom",
      roomLengthMm: 2500,
      roomWidthMm: 2000,
      ceilingHeightMm: 2600,
      floorFinish: "tile",
      wallFinish: "bathroom-tile",
      openings: [
        { id: "door-1", kind: "door", wall: "north", offsetMm: 300, widthMm: 800, heightMm: 2000, sillHeightMm: 0 },
        { id: "win-1", kind: "window", wall: "east", offsetMm: 450, widthMm: 900, heightMm: 1100, sillHeightMm: 1050 },
      ],
    },
    {
      id: "eu-living-45x36",
      label: "4.5×3.6 m Living Room",
      roomLengthMm: 4500,
      roomWidthMm: 3600,
      ceilingHeightMm: 2600,
      floorFinish: "hardwood",
      wallFinish: "paint",
      openings: [
        { id: "door-1", kind: "door", wall: "north", offsetMm: 400, widthMm: 900, heightMm: 2100, sillHeightMm: 0 },
        { id: "win-1", kind: "window", wall: "west", offsetMm: 900, widthMm: 1600, heightMm: 1300, sillHeightMm: 900 },
      ],
    },
    {
      id: "eu-l-wohnkueche",
      label: "5.2×4.8 m L-Wohnküche",
      roomShape: "l-shape",
      roomLengthMm: 5200,
      roomWidthMm: 4800,
      cutoutLengthMm: 2100,
      cutoutWidthMm: 1800,
      ceilingHeightMm: 2600,
      floorFinish: "hardwood",
      wallFinish: "paint",
      openings: [
        { id: "door-1", kind: "door", wall: "west", offsetMm: 500, widthMm: 900, heightMm: 2100, sillHeightMm: 0 },
        { id: "win-1", kind: "window", wall: "north", offsetMm: 1000, widthMm: 1800, heightMm: 1300, sillHeightMm: 900 },
      ],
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

export function createDefaultRoom3dInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): Room3DInput {
  const preset = ROOM3D_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    roomShape: preset.roomShape ?? "rect",
    roomLengthMm: preset.roomLengthMm,
    roomWidthMm: preset.roomWidthMm,
    cutoutLengthMm: preset.cutoutLengthMm ?? 0,
    cutoutWidthMm: preset.cutoutWidthMm ?? 0,
    ceilingHeightMm: preset.ceilingHeightMm,
    openings: preset.openings.map((o) => ({ ...o })),
    floorFinish: preset.floorFinish,
    wallFinish: preset.wallFinish,
    paintCoats: 2,
    scenario: "recommended",
  };
}

interface Rect2D {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

/** Exact union area of axis-aligned 2D rectangles in mm² via X-sweep */
function computeRectUnionAreaMm2(rects: Rect2D[]): number {
  if (rects.length === 0) return 0;
  const xs = [...new Set(rects.flatMap((r) => [r.x1, r.x2]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const lx = xs[i]!;
    const rx = xs[i + 1]!;
    if (rx <= lx) continue;
    const yIntervals = rects
      .filter((r) => r.x1 <= lx && r.x2 >= rx)
      .map((r) => [r.y1, r.y2] as const)
      .sort((a, b) => a[0] - b[0]);
    let mergedY = 0;
    let curStart = -1;
    let curEnd = -1;
    for (const [y1, y2] of yIntervals) {
      if (curEnd < 0) {
        curStart = y1;
        curEnd = y2;
      } else if (y1 <= curEnd) {
        curEnd = Math.max(curEnd, y2);
      } else {
        mergedY += curEnd - curStart;
        curStart = y1;
        curEnd = y2;
      }
    }
    if (curEnd >= 0) mergedY += curEnd - curStart;
    area += (rx - lx) * mergedY;
  }
  return area;
}

/** Exact 1D union length of intervals in mm */
function computeIntervalUnionMm(intervals: Array<[number, number]>): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let curStart = sorted[0]![0];
  let curEnd = sorted[0]![1];
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i]!;
    if (s <= curEnd) {
      curEnd = Math.max(curEnd, e);
    } else {
      total += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  return total + (curEnd - curStart);
}

function estimateContainerUnitPrice(
  plan: ReturnType<typeof pickOptimalContainers>,
  isUs: boolean,
  baseStdCanPrice: number,
): number {
  if (plan.totalContainers <= 0) return baseStdCanPrice;
  const stdSizeL = isUs ? 3.78541 : 2.5;
  const avgContainerL = plan.totalVolume / plan.totalContainers;
  const ratio = avgContainerL / stdSizeL;
  // Bulk containers (e.g. 5 gal / 10 L) carry ~15% per-liter discount vs single cans
  const bulkFactor = ratio >= 3.5 ? 0.84 : ratio >= 1.8 ? 0.9 : 1;
  return Math.max(12, Math.round(baseStdCanPrice * ratio * bulkFactor));
}

export function computeRoom3d(raw: Room3DInput): Room3DResult {
  const terms = getTerminology(raw.marketStandard);
  const dwStd = DRYWALL_STANDARDS[raw.marketStandard];
  const tileStd = TILE_STANDARDS[raw.marketStandard];
  const isUs = raw.marketStandard === "us";

  const roomShape: RoomShape3D = raw.roomShape ?? "rect";
  const roomLengthMm = clamp(raw.roomLengthMm, 1200, 15_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 1200, 15_000);
  const cutoutLengthMm =
    roomShape === "l-shape"
      ? clamp(raw.cutoutLengthMm || Math.round(roomLengthMm * 0.35), 300, Math.max(300, roomLengthMm - 600))
      : 0;
  const cutoutWidthMm =
    roomShape === "l-shape"
      ? clamp(raw.cutoutWidthMm || Math.round(roomWidthMm * 0.35), 300, Math.max(300, roomWidthMm - 600))
      : 0;
  const ceilingHeightMm = clamp(raw.ceilingHeightMm, 1800, 5_000);

  const boundingAreaM2 = (roomLengthMm * roomWidthMm) / 1_000_000;
  const cutoutAreaM2 = (cutoutLengthMm * cutoutWidthMm) / 1_000_000;
  const floorAreaM2 = Math.max(0.5, boundingAreaM2 - cutoutAreaM2);
  // Any rectilinear L-shape has the exact same outer wall perimeter as its bounding rectangle
  const perimeterMm = 2 * (roomLengthMm + roomWidthMm);
  const grossWallAreaM2 = (perimeterMm * ceilingHeightMm) / 1_000_000;

  type WallKey = RoomOpening3D["wall"];
  const warnings: string[] = [];
  const wallRects: Record<WallKey, Rect2D[]> = { north: [], south: [], east: [], west: [] };
  const wallDoorSpans: Record<WallKey, Array<[number, number]>> = {
    north: [],
    south: [],
    east: [],
    west: [],
  };

  let rawSumAreaMm2 = 0;
  let clippedCount = 0;

  for (const op of raw.openings) {
    const wallLen = op.wall === "north" || op.wall === "south" ? roomLengthMm : roomWidthMm;
    const rawSill = op.kind === "door" ? 0 : Math.max(0, op.sillHeightMm);
    const rawX1 = op.offsetMm;
    const rawX2 = op.offsetMm + op.widthMm;
    const rawY1 = rawSill;
    const rawY2 = rawSill + op.heightMm;

    const x1 = clamp(rawX1, 0, wallLen);
    const x2 = clamp(rawX2, x1, wallLen);
    const y1 = clamp(rawY1, 0, ceilingHeightMm);
    const y2 = clamp(rawY2, y1, ceilingHeightMm);

    if (x1 > rawX1 + 1 || x2 < rawX2 - 1 || y2 < rawY2 - 1) {
      clippedCount += 1;
    }

    if (x2 > x1 && y2 > y1) {
      wallRects[op.wall].push({ x1, x2, y1, y2 });
      rawSumAreaMm2 += (x2 - x1) * (y2 - y1);
      if (op.kind === "door" && y1 <= 50) {
        wallDoorSpans[op.wall].push([x1, x2]);
      }
    }
  }

  let unionAreaMm2 = 0;
  let doorWidthsMm = 0;
  for (const side of ["north", "south", "east", "west"] as const) {
    unionAreaMm2 += computeRectUnionAreaMm2(wallRects[side]);
    doorWidthsMm += computeIntervalUnionMm(wallDoorSpans[side]);
  }

  if (rawSumAreaMm2 - unionAreaMm2 > 1000) {
    warnings.push(
      "Overlapping openings detected on the same wall — wall deductions use exact geometric union (no double-subtraction).",
    );
  }
  if (clippedCount > 0) {
    warnings.push(
      `${clippedCount} opening${clippedCount > 1 ? "s extend" : " extends"} past a wall edge or ceiling height and ${clippedCount > 1 ? "were" : "was"} clipped to wall bounds.`,
    );
  }

  const openingsAreaM2 = Math.min(unionAreaMm2 / 1_000_000, grossWallAreaM2);
  const netWallAreaM2 = Math.max(0, grossWallAreaM2 - openingsAreaM2);
  const baseboardRunM = Math.max(0, (perimeterMm - doorWidthsMm) / 1000);

  const wasteFactor = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const materials: MaterialLineItem[] = [];

  // 1. Floor Finish
  if (raw.floorFinish === "tile") {
    const boxM2 = tileStd.tiles[0]!.boxCoverageM2;
    const boxes = Math.max(1, purchaseCeil((floorAreaM2 * wasteFactor) / boxM2));
    const adhesiveBags = Math.max(1, purchaseCeil((floorAreaM2 * 5.5 * 1.1) / tileStd.adhesiveBagKg));
    materials.push(
      {
        id: "room-floor-tile",
        category: "sheets",
        name: `Floor Tile (${tileStd.tiles[0]!.label})`,
        subtitle: `${SCENARIOS[raw.scenario].label}`,
        exactQtyLabel: formatArea(floorAreaM2, raw.unitSystem),
        purchaseCount: boxes,
        purchaseUnitLabel: boxes === 1 ? "box" : "boxes",
        packSizeLabel: `${formatArea(boxM2, raw.unitSystem)}/box`,
        defaultUnitPrice: 0,
        affiliateQuery: "porcelain floor tile",
      },
      {
        id: "room-floor-thinset",
        category: "finishing",
        name: tileStd.adhesiveBagLabel,
        subtitle: "Floor tile bedding adhesive (+10%)",
        exactQtyLabel: formatArea(floorAreaM2, raw.unitSystem),
        purchaseCount: adhesiveBags,
        purchaseUnitLabel: adhesiveBags === 1 ? "bag" : "bags",
        packSizeLabel: tileStd.adhesiveBagLabel,
        defaultUnitPrice: 0,
        affiliateQuery: tileStd.adhesiveBagLabel,
      },
    );
  } else {
    const boxM2 = raw.floorFinish === "lvp" ? (isUs ? 2.2 : 2.1) : (isUs ? 1.85 : 1.9);
    const boxes = Math.max(1, purchaseCeil((floorAreaM2 * wasteFactor) / boxM2));
    materials.push({
      id: "room-floor-plank",
      category: "sheets",
      name: raw.floorFinish === "lvp" ? "Luxury Vinyl Plank (LVP)" : "Engineered Hardwood Flooring",
      subtitle: `${SCENARIOS[raw.scenario].label} · ${formatArea(boxes * boxM2, raw.unitSystem)} total`,
      exactQtyLabel: formatArea(floorAreaM2, raw.unitSystem),
      purchaseCount: boxes,
      purchaseUnitLabel: boxes === 1 ? "box" : "boxes",
      packSizeLabel: `${formatArea(boxM2, raw.unitSystem)}/box`,
      defaultUnitPrice: 0,
      affiliateQuery: raw.floorFinish === "lvp" ? "luxury vinyl plank flooring" : "engineered hardwood flooring",
    });
  }

  // 2. Wall Finish
  if (netWallAreaM2 === 0) {
    warnings.push("No wall finish remains after deducting openings. Check the opening dimensions.");
  } else if (raw.wallFinish === "bathroom-tile") {
    const wallBoxM2 = tileStd.tiles[0]!.boxCoverageM2;
    const boxes = Math.max(1, purchaseCeil((netWallAreaM2 * wasteFactor) / wallBoxM2));
    materials.push({
      id: "room-wall-tile",
      category: "sheets",
      name: "Bathroom Wall Tile",
      subtitle: `Net wall area ${formatArea(netWallAreaM2, raw.unitSystem)} (${SCENARIOS[raw.scenario].label})`,
      exactQtyLabel: formatArea(netWallAreaM2, raw.unitSystem),
      purchaseCount: boxes,
      purchaseUnitLabel: boxes === 1 ? "box" : "boxes",
      packSizeLabel: `${formatArea(wallBoxM2, raw.unitSystem)}/box`,
      defaultUnitPrice: 0,
      affiliateQuery: "bathroom ceramic wall tile",
    });
  } else if (raw.wallFinish === "wood-slats") {
    // Standard 2400x600mm (1.44 m²) or 8'x2' (1.486 m²) acoustic wood slat panel
    const panelM2 = isUs ? 1.486 : 1.44;
    const featureWallAreaM2 = Math.max(0, roomLengthMm * ceilingHeightMm - computeRectUnionAreaMm2(wallRects.north)) / 1_000_000;
    const panels = purchaseCeil((featureWallAreaM2 * 1.05) / panelM2);
    if (panels > 0) materials.push({
      id: "room-wall-slats",
      category: "sheets",
      name: isUs ? "Acoustic Wood Slat Panels (8' × 2')" : "Acoustic Wood Slat Panels (2400 × 600 mm)",
      subtitle: "North feature wall excluding openings (+5%)",
      exactQtyLabel: formatArea(featureWallAreaM2, raw.unitSystem),
      purchaseCount: panels,
      purchaseUnitLabel: panels === 1 ? "panel" : "panels",
      packSizeLabel: formatArea(panelM2, raw.unitSystem),
      defaultUnitPrice: 0,
      affiliateQuery: "acoustic wood slat wall panel",
    });
  } else {
    // Paint + Primer (aligned with paint.ts at 9.3 m²/L + container-scaled pricing)
    const paintLiters = ((netWallAreaM2 * raw.paintCoats) / 9.3) * wasteFactor;
    const paintPlan = pickOptimalContainers(paintLiters, dwStd.primerContainers);
    materials.push({
      id: "room-wall-paint",
      category: "finishing",
      name: `Interior Wall Paint (${raw.paintCoats} coats)`,
      subtitle: `Packaged: ${paintPlan.displayName} (${formatLiquid(paintPlan.totalVolume, raw.marketStandard)} total)`,
      exactQtyLabel: formatLiquid(paintLiters, raw.marketStandard),
      purchaseCount: paintPlan.totalContainers,
      purchaseUnitLabel: paintPlan.totalContainers === 1 ? "can" : "cans",
      packSizeLabel: paintPlan.displayName,
      defaultUnitPrice: 0,
      affiliateQuery: "interior matte wall paint",
    });
  }

  // 3. Baseboard / Skirting (exclude tiled bathroom walls)
  if (raw.wallFinish !== "bathroom-tile" && baseboardRunM > 0) {
    const stickM = isUs ? 12 * 0.3048 : 2.4;
    const sticks = Math.max(1, purchaseCeil((baseboardRunM * 1.1) / stickM));
    materials.push({
      id: "room-baseboard",
      category: "framing",
      name: `${terms.baseboard} Trim (${isUs ? "12'" : "2.4 m"})`,
      subtitle: `Room perimeter minus door widths (+10% miters)`,
      exactQtyLabel: formatLinear(baseboardRunM, raw.unitSystem),
      purchaseCount: sticks,
      purchaseUnitLabel: sticks === 1 ? "piece" : "pieces",
      packSizeLabel: isUs ? "12 ft stick" : "2.4 m length",
      defaultUnitPrice: 0,
      affiliateQuery: `${terms.baseboard} trim molding`,
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Floor area & perimeter",
      formula:
        roomShape === "l-shape"
          ? `(${formatMm(roomLengthMm, raw.unitSystem)} × ${formatMm(roomWidthMm, raw.unitSystem)}) - (${formatMm(cutoutLengthMm, raw.unitSystem)} × ${formatMm(cutoutWidthMm, raw.unitSystem)} notch)`
          : `${formatMm(roomLengthMm, raw.unitSystem)} × ${formatMm(roomWidthMm, raw.unitSystem)}`,
      result: `${formatArea(floorAreaM2, raw.unitSystem)} (Perimeter: ${formatLinear(perimeterMm / 1000, raw.unitSystem)})`,
    },
    {
      step: "2. Net wall area (minus openings)",
      formula: `${formatArea(grossWallAreaM2, raw.unitSystem)} - ${formatArea(openingsAreaM2, raw.unitSystem)}`,
      result: formatArea(netWallAreaM2, raw.unitSystem),
    },
    {
      step: "3. Baseboard run",
      formula: `${formatLinear(perimeterMm / 1000, raw.unitSystem)} - ${formatLinear(doorWidthsMm / 1000, raw.unitSystem)} doors`,
      result: formatLinear(baseboardRunM, raw.unitSystem),
    },
  ];

  return {
    input: {
      ...raw,
      roomShape,
      roomLengthMm,
      roomWidthMm,
      cutoutLengthMm,
      cutoutWidthMm,
      ceilingHeightMm,
    },
    floorAreaM2: round(floorAreaM2, 2),
    grossWallAreaM2: round(grossWallAreaM2, 2),
    openingsAreaM2: round(openingsAreaM2, 2),
    netWallAreaM2: round(netWallAreaM2, 2),
    perimeterM: round(perimeterMm / 1000, 2),
    baseboardRunM: round(baseboardRunM, 2),
    materials,
    warnings,
    mathProof,
  };
}
