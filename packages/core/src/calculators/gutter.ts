import { purchaseCeil } from "../engine/packaging";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";
import type { MaterialLineItem, MathProofStep } from "./drywall";
import { formatArea, formatLinear, formatMm, MM_PER_INCH, MM_PER_FOOT } from "../units/dimension";

export type GutterProfile = "k5" | "k6" | "half_round";

export interface GutterInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  profile: GutterProfile;
  roofLengthMm: number;
  roofSpanMm: number;
  roofSides: 1 | 2;
  hangerSpacingMm?: number;
  eaveDropHeightMm: number;
  insideCorners: number;
  outsideCorners: number;
  rainfallMmPerHour: number;
  includeGuards: boolean;
  includeSplashBlocks: boolean;
  scenario: ScenarioId;
}

export interface GutterResult {
  input: GutterInput;
  totalGutterRunM: number;
  catchmentAreaM2: number;
  peakFlowLps: number;
  recommendedProfile: GutterProfile;
  recommendedDownspouts: number;
  gutterPieces: number;
  hangersCount: number;
  hangersPerRun: number;
  hangerSpacingMm: number;
  outletHangers: number;
  capacityStatus: "adequate" | "upsize_recommended";
  materials: MaterialLineItem[];
  mathProof: MathProofStep[];
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function createDefaultGutterInput(
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): GutterInput {
  const isUs = marketStandard === "us";
  return {
    marketStandard,
    unitSystem,
    profile: "k5",
    roofLengthMm: isUs ? 44 * MM_PER_FOOT : 12_000,
    roofSpanMm: isUs ? 28 * MM_PER_FOOT : 8_500,
    roofSides: 2,
    eaveDropHeightMm: isUs ? 10 * MM_PER_FOOT : 3_000,
    insideCorners: 0,
    outsideCorners: 4,
    rainfallMmPerHour: isUs ? 100 : 75,
    includeGuards: false,
    includeSplashBlocks: true,
    scenario: "recommended",
  };
}

export function computeGutter(raw: GutterInput): GutterResult {
  const isUs = raw.marketStandard === "us";
  const roofLengthMm = clamp(raw.roofLengthMm, 1500, 80_000);
  const roofSpanMm = clamp(raw.roofSpanMm, 1500, 30_000);
  const eaveDropHeightMm = clamp(raw.eaveDropHeightMm, 1500, 12_000);
  const insideCorners = Math.round(clamp(raw.insideCorners, 0, 16));
  const outsideCorners = Math.round(clamp(raw.outsideCorners, 0, 16));
  const rainfallMmPerHour = clamp(raw.rainfallMmPerHour, 25, 250);

  const totalGutterRunM = (roofLengthMm * raw.roofSides) / 1000;
  const catchmentAreaM2 = (roofLengthMm * roofSpanMm) / 1_000_000;
  // Peak runoff Q (L/s) = Area(m²) × rainfall(mm/h) / 3600
  const peakFlowLps = (catchmentAreaM2 * rainfallMmPerHour) / 3600;

  // Approximate single-run gutter flow thresholds (L/s): 5" K ~ 1.4 L/s per downspout zone, 6" K ~ 2.4 L/s
  const profileCapacityLps = raw.profile === "k6" ? 2.4 : raw.profile === "half_round" ? 1.55 : 1.4;
  // Split the catchment equally across physically separate eaves.
  const byLength = purchaseCeil(roofLengthMm / 11000);
  const byFlow = purchaseCeil(peakFlowLps / (raw.roofSides * profileCapacityLps));
  const recommendedDownspouts = raw.roofSides * Math.max(1, byLength, byFlow);
  const recommendedProfile = raw.profile;
  const capacityStatus = "adequate" as const; // after adding outlets to meet this simplified model

  const wasteMult = 1 + SCENARIOS[raw.scenario].wastePercent / 100;
  const stockGutterM = isUs ? 10 * 0.3048 : 3.0;
  const gutterPieces = Math.max(1, purchaseCeil((totalGutterRunM * wasteMult) / stockGutterM));

  const hangerSpacingMm = clamp(raw.hangerSpacingMm ?? (isUs ? 24 * MM_PER_INCH : 600), 100, 1500);
  // Count both ends of each independent run, then add the outlet allowance.
  const hangersPerRun = purchaseCeil(roofLengthMm / hangerSpacingMm) + 1;
  const outletHangers = recommendedDownspouts * 2;
  const hangersCount = raw.roofSides * hangersPerRun + outletHangers;
  const spacingLabel = formatMm(hangerSpacingMm, raw.unitSystem, { style: "inches-only", metricUnit: "mm" });
  const downspoutPipeM = recommendedDownspouts * (eaveDropHeightMm / 1000 + 0.6);
  const downspoutSticks = Math.max(recommendedDownspouts, purchaseCeil(downspoutPipeM / stockGutterM));
  const cornersTotal = insideCorners + outsideCorners;

  const materials: MaterialLineItem[] = [
    {
      id: "gutter-lengths",
      category: "sheets",
      name:
        raw.profile === "k6"
          ? isUs
            ? '6" Heavy-Gauge K-Style Gutter (10\' Length)'
            : "150 mm Deep-Flow Box Gutter (3 m Length)"
          : raw.profile === "half_round"
            ? isUs
              ? '5" Half-Round Architectural Gutter (10\')'
              : "112 mm Half-Round Rainwater Gutter (3 m)"
            : isUs
              ? '5" K-Style Aluminum Gutter (10\' Length)'
              : "112 mm Square-Line / K-Style Gutter (3 m)",
      subtitle: `${SCENARIOS[raw.scenario].label} · ${totalGutterRunM.toFixed(1)} m total eaves run`,
      exactQtyLabel: formatLinear(totalGutterRunM, raw.unitSystem),
      purchaseCount: gutterPieces,
      purchaseUnitLabel: gutterPieces === 1 ? "length" : "lengths",
      packSizeLabel: isUs ? "10 ft section" : "3.0 m section",
      defaultUnitPrice: 0,
      affiliateQuery: "aluminum gutter 10 ft length",
    },
    {
      id: "gutter-downspouts",
      category: "framing",
      name: isUs
        ? `Aluminum Downspout Pipes & Elbows (${recommendedDownspouts} drops)`
        : `Rainwater Downpipes, Shoes & Bends (${recommendedDownspouts} drops)`,
      subtitle: `Peak drainage: ${peakFlowLps.toFixed(2)} L/s @ ${rainfallMmPerHour} mm/h storm`,
      exactQtyLabel: formatLinear(downspoutPipeM, raw.unitSystem),
      purchaseCount: downspoutSticks,
      purchaseUnitLabel: downspoutSticks === 1 ? "pipe" : "pipes",
      packSizeLabel: isUs ? "10 ft downspout" : "3.0 m downpipe",
      defaultUnitPrice: 0,
      affiliateQuery: "aluminum gutter downspout 10 ft",
    },
    {
      id: "gutter-hangers",
      category: "fasteners",
      name: 'Hidden Screw-In Fascia Hangers + Outlets & End Caps',
      subtitle: `Spacing ${spacingLabel} · both ends included + ${outletHangers} for outlets`,
      exactQtyLabel: `${hangersCount} hangers`,
      purchaseCount: Math.max(1, purchaseCeil(hangersCount / 10)),
      purchaseUnitLabel: "packs",
      packSizeLabel: "10 hangers/pack",
      defaultUnitPrice: 0,
      affiliateQuery: "hidden gutter hangers with screws",
    },
  ];

  if (cornersTotal > 0) {
    materials.push({
      id: "gutter-corners",
      category: "fasteners",
      name: `Pre-Mitered Inside / Outside Corners + Sealant`,
      subtitle: `${insideCorners} inside + ${outsideCorners} outside corner miters`,
      exactQtyLabel: `${cornersTotal} corners`,
      purchaseCount: cornersTotal,
      purchaseUnitLabel: cornersTotal === 1 ? "corner" : "corners",
      packSizeLabel: "Includes gutter seam sealer",
      defaultUnitPrice: 0,
      affiliateQuery: "aluminum gutter inside outside corner",
    });
  }

  if (raw.includeGuards) {
    const guardPieces = Math.max(1, purchaseCeil(totalGutterRunM / 1.2));
    materials.push({
      id: "gutter-guards",
      category: "finishing",
      name: "Micro-Mesh Aluminum Leaf Guards (4' / 1.2 m Sections)",
      subtitle: "Locks over front gutter lip to block leaves & pine needles",
      exactQtyLabel: formatLinear(totalGutterRunM, raw.unitSystem),
      purchaseCount: guardPieces,
      purchaseUnitLabel: guardPieces === 1 ? "section" : "sections",
      packSizeLabel: "4 ft (1.2 m) stainless mesh",
      defaultUnitPrice: 0,
      affiliateQuery: "stainless micro mesh gutter guard",
    });
  }

  if (raw.includeSplashBlocks) {
    materials.push({
      id: "gutter-splash",
      category: "finishing",
      name: "Downspout Splash Blocks / Drain Extensions",
      subtitle: "Directs storm runoff away from foundation walls",
      exactQtyLabel: `${recommendedDownspouts} drops`,
      purchaseCount: recommendedDownspouts,
      purchaseUnitLabel: recommendedDownspouts === 1 ? "block" : "blocks",
      packSizeLabel: "Heavy polymer diverter",
      defaultUnitPrice: 0,
      affiliateQuery: "downspout splash block diverter",
    });
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Catchment runoff flow",
      formula: `${catchmentAreaM2.toFixed(3)} m² × ${rainfallMmPerHour} mm/h ÷ 3,600`,
      result: `${peakFlowLps.toFixed(2)} L/s (${Math.round(peakFlowLps * 15.85)} GPM)`,
    },
    {
      step: "2. Gutter runs & hidden hangers",
      formula: `${raw.roofSides} runs × ${hangersPerRun} at ${spacingLabel} spacing including ends + ${outletHangers} outlet allowance`,
      result: `${gutterPieces} lengths · ${hangersCount} hangers`,
    },
    {
      step: "3. Downspout capacity allocation",
      formula: `${raw.roofSides} eaves × max(ceil(length / 11 m), ceil(flow per eave / ${profileCapacityLps} L/s))`,
      result: `${recommendedDownspouts} downspouts (${capacityStatus === "adequate" ? "within reference flow" : "upsize recommended"})`,
    },
  ];

  return {
    input: {
      ...raw,
      hangerSpacingMm,
      roofLengthMm,
      roofSpanMm,
      eaveDropHeightMm,
      insideCorners,
      outsideCorners,
      rainfallMmPerHour,
    },
    totalGutterRunM: Number(totalGutterRunM.toFixed(2)),
    catchmentAreaM2: Number(catchmentAreaM2.toFixed(2)),
    peakFlowLps: Number(peakFlowLps.toFixed(2)),
    recommendedProfile,
    recommendedDownspouts,
    gutterPieces,
    hangersCount,
    hangersPerRun,
    hangerSpacingMm,
    outletHangers,
    capacityStatus,
    materials,
    mathProof,
  };
}
