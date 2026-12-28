import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import { pickOptimalContainers, purchaseCeil, type ContainerOption } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatLiquid, GAL_US_IN_LITERS, MM_PER_FOOT, QT_US_IN_LITERS } from "../units/dimension";

export type SurfaceTexture = "smooth" | "textured" | "porous";
export type PaintSheen = "matte" | "eggshell" | "satin" | "semi-gloss";
export type PrimerType = "pva_drywall" | "stain_blocking" | "bonding";

export interface PaintCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  roomLengthMm: number;
  roomWidthMm: number;
  wallHeightMm: number;
  includeCeiling: boolean;
  accentWall: boolean;
  doorCount: number;
  windowCount: number;
  surfaceTexture: SurfaceTexture;
  coats: 1 | 2 | 3;
  finishCoverageM2PerL?: number;
  includePrimer: boolean;
  includeSupplies: boolean;
  scenario: ScenarioId;
  sheen?: PaintSheen;
  primerType?: PrimerType;
  includeTrimPaint?: boolean;
  measuredRoom?: { openingsAreaM2: number; ceilingAreaM2: number; roomLengthMm: number; roomWidthMm: number;
    wallHeightMm: number; doorCount: number; windowCount: number };
}

export interface PaintCalculatorResult {
  input: PaintCalculatorInput;
  netWallAreaM2: number;
  accentWallAreaM2: number;
  ceilingAreaM2: number;
  wallPaintLiters: number;
  wallPaintPlan: ReturnType<typeof pickOptimalContainers>;
  ceilingPaintLiters: number;
  primerLiters: number;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
}

export interface PaintPreset {
  id: string;
  label: string;
  roomLengthMm: number;
  roomWidthMm: number;
  wallHeightMm: number;
  doorCount: number;
  windowCount: number;
}

export const PAINT_PRESETS: Record<MarketStandard, PaintPreset[]> = {
  us: [
    { id: "us-bed-10x12", label: "10×12 Bedroom", roomLengthMm: 12 * MM_PER_FOOT, roomWidthMm: 10 * MM_PER_FOOT, wallHeightMm: 8 * MM_PER_FOOT, doorCount: 1, windowCount: 1 },
    { id: "us-liv-14x18", label: "14×18 Living Room", roomLengthMm: 18 * MM_PER_FOOT, roomWidthMm: 14 * MM_PER_FOOT, wallHeightMm: 9 * MM_PER_FOOT, doorCount: 2, windowCount: 2 },
    { id: "us-bath-5x8", label: "5×8 Bathroom", roomLengthMm: 8 * MM_PER_FOOT, roomWidthMm: 5 * MM_PER_FOOT, wallHeightMm: 8 * MM_PER_FOOT, doorCount: 1, windowCount: 1 },
  ],
  uk: [
    { id: "uk-bed-4x3", label: "4.0×3.2 m Bedroom", roomLengthMm: 4000, roomWidthMm: 3200, wallHeightMm: 2400, doorCount: 1, windowCount: 1 },
    { id: "uk-lounge-5x4", label: "5.0×4.0 m Lounge", roomLengthMm: 5000, roomWidthMm: 4000, wallHeightMm: 2400, doorCount: 2, windowCount: 2 },
  ],
  eu: [
    { id: "eu-room-4x35", label: "4.0×3.5 m Room", roomLengthMm: 4000, roomWidthMm: 3500, wallHeightMm: 2600, doorCount: 1, windowCount: 1 },
    { id: "eu-living-6x4", label: "6.0×4.0 m Living Room", roomLengthMm: 6000, roomWidthMm: 4000, wallHeightMm: 2600, doorCount: 2, windowCount: 2 },
  ],
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function getContainers(market: MarketStandard): ContainerOption[] {
  if (market === "us") {
    return [
      { size: QT_US_IN_LITERS, label: "1 qt" },
      { size: GAL_US_IN_LITERS, label: "1 gal" },
      { size: 5 * GAL_US_IN_LITERS, label: "5 gal" },
    ];
  }
  return [
    { size: 1, label: "1 L" },
    { size: 2.5, label: "2.5 L" },
    { size: 5, label: "5 L" },
    { size: 10, label: "10 L" },
  ];
}

export function createDefaultPaintInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): PaintCalculatorInput {
  const preset = PAINT_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    roomLengthMm: preset.roomLengthMm,
    roomWidthMm: preset.roomWidthMm,
    wallHeightMm: preset.wallHeightMm,
    includeCeiling: true,
    accentWall: false,
    doorCount: preset.doorCount,
    windowCount: preset.windowCount,
    surfaceTexture: "smooth",
    coats: 2,
    includePrimer: false,
    includeSupplies: true,
    scenario: "recommended",
    sheen: "eggshell",
    primerType: "pva_drywall",
    includeTrimPaint: false,
  };
}

