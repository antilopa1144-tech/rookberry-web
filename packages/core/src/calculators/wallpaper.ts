import { purchaseCeil } from "../engine/packaging";
import type { MarketStandard, UnitSystem } from "../types/region";
import type { ScenarioId } from "../engine/scenarios";
import { formatArea, formatMm } from "../units/dimension";

export interface WallpaperScenario {
  mode: ScenarioId;
  label: string;
  wastePercent: number;
  exactQuantity: number;
  purchaseQuantity: number;
  unitLabel: string;
  assumption: string;
}

export interface WallpaperMaterialItem {
  id: string;
  name: string;
  category: string;
  exactQtyLabel: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
  packSizeLabel: string;
  defaultUnitPrice: number;
}

export type WallpaperMatchType = "free" | "straight" | "half_drop";
export type WallpaperScopeMode = "room" | "accent_wall";

export interface WallpaperPreset {
  id: string;
  market: MarketStandard;
  label: string;
  shortLabel: string;
  rollWidthMm: number;
  rollLengthMm: number;
  defaultPricePerRoll: number;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: "us-double",
    market: "us",
    label: 'US Standard Double Roll (20.5" × 33 ft · 56 sq ft)',
    shortLabel: 'US Double (20.5"×33\')',
    rollWidthMm: 521,
    rollLengthMm: 10058,
    defaultPricePerRoll: 0,
  },
  {
    id: "us-single",
    market: "us",
    label: 'US Single Roll (20.5" × 16.5 ft · 28 sq ft)',
    shortLabel: 'US Single (20.5"×16.5\')',
    rollWidthMm: 521,
    rollLengthMm: 5029,
    defaultPricePerRoll: 0,
  },
  {
    id: "us-wide",
    market: "us",
    label: 'US Wide / Designer Roll (27" × 27 ft · 60.75 sq ft)',
    shortLabel: 'US Wide (27"×27\')',
    rollWidthMm: 686,
    rollLengthMm: 8230,
    defaultPricePerRoll: 0,
  },
  {
    id: "uk-euro",
    market: "uk",
    label: "UK / Euro Standard Roll (530 mm × 10.05 m)",
    shortLabel: "530 mm × 10.05 m",
    rollWidthMm: 530,
    rollLengthMm: 10050,
    defaultPricePerRoll: 0,
  },
  {
    id: "uk-wide",
    market: "uk",
    label: "UK Wide Non-Woven Roll (700 mm × 10.05 m)",
    shortLabel: "700 mm × 10.05 m",
    rollWidthMm: 700,
    rollLengthMm: 10050,
    defaultPricePerRoll: 0,
  },
  {
    id: "eu-euro",
    market: "eu",
    label: "Euro Standard Roll (530 mm × 10.05 m)",
    shortLabel: "530 mm × 10.05 m",
    rollWidthMm: 530,
    rollLengthMm: 10050,
    defaultPricePerRoll: 0,
  },
  {
    id: "eu-wide",
    market: "eu",
    label: "EU Double-Width Vlies (1060 mm × 10.05 m)",
    shortLabel: "1060 mm × 10.05 m",
    rollWidthMm: 1060,
    rollLengthMm: 10050,
    defaultPricePerRoll: 0,
  },
];

export interface WallpaperInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  presetId: string;
  mode: WallpaperScopeMode;
  roomLengthMm: number;
  roomWidthMm: number;
  wallHeightMm: number;
  rollWidthMm: number;
  rollLengthMm: number;
  matchType: WallpaperMatchType;
  patternRepeatMm: number;
  trimAllowanceMm: number;
  doorCount: number;
  windowCount: number;
  includePaste: boolean;
  includePrimer: boolean;
  wasteMode: ScenarioId;
  includeLiningPaper?: boolean;
  includeHangKit?: boolean;
}

