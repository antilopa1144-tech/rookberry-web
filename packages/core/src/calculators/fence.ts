import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import { pickOptimalSinglePack, purchaseCeil } from "../engine/packaging";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatLinear, formatMm, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export type FenceStyle = "privacy" | "spaced" | "shadowbox" | "post-and-rail";

export interface FenceRunInput {
  id: string;
  label: string;
  lengthMm: number;
}

export interface FenceCalculatorInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  style: FenceStyle;
  runs: FenceRunInput[];
  fenceHeightMm: number;
  postSpacingMm: number;
  picketWidthMm: number;
  picketGapMm: number;
  railsPerBay: 2 | 3;
  gateCount: number;
  gateWidthMm: number;
  bagsPerPost: 2 | 3;
  scenario: ScenarioId;
  includeGravelBase?: boolean;
  includePostCaps?: boolean;
  includeKickboard?: boolean;
  includeStain?: boolean;
}

export interface FenceCalculatorResult {
  input: FenceCalculatorInput;
  totalRunMm: number;
  netFencedMm: number;
  gatesFit: boolean;
  postCount: number;
  bayCount: number;
  railCount: number;
  picketCount: number;
  basePickets: number;
  picketSpans: { lengthMm: number; count: number; endWidthMm: number; fullCount: number; equalGapMm: number }[];
  concreteBags: number;
  gravelBags: number;
  postCapsCount: number;
  kickboardPieces: number;
  stainTins: number;
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
}

export interface FencePreset {
  id: string;
  label: string;
  style: FenceStyle;
  runs: FenceRunInput[];
  fenceHeightMm: number;
  gateCount: number;
}

export const FENCE_PRESETS: Record<MarketStandard, FencePreset[]> = {
  us: [
    {
      id: "us-backyard-privacy",
      label: "120' 3-Sided Privacy Fence (6' tall)",
      style: "privacy",
      runs: [
        { id: "r1", label: "Left Side", lengthMm: 40 * MM_PER_FOOT },
        { id: "r2", label: "Back Line", lengthMm: 40 * MM_PER_FOOT },
        { id: "r3", label: "Right Side", lengthMm: 40 * MM_PER_FOOT },
      ],
      fenceHeightMm: 6 * MM_PER_FOOT,
      gateCount: 1,
    },
    {
      id: "us-front-picket",
      label: "60' Spaced Picket Fence (4' tall)",
      style: "spaced",
      runs: [{ id: "r1", label: "Front Yard", lengthMm: 60 * MM_PER_FOOT }],
      fenceHeightMm: 4 * MM_PER_FOOT,
      gateCount: 1,
    },
  ],
  uk: [
    {
      id: "uk-garden-18m",
      label: "18 m Featherboard Fence (1.8 m)",
      style: "privacy",
      runs: [{ id: "r1", label: "Garden Boundary", lengthMm: 18000 }],
      fenceHeightMm: 1800,
      gateCount: 1,
    },
  ],
  eu: [
    {
      id: "eu-garden-24m",
      label: "24 m Timber Privacy Fence (1.8 m)",
      style: "privacy",
      runs: [{ id: "r1", label: "Property Line", lengthMm: 24000 }],
      fenceHeightMm: 1800,
      gateCount: 1,
    },
  ],
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function createDefaultFenceInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): FenceCalculatorInput {
  const isUs = marketStandard === "us";
  const preset = FENCE_PRESETS[marketStandard][0]!;
  return {
    marketStandard,
    unitSystem,
    style: preset.style,
    runs: preset.runs.map((r) => ({ ...r })),
    fenceHeightMm: preset.fenceHeightMm,
    postSpacingMm: isUs ? 8 * MM_PER_FOOT : 1800,
    picketWidthMm: isUs ? 5.5 * MM_PER_INCH : 100,
    picketGapMm: isUs ? 0.125 * MM_PER_INCH : 5,
    railsPerBay: 3,
    gateCount: preset.gateCount,
    gateWidthMm: isUs ? 42 * MM_PER_INCH : 1000,
    bagsPerPost: 2,
    scenario: "recommended",
    includeGravelBase: true,
    includePostCaps: true,
    includeKickboard: false,
    includeStain: false,
  };
}