export function computePaint(raw: PaintCalculatorInput): PaintCalculatorResult {
  const isUs = raw.marketStandard === "us";
  const roomLengthMm = clamp(raw.roomLengthMm, 800, 30_000);
  const roomWidthMm = clamp(raw.roomWidthMm, 800, 30_000);
  const wallHeightMm = clamp(raw.wallHeightMm, 1500, 6_000);
  const doorCount = Math.round(clamp(raw.doorCount, 0, 10));
  const windowCount = Math.round(clamp(raw.windowCount, 0, 15));
  const sheen: PaintSheen = raw.sheen ?? "eggshell";
  const primerType: PrimerType = raw.primerType ?? "pva_drywall";
  const includeTrimPaint = raw.includeTrimPaint ?? false;

  const r = raw.measuredRoom;
  const room = r && r.roomLengthMm === roomLengthMm && r.roomWidthMm === roomWidthMm &&
    r.wallHeightMm === wallHeightMm && r.doorCount === doorCount && r.windowCount === windowCount &&
    Number.isFinite(r.openingsAreaM2) && r.openingsAreaM2 >= 0 && Number.isFinite(r.ceilingAreaM2) &&
    r.ceilingAreaM2 >= 0 && r.ceilingAreaM2 <= roomLengthMm * roomWidthMm / 1e6 ? r : undefined;
  const perimeterMm = 2 * (roomLengthMm + roomWidthMm);
  const grossWallM2 = (perimeterMm * wallHeightMm) / 1_000_000;
  const openingsM2 = Math.min(grossWallM2, room?.openingsAreaM2 ?? (doorCount * 1.9 + windowCount * 1.4));
  const totalNetWallsM2 = Math.max(0, grossWallM2 - openingsM2);

  const accentWallAreaM2 = raw.accentWall ? Math.min(totalNetWallsM2, roomLengthMm * wallHeightMm / 1_000_000) : 0;
  const mainWallAreaM2 = totalNetWallsM2 - accentWallAreaM2;
  const ceilingAreaM2 = raw.includeCeiling ? (room?.ceilingAreaM2 ?? (roomLengthMm * roomWidthMm) / 1_000_000) : 0;

  const textureMultiplier =
    raw.surfaceTexture === "porous" ? 1.3 : raw.surfaceTexture === "textured" ? 1.15 : 1.0;
  const wasteMult = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const coverageM2PerL = Number.isFinite(raw.finishCoverageM2PerL)
    ? clamp(raw.finishCoverageM2PerL!, 1, 30) : 9.3;
  const containers = getContainers(raw.marketStandard);

  const wallPaintLiters = ((mainWallAreaM2 * raw.coats) / coverageM2PerL) * textureMultiplier * wasteMult;
  const wallPaintPlan = pickOptimalContainers(wallPaintLiters, containers, isUs ? "nested-sizes" : "fewest");

  const materials: MaterialLineItem[] = [
    {
      id: "paint-walls",
      category: "finishing",
      name: `Interior Wall Paint (${sheen} · ${raw.coats} coat${raw.coats > 1 ? "s" : ""})`,
      subtitle: `Packaged: ${wallPaintPlan.displayName} (${formatLiquid(wallPaintPlan.totalVolume, raw.marketStandard)} total · ${SCENARIOS[raw.scenario].label})`,
      exactQtyLabel: formatLiquid(wallPaintLiters, raw.marketStandard),
      purchaseCount: wallPaintPlan.totalContainers,
      purchaseUnitLabel: wallPaintPlan.totalContainers === 1 ? "can" : "cans",
      packSizeLabel: `${wallPaintPlan.displayName} (${formatLiquid(wallPaintPlan.totalVolume, raw.marketStandard)})`,
      defaultUnitPrice: 0,
      affiliateQuery: "interior wall paint eggshell",
    },
  ];

  if (raw.accentWall && accentWallAreaM2 > 0) {
    const accentL = ((accentWallAreaM2 * raw.coats) / coverageM2PerL) * textureMultiplier * wasteMult;
    const accentPlan = pickOptimalContainers(accentL, containers, isUs ? "nested-sizes" : "fewest");
    materials.push({
      id: "paint-accent",
      category: "finishing",
      name: `Accent Wall Paint (${raw.coats} coats)`,
      subtitle: `Packaged: ${accentPlan.displayName} (${formatLiquid(accentPlan.totalVolume, raw.marketStandard)} total)`,
      exactQtyLabel: formatLiquid(accentL, raw.marketStandard),
      purchaseCount: accentPlan.totalContainers,
      purchaseUnitLabel: accentPlan.totalContainers === 1 ? "can" : "cans",
      packSizeLabel: `${accentPlan.displayName} (${formatLiquid(accentPlan.totalVolume, raw.marketStandard)})`,
      defaultUnitPrice: 0,
      affiliateQuery: "accent wall interior paint",
    });
  }

  let ceilingPaintLiters = 0;
  if (raw.includeCeiling && ceilingAreaM2 > 0) {
    ceilingPaintLiters = ((ceilingAreaM2 * 2) / coverageM2PerL) * wasteMult;
    const ceilPlan = pickOptimalContainers(ceilingPaintLiters, containers, isUs ? "nested-sizes" : "fewest");
    materials.push({
      id: "paint-ceiling",
      category: "finishing",
      name: "Flat Ceiling Paint (2 coats)",
      subtitle: `Packaged: ${ceilPlan.displayName} (${formatLiquid(ceilPlan.totalVolume, raw.marketStandard)} total)`,
      exactQtyLabel: formatLiquid(ceilingPaintLiters, raw.marketStandard),
      purchaseCount: ceilPlan.totalContainers,
      purchaseUnitLabel: ceilPlan.totalContainers === 1 ? "can" : "cans",
      packSizeLabel: `${ceilPlan.displayName} (${formatLiquid(ceilPlan.totalVolume, raw.marketStandard)})`,
      defaultUnitPrice: 0,
      affiliateQuery: "flat white ceiling paint",
    });
  }

  let primerLiters = 0;
  if (raw.includePrimer) {
    const primeArea = totalNetWallsM2 + ceilingAreaM2;
    primerLiters = (primeArea / 8.6) * textureMultiplier * wasteMult;
    const primePlan = pickOptimalContainers(primerLiters, containers, isUs ? "nested-sizes" : "fewest");
    const primerLabel =
      primerType === "stain_blocking"
        ? "Stain-Blocking Shellac / Oil Primer"
        : primerType === "bonding"
          ? "High-Grip Bonding Primer (Gloss / Tile)"
          : "PVA Drywall Sealer Primer (1 coat)";
    materials.push({
      id: "paint-primer",
      category: "finishing",
      name: primerLabel,
      subtitle: `Packaged: ${primePlan.displayName} (${formatLiquid(primePlan.totalVolume, raw.marketStandard)} total)`,
      exactQtyLabel: formatLiquid(primerLiters, raw.marketStandard),
      purchaseCount: primePlan.totalContainers,
      purchaseUnitLabel: primePlan.totalContainers === 1 ? "can" : "cans",
      packSizeLabel: `${primePlan.displayName} (${formatLiquid(primePlan.totalVolume, raw.marketStandard)})`,
      defaultUnitPrice: 0,
      affiliateQuery: "drywall primer sealer",
    });
  }

  if (includeTrimPaint) {
    const trimAreaM2 = Math.max(1.5, perimeterMm / 1000 * 0.14 + doorCount * 1.8 + windowCount * 0.6);
    const trimL = ((trimAreaM2 * 2) / 10) * wasteMult;
    const trimSmallSize = isUs ? QT_US_IN_LITERS : 1;
    const trimCans = Math.max(1, purchaseCeil(trimL / trimSmallSize));
    materials.push({
      id: "paint-trim",
      category: "finishing",
      name: isUs
        ? "Semi-Gloss Urethane Trim & Door Enamel (1 qt)"
        : "Satin / Gloss Water-Based Woodwork Enamel (1 L)",
      subtitle: `${doorCount} doors + ${windowCount} window trims + baseboards (2 coats)`,
      exactQtyLabel: formatLiquid(trimL, raw.marketStandard),
      purchaseCount: trimCans,
      purchaseUnitLabel: trimCans === 1 ? (isUs ? "qt" : "tin") : isUs ? "qts" : "tins",
      packSizeLabel: isUs ? "1 qt can" : "1 L tin",
      defaultUnitPrice: 0,
      affiliateQuery: "semi gloss trim door enamel paint",
    });
  }

  if (raw.includeSupplies) {
    const tapeRolls = Math.max(1, purchaseCeil(perimeterMm / 1000 / 25));
    materials.push(
      {
        id: "paint-tape",
        category: "fasteners",
        name: isUs ? "Painter's Masking Tape (60 yd Roll)" : "Masking Tape (50 m Roll)",
        subtitle: "Covers baseboards, ceiling line & casings",
        exactQtyLabel: `${tapeRolls} roll${tapeRolls > 1 ? "s" : ""}`,
        purchaseCount: tapeRolls,
        purchaseUnitLabel: tapeRolls === 1 ? "roll" : "rolls",
        packSizeLabel: isUs ? "60 yd" : "50 m",
        defaultUnitPrice: 0,
        affiliateQuery: "painters masking tape",
      },
      {
        id: "paint-kit",
        category: "fasteners",
        name: '9" Roller Frame, Sleeves & Angled Cut Brush',
        subtitle: "3/8\" nap microfiber sleeves for interior walls",
        exactQtyLabel: "1 kit",
        purchaseCount: 1,
        purchaseUnitLabel: "kit",
        packSizeLabel: "Complete set",
        defaultUnitPrice: 0,
        affiliateQuery: "paint roller tray kit",
      },
    );
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Net wall area (minus doors & windows)",
      formula: `${formatArea(grossWallM2, raw.unitSystem)} - ${formatArea(openingsM2, raw.unitSystem)}`,
      result: formatArea(totalNetWallsM2, raw.unitSystem),
    },
    {
      step: "2. Apply coats, surface porosity & buffer",
      formula: `${mainWallAreaM2.toFixed(3)} m² × ${raw.coats} coats × ${textureMultiplier.toFixed(2)} texture × ${wasteMult.toFixed(2)} ÷ ${coverageM2PerL.toFixed(3)} m²/L`,
      result: `${formatLiquid(wallPaintLiters, raw.marketStandard)} (${wallPaintPlan.displayName})`,
    },
  ];

  return {
    input: {
      ...raw,
      finishCoverageM2PerL: coverageM2PerL,
      roomLengthMm,
      roomWidthMm,
      wallHeightMm,
      doorCount,
      windowCount,
      sheen,
      primerType,
      includeTrimPaint,
    },
    netWallAreaM2: Math.round(totalNetWallsM2 * 100) / 100,
    accentWallAreaM2: Math.round(accentWallAreaM2 * 100) / 100,
    ceilingAreaM2: Math.round(ceilingAreaM2 * 100) / 100,
    wallPaintLiters,
    wallPaintPlan,
    ceilingPaintLiters,
    primerLiters,
    materials: materials.filter(m => m.purchaseCount > 0),
    mathProof,
  };
}