export interface WallpaperResult {
  input: WallpaperInput;
  preset: WallpaperPreset;
  totalWallWidthMm: number;
  grossWallAreaM2: number;
  rawDrops: number;
  openingDropCredit: number;
  netDrops: number;
  dropCutLengthMm: number;
  dropsPerRoll: number;
  leftoverMm: number;
  lastRollDrops: number;
  rollTooShortWarning: boolean;
  patternWastePerDropMm: number;
  usableRollPercent: number;
  liningRolls: number;
  scenarios: Record<ScenarioId, WallpaperScenario>;
  activeScenario: WallpaperScenario;
  rollsToOrder: number;
  pasteTubs: number;
  primerCans: number;
  materials: WallpaperMaterialItem[];
  proofSteps: string[];
  estimatedCost: number;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function getWallpaperPresetsForMarket(market: MarketStandard): WallpaperPreset[] {
  return WALLPAPER_PRESETS.filter((p) => p.market === market);
}

export function createDefaultWallpaperInput(
  market: MarketStandard,
  unitSystem: UnitSystem,
): WallpaperInput {
  const preset = getWallpaperPresetsForMarket(market)[0] ?? WALLPAPER_PRESETS[0]!;
  return {
    marketStandard: market,
    unitSystem,
    presetId: preset.id,
    mode: "room",
    roomLengthMm: market === "us" ? 3962 : 4200, // 13 ft or 4.2 m
    roomWidthMm: market === "us" ? 3353 : 3500, // 11 ft or 3.5 m
    wallHeightMm: market === "us" ? 2438 : 2500, // 8 ft or 2.5 m
    rollWidthMm: preset.rollWidthMm,
    rollLengthMm: preset.rollLengthMm,
    matchType: "straight",
    patternRepeatMm: market === "us" ? 533 : 530, // ~21" or 53 cm
    trimAllowanceMm: 100, // 50 mm top + 50 mm bottom
    doorCount: 1,
    windowCount: 1,
    includePaste: true,
    includePrimer: true,
    wasteMode: "recommended",
    includeLiningPaper: false,
    includeHangKit: false,
  };
}

export function computeWallpaper(raw: WallpaperInput): WallpaperResult {
  const preset =
    WALLPAPER_PRESETS.find((p) => p.id === raw.presetId) ??
    getWallpaperPresetsForMarket(raw.marketStandard)[0] ??
    WALLPAPER_PRESETS[0]!;

  const roomLengthMm = clamp(raw.roomLengthMm, 600, 25000);
  const roomWidthMm = clamp(raw.roomWidthMm, 600, 25000);
  const wallHeightMm = clamp(raw.wallHeightMm, 1200, 6000);
  const rollWidthMm = clamp(raw.rollWidthMm, 300, 1400);
  const rollLengthMm = clamp(raw.rollLengthMm, 2500, 25000);
  const patternRepeatMm = raw.matchType === "free" ? 0 : clamp(raw.patternRepeatMm, 0, 1500);
  const trimAllowanceMm = clamp(raw.trimAllowanceMm, 0, 250);
  const doorCount = Math.round(clamp(raw.doorCount, 0, 8));
  const windowCount = Math.round(clamp(raw.windowCount, 0, 12));
  const includeLiningPaper = raw.includeLiningPaper ?? false;
  const includeHangKit = raw.includeHangKit ?? false;

  const input: WallpaperInput = {
    ...raw,
    presetId: preset.id,
    roomLengthMm,
    roomWidthMm,
    wallHeightMm,
    rollWidthMm,
    rollLengthMm,
    patternRepeatMm,
    trimAllowanceMm,
    doorCount,
    windowCount,
    includeLiningPaper,
    includeHangKit,
  };

  const totalWallWidthMm =
    input.mode === "accent_wall" ? roomLengthMm : 2 * (roomLengthMm + roomWidthMm);
  const grossWallAreaM2 = (totalWallWidthMm * wallHeightMm) / 1_000_000;

  // Exact full-width strips (drops) required around perimeter
  const rawDrops = Math.max(1, purchaseCeil(totalWallWidthMm / rollWidthMm));

  // Conservative opening credit: headers/under-sill areas still require paper,
  // so credit only partial drop savings capped at 25% of total drops.
  const openingWidthEquivalentMm = doorCount * 620 + windowCount * 420;
  const maxCredit = Math.floor(rawDrops * 0.25);
  const openingDropCredit =
    input.mode === "accent_wall"
      ? Math.min(maxCredit, Math.floor((openingWidthEquivalentMm * 0.5) / rollWidthMm))
      : Math.min(maxCredit, Math.floor(openingWidthEquivalentMm / rollWidthMm));
  const netDrops = Math.max(1, rawDrops - openingDropCredit);

  // Drop cut length accounting for pattern repeat + top/bottom trim
  const baseDropMm = wallHeightMm + trimAllowanceMm;
  let dropCutLengthMm = baseDropMm;
  if (input.matchType === "straight" && patternRepeatMm > 0) {
    dropCutLengthMm = purchaseCeil(baseDropMm / patternRepeatMm) * patternRepeatMm;
  } else if (input.matchType === "half_drop" && patternRepeatMm > 0) {
    // Half-drop shifts every second strip by 0.5 × repeat; single-roll cutting needs +0.5 repeat average margin
    dropCutLengthMm =
      purchaseCeil(baseDropMm / patternRepeatMm) * patternRepeatMm + patternRepeatMm * 0.5;
  }
  const patternWastePerDropMm = Math.max(0, dropCutLengthMm - baseDropMm);

  const rollTooShortWarning = dropCutLengthMm > rollLengthMm;
  const dropsPerRoll = rollTooShortWarning
    ? 0
    : Math.max(1, Math.floor(rollLengthMm / dropCutLengthMm));
  const usableRollPercent = rollTooShortWarning
    ? 0
    : Math.min(100, Math.round(((dropsPerRoll * wallHeightMm) / rollLengthMm) * 100));

  const exactRolls = dropsPerRoll ? netDrops / dropsPerRoll : 0;
  const baseRolls = purchaseCeil(exactRolls);
  const recExtra = rollTooShortWarning ? 0 : Math.max(1, purchaseCeil(baseRolls * 0.1));
  const safeExtra = rollTooShortWarning ? 0 : Math.max(2, purchaseCeil(baseRolls * 0.2));

  const scenarios: Record<ScenarioId, WallpaperScenario> = {
    tight: {
      mode: "tight",
      label: "Tight",
      wastePercent: 0,
      exactQuantity: Number(exactRolls.toFixed(2)),
      purchaseQuantity: baseRolls,
      unitLabel: "rolls",
      assumption: "Exact drop count only — zero spare roll for cutting mistakes or dye-lot matching.",
    },
    recommended: {
      mode: "recommended",
      label: "Recommended",
      wastePercent: Math.round((recExtra / (baseRolls || 1)) * 100),
      exactQuantity: Number((exactRolls + recExtra).toFixed(2)),
      purchaseQuantity: baseRolls + recExtra,
      unitLabel: "rolls",
      assumption: `Adds +${recExtra} spare roll${recExtra === 1 ? "" : "s"} from the same dye lot for corners and repairs.`,
    },
    safe: {
      mode: "safe",
      label: "Safe",
      wastePercent: Math.round((safeExtra / (baseRolls || 1)) * 100),
      exactQuantity: Number((exactRolls + safeExtra).toFixed(2)),
      purchaseQuantity: baseRolls + safeExtra,
      unitLabel: "rolls",
      assumption: `Adds +${safeExtra} extra rolls for complex pattern alignment around alcoves and future patches.`,
    },
  };

  const activeScenario = scenarios[input.wasteMode];
  const rollsToOrder = activeScenario.purchaseQuantity;

  const isUs = raw.marketStandard === "us";
  const pasteTubs = input.includePaste ? Math.max(1, purchaseCeil(rollsToOrder / 5)) : 0;
  const primerCoverageM2 = isUs ? 32.5 : 25; // 350 sq ft/gal or 25 m²/2.5L
  const primerCans = input.includePrimer
    ? Math.max(1, purchaseCeil(grossWallAreaM2 / primerCoverageM2))
    : 0;

  const materials: WallpaperMaterialItem[] = [
    {
      id: "wallpaper-rolls",
      name: preset.label,
      category: "Wallpaper",
      exactQtyLabel: `${netDrops} drops (${dropsPerRoll} drops/roll)`,
      purchaseCount: rollsToOrder,
      purchaseUnitLabel: "rolls",
      packSizeLabel: `${formatMm(rollWidthMm, input.unitSystem)} × ${(rollLengthMm / 1000).toFixed(2)} m`,
      defaultUnitPrice: 0,
    },
  ];

  if (pasteTubs > 0) {
    materials.push({
      id: "wallpaper-paste",
      name: isUs
        ? "Clear Strippable Wallpaper Adhesive (1 Gal)"
        : "Ready-Mixed Non-Woven Wallpaper Paste (5 kg / 5-Roll Tub)",
      category: "Adhesive & Prep",
      exactQtyLabel: `~1 tub per 5 rolls (${rollsToOrder} rolls)`,
      purchaseCount: pasteTubs,
      purchaseUnitLabel: isUs ? "gal" : "tubs",
      packSizeLabel: isUs ? "1 gal tub" : "5-roll tub",
      defaultUnitPrice: 0,
    });
  }

  if (primerCans > 0) {
    materials.push({
      id: "wallpaper-primer",
      name: isUs
        ? "Acrylic Wallpaper Primer / Sizing (1 Gal)"
        : "Wall Size / Wallpaper Sealer Primer (2.5 L)",
      category: "Adhesive & Prep",
      exactQtyLabel: formatArea(grossWallAreaM2, input.unitSystem),
      purchaseCount: primerCans,
      purchaseUnitLabel: isUs ? "gal" : "tins",
      packSizeLabel: isUs ? "1 gal (350 sq ft)" : "2.5 L (25 m²)",
      defaultUnitPrice: 0,
    });
  }

  const liningRolls = includeLiningPaper ? Math.max(1, purchaseCeil((grossWallAreaM2 * 1.1) / 5.3)) : 0;
  if (includeLiningPaper && liningRolls > 0) {
    materials.push({
      id: "wallpaper-lining",
      name: isUs
        ? "Heavyweight Wall Liner / Lining Paper (56 sq ft)"
        : "Grade 1000 Wall Lining Paper (530 mm × 10.05 m)",
      category: "Adhesive & Prep",
      exactQtyLabel: formatArea(grossWallAreaM2 * 1.1, input.unitSystem),
      purchaseCount: liningRolls,
      purchaseUnitLabel: "rolls",
      packSizeLabel: "Cross-lined substrate prep",
      defaultUnitPrice: 0,
    });
  }

  if (includeHangKit) {
    materials.push({
      id: "wallpaper-kit",
      name: "Wallpaper Smoother, Seam Roller & Snap-Knife Tool Kit",
      category: "Tools",
      exactQtyLabel: "1 kit",
      purchaseCount: 1,
      purchaseUnitLabel: "kit",
      packSizeLabel: "Smoother + seam roller + blades",
      defaultUnitPrice: 0,
    });
  }

  if (rollTooShortWarning) materials.length = 0;
  const estimatedCost = materials.reduce(
    (sum, m) => sum + m.purchaseCount * m.defaultUnitPrice,
    0,
  );

  const matchLabel =
    input.matchType === "free"
      ? "Free Match (0 repeat)"
      : input.matchType === "straight"
        ? `Straight Match (${formatMm(patternRepeatMm, input.unitSystem)} repeat)`
        : `Half-Drop Offset (${formatMm(patternRepeatMm, input.unitSystem)} repeat)`;

  const proofSteps: string[] = [
    `Total Wall Width: ${
      input.mode === "accent_wall"
        ? formatMm(roomLengthMm, input.unitSystem)
        : `2 × (${formatMm(roomLengthMm, input.unitSystem)} + ${formatMm(roomWidthMm, input.unitSystem)})`
    } = ${formatMm(totalWallWidthMm, input.unitSystem)} (${formatArea(grossWallAreaM2, input.unitSystem)}).`,
    `Full-Width Strips (Drops): ceil(${Math.round(totalWallWidthMm)} mm ÷ ${Math.round(rollWidthMm)} mm roll width) = ${rawDrops} raw drops${
      openingDropCredit > 0 ? ` − ${openingDropCredit} opening credit = ${netDrops} net drops.` : "."
    }`,
    `Cut Length per Drop (${matchLabel}): ${formatMm(wallHeightMm, input.unitSystem)} wall + ${Math.round(trimAllowanceMm)} mm trim${
      patternWastePerDropMm > 0 ? ` + ${Math.round(patternWastePerDropMm)} mm repeat` : ""
    } = ${formatMm(dropCutLengthMm, input.unitSystem)} → ${dropsPerRoll} drop${dropsPerRoll === 1 ? "" : "s"} per roll.`,
    rollTooShortWarning ? "No full drop fits on the selected roll. Choose a longer roll." : `Rolls Needed: ceil(${netDrops} drops ÷ ${dropsPerRoll} drops/roll) = ${baseRolls} base rolls → ${rollsToOrder} rolls (${activeScenario.label}).`,
  ];

  return {
    input,
    preset,
    totalWallWidthMm,
    grossWallAreaM2,
    rawDrops,
    openingDropCredit,
    netDrops,
    dropCutLengthMm,
    dropsPerRoll,
    leftoverMm: Math.max(0, rollLengthMm - dropsPerRoll * dropCutLengthMm),
    lastRollDrops: dropsPerRoll ? (netDrops - 1) % dropsPerRoll + 1 : 0,
    rollTooShortWarning,
    patternWastePerDropMm,
    usableRollPercent,
    liningRolls,
    scenarios,
    activeScenario,
    rollsToOrder,
    pasteTubs,
    primerCans,
    materials,
    proofSteps,
    estimatedCost,
  };
}