export function computeFence(raw: FenceCalculatorInput): FenceCalculatorResult {
  const isUs = raw.marketStandard === "us";
  const runs = raw.runs.slice(0, 12).map((r) => ({
    ...r,
    lengthMm: clamp(r.lengthMm, 1000, 200_000),
  }));
  const fenceHeightMm = clamp(raw.fenceHeightMm, 600, 3_000);
  const railStockMm = isUs ? 8 * MM_PER_FOOT : 3600;
  const postSpacingMm = clamp(raw.postSpacingMm, 1000, railStockMm);
  const picketWidthMm = clamp(raw.picketWidthMm, 50, 300);
  const picketGapMm = clamp(raw.picketGapMm, 0, 150);
  const gateCount = Math.round(clamp(raw.gateCount, 0, 6));
  const gateWidthMm = clamp(raw.gateWidthMm, 600, 4_000);
  const includeGravelBase = raw.includeGravelBase ?? true;
  const includePostCaps = raw.includePostCaps ?? true;
  const includeKickboard = raw.includeKickboard ?? false;
  const includeStain = raw.includeStain ?? false;

  const totalRunMm = runs.reduce((sum, r) => sum + r.lengthMm, 0);
  // One connected open fence. Reserve whole gates at run ends before splitting into bays.
  const remaining = runs.map((r) => r.lengthMm);
  let gatesFit = remaining.length > 0;
  for (let i = 0; i < gateCount; i++) {
    const longest = Math.max(...remaining);
    if (longest < gateWidthMm - 1e-8) {
      gatesFit = false;
      break;
    }
    remaining[remaining.indexOf(longest)] = Math.max(0, longest - gateWidthMm);
  }
  const spans = gatesFit ? remaining.filter((mm) => mm > 1e-8) : [];
  const netFencedMm = spans.reduce((sum, mm) => sum + mm, 0);
  const bayCount = spans.reduce((sum, mm) => sum + purchaseCeil(mm / postSpacingMm), 0);
  const postCount = gatesFit ? bayCount + 1 + gateCount : 0;
  const railCount = bayCount * raw.railsPerBay;

  const wasteMult = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const picketSpans = raw.style === "privacy" || raw.style === "spaced" ? spans.map(lengthMm => {
    const pitch = picketWidthMm + picketGapMm;
    const count = purchaseCeil((lengthMm + picketGapMm) / pitch);
    const excess = count * picketWidthMm + (count - 1) * picketGapMm - lengthMm;
    const endWidthMm = count === 1 ? lengthMm : picketWidthMm - Math.max(0, excess) / 2;
    const fullCount = Math.max(1, Math.floor((lengthMm + picketGapMm) / pitch + 1e-10));
    const equalGapMm = fullCount > 1 ? (lengthMm - fullCount * picketWidthMm) / (fullCount - 1) : 0;
    return { lengthMm, count, endWidthMm, fullCount, equalGapMm };
  }) : [];
  let basePickets = picketSpans.reduce((sum, span) => sum + span.count, 0);
  if (raw.style === "shadowbox") {
    // Alternating both sides with ~1/3 overlap (~1.65x single-sided)
    basePickets = spans.reduce((sum, mm) => sum + purchaseCeil((mm / picketWidthMm) * 1.65), 0);
  }
  const picketCount = raw.style === "post-and-rail" ? 0 : purchaseCeil(basePickets * wasteMult);
  const concreteBags = postCount * raw.bagsPerPost;
  const gravelBags = includeGravelBase ? purchaseCeil(postCount * 0.5) : 0;
  const postCapsCount = includePostCaps ? postCount : 0;
  const kickboardStockMm = isUs ? 8 * MM_PER_FOOT : 2400;
  const kickboardPieces = includeKickboard && netFencedMm > 0 ? Math.max(1, purchaseCeil((netFencedMm * 1.05) / kickboardStockMm)) : 0;
  const styleSurfaceMult =
    raw.style === "shadowbox"
      ? 1.35
      : raw.style === "spaced"
        ? 0.8
        : raw.style === "post-and-rail"
          ? 0.25
          : 1.0;
  const doubleFaceAreaM2 = ((netFencedMm * fenceHeightMm) / 1_000_000) * 2 * styleSurfaceMult;
  const stainCoverageM2 = isUs ? 23 : 30;
  const stainTins = includeStain && netFencedMm > 0 ? Math.max(1, purchaseCeil(doubleFaceAreaM2 / stainCoverageM2)) : 0;

  const materials: MaterialLineItem[] = [
    {
      id: "fence-posts",
      category: "framing",
      name: isUs ? "4×4 Pressure-Treated Fence Posts" : "100×100 mm Treated Fence Posts",
      subtitle: `Includes ${runs.length} run${runs.length > 1 ? "s" : ""} + ${gateCount} gate post${gateCount === 1 ? "" : "s"}`,
      exactQtyLabel: `${postCount} posts`,
      purchaseCount: postCount,
      purchaseUnitLabel: postCount === 1 ? "post" : "posts",
      packSizeLabel: formatMm(fenceHeightMm + 600, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "4x4 treated fence post",
    },
    {
      id: "fence-concrete",
      category: "framing",
      name: isUs ? "60 lb Fast-Setting Concrete Bags" : "20 kg Postcrete Rapid Concrete",
      subtitle: `${raw.bagsPerPost} bags per post hole`,
      exactQtyLabel: `${concreteBags} bags`,
      purchaseCount: concreteBags,
      purchaseUnitLabel: concreteBags === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? "60 lb bag" : "20 kg bag",
      defaultUnitPrice: 0,
      affiliateQuery: "fast setting concrete fence post mix",
    },
    {
      id: "fence-rails",
      category: "framing",
      name: isUs ? "2×4 Pressure-Treated Rails (8')" : "47×100 mm Fence Rails (3.6 m)",
      subtitle: `${bayCount} bays × ${raw.railsPerBay} rails high`,
      exactQtyLabel: `${railCount} rails`,
      purchaseCount: purchaseCeil(railCount * 1.05),
      purchaseUnitLabel: "rails",
      packSizeLabel: formatMm(railStockMm, raw.unitSystem, { metricUnit: "m" }),
      defaultUnitPrice: 0,
      affiliateQuery: "2x4 treated fence rail",
    },
  ];

  if (picketCount > 0) {
    materials.push({
      id: "fence-pickets",
      category: "sheets",
      name: isUs
        ? `Cedar / Treated Fence Pickets (${formatMm(fenceHeightMm, raw.unitSystem)})`
        : `Timber Fence Boards (${formatMm(fenceHeightMm, raw.unitSystem)})`,
      subtitle: `${raw.style} style (${SCENARIOS[raw.scenario].label})`,
      exactQtyLabel: `${basePickets} pickets`,
      purchaseCount: picketCount,
      purchaseUnitLabel: picketCount === 1 ? "picket" : "pickets",
      packSizeLabel: `${formatMm(picketWidthMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} wide`,
      defaultUnitPrice: 0,
      affiliateQuery: "wood fence pickets",
    });
  }

  if (includeGravelBase && gravelBags > 0) {
    materials.push({
      id: "fence-gravel",
      category: "framing",
      name: isUs ? "3/4\" Crushed Drainage Gravel (0.5 cu ft bag)" : "10–20 mm Crushed Drainage Shingle (20 kg bag)",
      subtitle: `${formatMm(100, raw.unitSystem, { style: "inches-only", metricUnit: "mm" })} drainage pocket below every post to prevent end-grain rot`,
      exactQtyLabel: `${(postCount * 0.5).toFixed(1)} bags`,
      purchaseCount: gravelBags,
      purchaseUnitLabel: gravelBags === 1 ? "bag" : "bags",
      packSizeLabel: isUs ? "0.5 cu ft drainage bag" : "20 kg bag",
      defaultUnitPrice: 0,
      affiliateQuery: "crushed drainage gravel bag",
    });
  }

  if (includePostCaps && postCapsCount > 0) {
    materials.push({
      id: "fence-post-caps",
      category: "fasteners",
      name: isUs ? "4×4 Pyramid Pressure-Treated / Metal Post Caps" : "100×100 mm Weather-Shedding Post Caps",
      subtitle: "Protects exposed vertical post end-grain from moisture",
      exactQtyLabel: `${postCapsCount} caps`,
      purchaseCount: postCapsCount,
      purchaseUnitLabel: postCapsCount === 1 ? "cap" : "caps",
      packSizeLabel: isUs ? "Fits 3.5×3.5\" nominal 4×4" : "Fits 100×100 mm post",
      defaultUnitPrice: 0,
      affiliateQuery: "4x4 pyramid fence post cap",
    });
  }

  if (includeKickboard && kickboardPieces > 0) {
    materials.push({
      id: "fence-kickboard",
      category: "framing",
      name: isUs ? "2×6 Ground-Contact Rot Kickboard (8')" : "22×150 mm Treated Gravel Board (2.4 m)",
      subtitle: "Sits along grade to lift fence pickets clear of soil moisture (+5%)",
      exactQtyLabel: formatLinear(netFencedMm / 1000, raw.unitSystem),
      purchaseCount: kickboardPieces,
      purchaseUnitLabel: kickboardPieces === 1 ? "board" : "boards",
      packSizeLabel: isUs ? "8 ft treated board" : "2.4 m gravel board",
      defaultUnitPrice: 0,
      affiliateQuery: "pressure treated fence gravel rot board",
    });
  }

  if (includeStain && stainTins > 0) {
    materials.push({
      id: "fence-stain",
      category: "finishing",
      name: isUs ? "Exterior Semi-Transparent Wood Stain & Sealer (1 gal)" : "Exterior Timber Fence Preserver & Stain (5 L)",
      subtitle: `Both fence faces (${doubleFaceAreaM2.toFixed(1)} m² total painted area)`,
      exactQtyLabel: `${doubleFaceAreaM2.toFixed(1)} m²`,
      purchaseCount: stainTins,
      purchaseUnitLabel: stainTins === 1 ? (isUs ? "gal" : "tin") : isUs ? "gals" : "tins",
      packSizeLabel: isUs ? "1 US gal (~250 sq ft)" : "5 L tin (~30 m²)",
      defaultUnitPrice: 0,
      affiliateQuery: "exterior cedar fence stain sealer",
    });
  }

  if (gateCount > 0) {
    materials.push({
      id: "fence-gates",
      category: "fasteners",
      name: "Heavy-Duty Gate Hinge & Latch Hardware Kits",
      subtitle: `1 kit per ${formatMm(gateWidthMm, raw.unitSystem)} gate`,
      exactQtyLabel: `${gateCount} kit${gateCount > 1 ? "s" : ""}`,
      purchaseCount: gateCount,
      purchaseUnitLabel: gateCount === 1 ? "kit" : "kits",
      packSizeLabel: "2 hinges + latch",
      defaultUnitPrice: 0,
      affiliateQuery: "heavy duty fence gate hardware kit",
    });
    materials.push({
      id: "fence-gate-brace",
      category: "fasteners",
      name: "Anti-Sag Steel Gate Frame & Turnbuckle Brace Kit",
      subtitle: "Prevents gate latch drop over time",
      exactQtyLabel: `${gateCount} brace kit${gateCount > 1 ? "s" : ""}`,
      purchaseCount: gateCount,
      purchaseUnitLabel: gateCount === 1 ? "kit" : "kits",
      packSizeLabel: "Corner brackets + cable brace",
      defaultUnitPrice: 0,
      affiliateQuery: "anti sag gate kit diagonal brace",
    });
  }

  const fastenersNeeded = picketCount * raw.railsPerBay * 2 + railCount * 4;
  const fastPack = pickOptimalSinglePack(fastenersNeeded, [{ size: 500, label: "500-ct Exterior Ring-Shank / Screw Box" }]);
  materials.push({
    id: "fence-fasteners",
    category: "fasteners",
    name: "Exterior Coated Fence Nails / Screws",
    subtitle: `${raw.railsPerBay * 2} fasteners per picket + rail attachments`,
    exactQtyLabel: `${fastenersNeeded.toLocaleString("en-US")} pcs`,
    purchaseCount: fastenersNeeded > 0 ? fastPack.count : 0,
    purchaseUnitLabel: fastPack.count === 1 ? "box" : "boxes",
    packSizeLabel: fastPack.option.label,
    defaultUnitPrice: 0,
    affiliateQuery: "exterior fence screws",
  });

  const mathProof: MathProofStep[] = [
    {
      step: "1. Perimeter & bays",
      formula: `Round up each run after gate deductions (${formatLinear(netFencedMm / 1000, raw.unitSystem)} total) at ${formatMm(postSpacingMm, raw.unitSystem, { metricUnit: "m" })} max spacing. Add ${gateCount} gate spans and one end post.`,
      result: `${bayCount} bays · ${postCount} posts`,
    },
    {
      step: "2. Post hole concrete & drainage",
      formula: `${postCount} posts × ${raw.bagsPerPost} concrete bags${includeGravelBase ? ` + ceil(${postCount} × 0.5) gravel bags` : ""}`,
      result: `${concreteBags} concrete bags${includeGravelBase ? ` + ${gravelBags} gravel bags` : ""}`,
    },
    {
      step: "3. Fence pickets & extras",
      formula: `${formatLinear(netFencedMm / 1000, raw.unitSystem)} (${raw.style}) + ${SCENARIOS[raw.scenario].wastePercent}% buffer`,
      result: `${picketCount} pickets${includeKickboard ? ` · ${kickboardPieces} rot boards` : ""}${includeStain ? ` · ${stainTins} stain ${isUs ? "gal" : "tins"}` : ""}`,
    },
  ];

  return {
    input: {
      ...raw,
      runs,
      fenceHeightMm,
      postSpacingMm,
      picketWidthMm,
      picketGapMm,
      gateCount,
      gateWidthMm,
      includeGravelBase,
      includePostCaps,
      includeKickboard,
      includeStain,
    },
    gatesFit,
    totalRunMm,
    netFencedMm,
    postCount,
    bayCount,
    railCount,
    picketCount,
    basePickets,
    picketSpans,
    concreteBags,
    gravelBags,
    postCapsCount,
    kickboardPieces,
    stainTins,
    materials: gatesFit ? materials.filter((item) => item.purchaseCount > 0) : [],
    mathProof,
  };
}
