import { purchaseCeil } from "../engine/packaging";
import type { MarketStandard, UnitSystem } from "../types/region";
import type { ScenarioId } from "../engine/scenarios";
import { formatArea, formatLinear, formatMm, MM_PER_INCH, SQFT_PER_M2 } from "../units/dimension";

export type CountertopLayout = "straight" | "l_shape" | "u_shape";
export type CountertopMaterialType = "quartz" | "granite" | "butcher_block" | "laminate";
export type CountertopEdgeProfile = "eased" | "bullnose" | "mitered_waterfall";

export interface CountertopPreset {
  id: string;
  market: MarketStandard;
  material: CountertopMaterialType;
  label: string;
  shortLabel: string;
  slabLengthMm: number;
  slabWidthMm: number;
  isLinearWorktop: boolean;
  defaultPricePerSlab: number;
}

export const COUNTERTOP_PRESETS: CountertopPreset[] = [
  {
    id: "us-quartz-jumbo",
    market: "us",
    material: "quartz",
    label: 'Jumbo Quartz Slab (126" × 63" · 55.1 sq ft)',
    shortLabel: 'Jumbo Quartz (126"×63")',
    slabLengthMm: 3200,
    slabWidthMm: 1600,
    isLinearWorktop: false,
    defaultPricePerSlab: 0,
  },
  {
    id: "us-granite-std",
    market: "us",
    material: "granite",
    label: 'Standard Granite Slab (114" × 71" · 56.2 sq ft)',
    shortLabel: 'Granite Slab (114"×71")',
    slabLengthMm: 2896,
    slabWidthMm: 1803,
    isLinearWorktop: false,
    defaultPricePerSlab: 0,
  },
  {
    id: "us-butcher-block",
    market: "us",
    material: "butcher_block",
    label: 'Solid Butcher Block Top (96" × 25")',
    shortLabel: '8 ft Butcher Block',
    slabLengthMm: 2438,
    slabWidthMm: 635,
    isLinearWorktop: true,
    defaultPricePerSlab: 0,
  },
  {
    id: "us-laminate-postform",
    market: "us",
    material: "laminate",
    label: 'Postform Laminate Countertop (120" × 25.5")',
    shortLabel: '10 ft Laminate Top',
    slabLengthMm: 3048,
    slabWidthMm: 648,
    isLinearWorktop: true,
    defaultPricePerSlab: 0,
  },
  {
    id: "uk-quartz-jumbo",
    market: "uk",
    material: "quartz",
    label: "Jumbo Quartz Slab (3200 × 1600 mm · 5.12 m²)",
    shortLabel: "3200×1600 Quartz",
    slabLengthMm: 3200,
    slabWidthMm: 1600,
    isLinearWorktop: false,
    defaultPricePerSlab: 0,
  },
  {
    id: "uk-butcher-oak",
    market: "uk",
    material: "butcher_block",
    label: "Solid Oak Worktop (3000 × 620 mm)",
    shortLabel: "3 m Oak Worktop",
    slabLengthMm: 3000,
    slabWidthMm: 620,
    isLinearWorktop: true,
    defaultPricePerSlab: 0,
  },
  {
    id: "uk-laminate-3m",
    market: "uk",
    material: "laminate",
    label: "Laminate Worktop (3000 × 600 mm)",
    shortLabel: "3 m Laminate",
    slabLengthMm: 3000,
    slabWidthMm: 600,
    isLinearWorktop: true,
    defaultPricePerSlab: 0,
  },
  {
    id: "eu-quartz-jumbo",
    market: "eu",
    material: "quartz",
    label: "Jumbo Quartz Slab (3200 × 1600 mm · 5.12 m²)",
    shortLabel: "3200×1600 Quartz",
    slabLengthMm: 3200,
    slabWidthMm: 1600,
    isLinearWorktop: false,
    defaultPricePerSlab: 0,
  },
  {
    id: "eu-butcher-oak",
    market: "eu",
    material: "butcher_block",
    label: "Solid Oak Worktop (3000 × 635 mm)",
    shortLabel: "3 m Oak Worktop",
    slabLengthMm: 3000,
    slabWidthMm: 635,
    isLinearWorktop: true,
    defaultPricePerSlab: 0,
  },
  {
    id: "eu-laminate-3m",
    market: "eu",
    material: "laminate",
    label: "HPL Laminate Worktop (3050 × 600 mm)",
    shortLabel: "3.05 m HPL Worktop",
    slabLengthMm: 3050,
    slabWidthMm: 600,
    isLinearWorktop: true,
    defaultPricePerSlab: 0,
  },
];

export interface CountertopScenario {
  mode: ScenarioId;
  label: string;
  wastePercent: number;
  exactAreaM2: number;
  slabsNeeded: number;
  unitLabel: string;
  assumption: string;
}

export interface CountertopMaterialItem {
  id: string;
  name: string;
  category: string;
  exactQtyLabel: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
  packSizeLabel: string;
  defaultUnitPrice: number;
}

export interface CountertopInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  presetId: string;
  layout: CountertopLayout;
  mainRunMm: number;
  leftWingMm: number;
  rightWingMm: number;
  depthMm: number;
  includeIsland: boolean;
  islandLengthMm: number;
  islandWidthMm: number;
  sinkCutouts: number;
  cooktopCutouts: number;
  includeBacksplash: boolean;
  backsplashHeightMm: number;
  backsplashBoxCoverageM2: number;
  wasteMode: ScenarioId;
  edgeProfile?: CountertopEdgeProfile;
  includeFabricationFees?: boolean;
  includeSealer?: boolean;
  includeSubstrate?: boolean;
}

export interface CountertopResult {
  input: CountertopInput;
  preset: CountertopPreset;
  countertopAreaM2: number;
  islandAreaM2: number;
  totalSurfaceAreaM2: number;
  linearRunM: number;
  polishedEdgeM: number;
  backsplashWallRunM: number;
  backsplashAreaM2: number;
  backsplashBoxes: number;
  subwayTiles: { net: number; order: number };
  siliconeTubes: number;
  seamCount: number;
  substrateSheets: number;
  sealerBottles: number;
  scenarios: Record<ScenarioId, CountertopScenario>;
  activeScenario: CountertopScenario;
  slabsToOrder: number;
  materials: CountertopMaterialItem[];
  proofSteps: string[];
  estimatedCost: number;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function getCountertopPresetsForMarket(market: MarketStandard): CountertopPreset[] {
  return COUNTERTOP_PRESETS.filter((p) => p.market === market);
}

export function createDefaultCountertopInput(
  market: MarketStandard,
  unitSystem: UnitSystem,
): CountertopInput {
  const preset = getCountertopPresetsForMarket(market)[0] ?? COUNTERTOP_PRESETS[0]!;
  return {
    marketStandard: market,
    unitSystem,
    presetId: preset.id,
    layout: "l_shape",
    mainRunMm: market === "us" ? 3048 : 3000, // 10 ft or 3.0 m
    leftWingMm: market === "us" ? 2134 : 2100, // 7 ft or 2.1 m
    rightWingMm: market === "us" ? 1829 : 1800, // 6 ft or 1.8 m
    depthMm: market === "us" ? 648 : 620, // 25.5" or 620 mm
    includeIsland: true,
    islandLengthMm: market === "us" ? 1829 : 1800, // 6 ft or 1.8 m
    islandWidthMm: market === "us" ? 914 : 900, // 36" or 900 mm
    sinkCutouts: 1,
    cooktopCutouts: 0,
    includeBacksplash: true,
    backsplashHeightMm: market === "us" ? 18 * MM_PER_INCH : 450, // 18" or 450 mm
    backsplashBoxCoverageM2: market === "us" ? 10 / SQFT_PER_M2 : 1.0, // 10 sq ft or 1.0 m²
    wasteMode: "recommended",
    edgeProfile: "eased",
    includeFabricationFees: !preset.isLinearWorktop,
    includeSealer: preset.material === "granite" || preset.material === "butcher_block",
    includeSubstrate: false,
  };
}

export function computeCountertop(raw: CountertopInput): CountertopResult {
  const preset =
    COUNTERTOP_PRESETS.find((p) => p.id === raw.presetId) ??
    getCountertopPresetsForMarket(raw.marketStandard)[0] ??
    COUNTERTOP_PRESETS[0]!;

  const depthMm = clamp(raw.depthMm, 400, 1200);
  const mainRunMm = clamp(raw.mainRunMm, 600, 10000);
  const wingsFit = raw.layout === "straight" ||
    mainRunMm > depthMm * (raw.layout === "u_shape" ? 2 : 1);
  const leftWingMm =
    raw.layout === "l_shape" || raw.layout === "u_shape"
      ? clamp(raw.leftWingMm, depthMm + 300, 8000)
      : 0;
  const rightWingMm =
    raw.layout === "u_shape" ? clamp(raw.rightWingMm, depthMm + 300, 8000) : 0;
  const islandLengthMm = raw.includeIsland ? clamp(raw.islandLengthMm, 600, 5000) : 0;
  const islandWidthMm = raw.includeIsland ? clamp(raw.islandWidthMm, 500, 2000) : 0;
  const sinkCutouts = Math.round(clamp(raw.sinkCutouts, 0, 3));
  const cooktopCutouts = Math.round(clamp(raw.cooktopCutouts, 0, 2));
  const backsplashHeightMm = clamp(raw.backsplashHeightMm, 100, 1500);
  const backsplashBoxCoverageM2 = clamp(raw.backsplashBoxCoverageM2, 0.25, 4);
  const edgeProfile: CountertopEdgeProfile = raw.edgeProfile ?? "eased";
  const includeFabricationFees = raw.includeFabricationFees ?? !preset.isLinearWorktop;
  const includeSealer =
    raw.includeSealer ?? (preset.material === "granite" || preset.material === "butcher_block");
  const includeSubstrate = raw.includeSubstrate ?? false;

  const input: CountertopInput = {
    ...raw,
    presetId: preset.id,
    depthMm,
    mainRunMm,
    leftWingMm,
    rightWingMm,
    islandLengthMm,
    islandWidthMm,
    sinkCutouts,
    cooktopCutouts,
    backsplashHeightMm,
    backsplashBoxCoverageM2,
    edgeProfile,
    includeFabricationFees,
    includeSealer,
    includeSubstrate,
  };

  // Net countertop run area without double-counting inside corners
  const mainAreaMm2 = mainRunMm * depthMm;
  const leftNetLenMm = Math.max(0, leftWingMm - depthMm);
  const rightNetLenMm = Math.max(0, rightWingMm - depthMm);
  const countertopAreaM2 =
    (mainAreaMm2 + leftNetLenMm * depthMm + rightNetLenMm * depthMm) / 1_000_000;
  const islandAreaM2 = input.includeIsland ? (islandLengthMm * islandWidthMm) / 1_000_000 : 0;
  const totalSurfaceAreaM2 = countertopAreaM2 + islandAreaM2;

  // Linear run for strip worktops (butcher block / laminate) — island wider than top width counts 2× strips
  const islandLinearFactor = input.includeIsland
    ? Math.max(1, purchaseCeil(islandWidthMm / preset.slabWidthMm))
    : 0;
  const strips = purchaseCeil(depthMm / preset.slabWidthMm);
  const linearRunMm =
    (mainRunMm + leftNetLenMm + rightNetLenMm) * strips + islandLengthMm * islandLinearFactor;
  const linearRunM = linearRunMm / 1000;

  // Exposed polished front edges
  let polishedEdgeMm = mainRunMm;
  if (input.layout === "l_shape") {
    polishedEdgeMm = (mainRunMm - depthMm) + (leftWingMm - depthMm) + depthMm * 2;
  } else if (input.layout === "u_shape") {
    polishedEdgeMm =
      Math.max(0, mainRunMm - 2 * depthMm) +
      (leftWingMm - depthMm) +
      (rightWingMm - depthMm) +
      depthMm * 2;
  } else {
    polishedEdgeMm = mainRunMm + depthMm * 2;
  }
  if (input.includeIsland) {
    polishedEdgeMm += 2 * (islandLengthMm + islandWidthMm);
  }
  const polishedEdgeM = polishedEdgeMm / 1000;

  // Backsplash covers the wall perimeter along main + wing runs (never the freestanding island)
  const backsplashWallRunMm = mainRunMm + leftWingMm + rightWingMm;
  const backsplashWallRunM = backsplashWallRunMm / 1000;
  const backsplashAreaM2 = input.includeBacksplash
    ? (backsplashWallRunMm * backsplashHeightMm) / 1_000_000
    : 0;

  const slabAreaM2 = (preset.slabLengthMm * preset.slabWidthMm) / 1_000_000;
  const unitLabel = preset.isLinearWorktop
    ? raw.marketStandard === "us"
      ? "tops"
      : "worktops"
    : "slabs";

  const makeScenario = (
    mode: ScenarioId,
    label: string,
    wastePercent: number,
    assumption: string,
  ): CountertopScenario => {
    const exactAreaM2 = totalSurfaceAreaM2 * (1 + wastePercent / 100);
    let slabsNeeded: number;
    if (preset.isLinearWorktop) {
      const reqLenMm = linearRunMm * (1 + wastePercent / 100);
      slabsNeeded = Math.max(1, purchaseCeil(reqLenMm / preset.slabLengthMm));
    } else {
      // Stone slabs realistically yield ~85% usable nested rectangles after vein-matching & saw kerfs
      slabsNeeded = Math.max(1, purchaseCeil(exactAreaM2 / (slabAreaM2 * 0.85)));
    }
    return {
      mode,
      label,
      wastePercent,
      exactAreaM2,
      slabsNeeded: wingsFit ? slabsNeeded : 0,
      unitLabel,
      assumption,
    };
  };

  const scenarios: Record<ScenarioId, CountertopScenario> = {
    tight: makeScenario(
      "tight",
      "Tight",
      5,
      "Minimal vein-match & seam waste (+5%). Best for solid-color quartz or straight laminate.",
    ),
    recommended: makeScenario(
      "recommended",
      "Recommended",
      10,
      "Standard fabrication & seam allowance (+10%) for mitered corners, overhangs, and backsplash cuts.",
    ),
    safe: makeScenario(
      "safe",
      "Safe",
      15,
      "Extra reserve (+15%) for heavy book-matched marble veining, waterfall ends, or tight L/U seams.",
    ),
  };

  const activeScenario = scenarios[input.wasteMode];
  const slabsToOrder = activeScenario.slabsNeeded;

  // Backsplash tile boxes (with +12% cut waste around outlets & cabinets)
  const tileOrderAreaM2 = backsplashAreaM2 * 1.12;
  const subwayFaceM2 = 3 * 6 * MM_PER_INCH ** 2 / 1e6;
  const subwayTiles = {
    net: purchaseCeil(backsplashAreaM2 / subwayFaceM2),
    order: purchaseCeil(tileOrderAreaM2 / subwayFaceM2),
  };
  const backsplashBoxes = input.includeBacksplash
    ? Math.max(1, purchaseCeil(tileOrderAreaM2 / backsplashBoxCoverageM2))
    : 0;

  const siliconeTubes = Math.max(1, purchaseCeil((backsplashWallRunM + sinkCutouts * 2.5) / 8));
  const baseLayoutSeams = input.layout === "u_shape" ? 2 : input.layout === "l_shape" ? 1 : 0;
  // Each extra strip requires a longitudinal join, each extra length a cross join per strip.
  const joins = (length: number, count: number) =>
    length > 0 ? count * purchaseCeil(length / preset.slabLengthMm) - 1 : 0;
  const seamCount = baseLayoutSeams + joins(mainRunMm, strips) +
    joins(leftNetLenMm, strips) + joins(rightNetLenMm, strips) +
    joins(islandLengthMm, islandLinearFactor);
  const substrateSheetM2 = raw.marketStandard === "us" ? 2.97 : 2.88;
  const substrateSheets = includeSubstrate
    ? Math.max(1, purchaseCeil((totalSurfaceAreaM2 * 1.1) / substrateSheetM2))
    : 0;
  const sealerBottles = includeSealer ? Math.max(1, purchaseCeil(totalSurfaceAreaM2 / 10)) : 0;
  const isUs = raw.marketStandard === "us";

  const materials: CountertopMaterialItem[] = [
    {
      id: "countertop-slabs",
      name: preset.label,
      category: "Countertop",
      exactQtyLabel: `${formatArea(totalSurfaceAreaM2, input.unitSystem)} net (${activeScenario.label})`,
      purchaseCount: slabsToOrder,
      purchaseUnitLabel: unitLabel,
      packSizeLabel: `${formatMm(preset.slabLengthMm, input.unitSystem)} × ${formatMm(preset.slabWidthMm, input.unitSystem)}`,
      defaultUnitPrice: 0,
    },
  ];

  if (includeFabricationFees && !preset.isLinearWorktop) {
    const edgeRatePerM = edgeProfile === "mitered_waterfall" ? 95 : edgeProfile === "bullnose" ? 68 : 48;
    const edgeUnits = Math.max(1, purchaseCeil(polishedEdgeM));
    const profileTitle =
      edgeProfile === "mitered_waterfall"
        ? "CNC Mitered Waterfall & Polished Edge Fabrication"
        : edgeProfile === "bullnose"
          ? "CNC Full-Bullnose Edge Profiling & Polish"
          : "CNC Eased Edge Profiling & Polish";
    materials.push({
      id: "countertop-edge-fab",
      name: profileTitle,
      category: "Fabrication",
      exactQtyLabel: formatLinear(polishedEdgeM, input.unitSystem),
      purchaseCount: edgeUnits,
      purchaseUnitLabel: "m",
      packSizeLabel: "Finished linear meter",
      defaultUnitPrice: 0,
    });

    const totalCutouts = sinkCutouts + cooktopCutouts;
    if (totalCutouts > 0) {
      materials.push({
        id: "countertop-cutout-fab",
        name: "CNC Undermount Sink & Cooktop Cutout Fabrication",
        category: "Fabrication",
        exactQtyLabel: `${sinkCutouts} sink · ${cooktopCutouts} cooktop`,
        purchaseCount: totalCutouts,
        purchaseUnitLabel: totalCutouts === 1 ? "cutout" : "cutouts",
        packSizeLabel: "Includes inner polish & rod slots",
        defaultUnitPrice: 0,
      });
    }
  }

  if (seamCount > 0) {
    materials.push({
      id: "countertop-seams",
      name: preset.isLinearWorktop
        ? "Titebond Countertop T-Bolts & Seam Sealant Kit"
        : "Gorilla Grips / Seam Setter Epoxy & Color Tint Kit",
      category: "Installation Supplies",
      exactQtyLabel: `${seamCount} joint${seamCount === 1 ? "" : "s"} (${input.layout.replace("_", "-")})`,
      purchaseCount: seamCount,
      purchaseUnitLabel: seamCount === 1 ? "kit" : "kits",
      packSizeLabel: "1 joint hardware + cartridge",
      defaultUnitPrice: 0,
    });
  }

  if (includeSubstrate && substrateSheets > 0) {
    materials.push({
      id: "countertop-substrate",
      name: isUs
        ? '3/4" Cabinet-Grade Plywood Sub-Top (4\' × 8\')'
        : "18 mm Moisture-Resistant Plywood Sub-Top (1200×2400 mm)",
      category: "Substrate",
      exactQtyLabel: `${formatArea(totalSurfaceAreaM2 * 1.1, input.unitSystem)} (+10% rip cuts)`,
      purchaseCount: substrateSheets,
      purchaseUnitLabel: substrateSheets === 1 ? "sheet" : "sheets",
      packSizeLabel: isUs ? "4×8 ft (32 sq ft)" : "2.88 m² sheet",
      defaultUnitPrice: 0,
    });
  }

  if (includeSealer && sealerBottles > 0) {
    materials.push({
      id: "countertop-sealer",
      name:
        preset.material === "butcher_block"
          ? "Food-Safe Mineral Oil & Beeswax Wood Conditioner (16 oz)"
          : "Penetrating Fluoropolymer Stone Sealer (1 Qt / 1 L)",
      category: "Installation Supplies",
      exactQtyLabel: formatArea(totalSurfaceAreaM2, input.unitSystem),
      purchaseCount: sealerBottles,
      purchaseUnitLabel: sealerBottles === 1 ? "bottle" : "bottles",
      packSizeLabel: "~10 m² (105 sq ft) coverage",
      defaultUnitPrice: 0,
    });
  }

  if (input.includeBacksplash && backsplashBoxes > 0) {
    materials.push({
      id: "backsplash-tile",
      name: isUs
        ? "Backsplash Subway / Ceramic Wall Tile (10 sq ft box)"
        : "Backsplash Wall Tile Pack (1.0 m² box)",
      category: "Backsplash",
      exactQtyLabel: `${formatArea(backsplashAreaM2 * 1.12, input.unitSystem)} (+12% outlet cuts)`,
      purchaseCount: backsplashBoxes,
      purchaseUnitLabel: "boxes",
      packSizeLabel: formatArea(backsplashBoxCoverageM2, input.unitSystem) + " / box",
      defaultUnitPrice: 0,
    });
    materials.push({
      id: "backsplash-adhesive-grout",
      name: isUs
        ? "Backsplash Tile Mastic + Unsanded Grout Kit"
        : "Ready-Mixed Wall Tile Adhesive + Fine Grout",
      category: "Backsplash",
      exactQtyLabel: formatArea(backsplashAreaM2, input.unitSystem),
      purchaseCount: Math.max(1, purchaseCeil(backsplashAreaM2 / 4.5)),
      purchaseUnitLabel: "kits",
      packSizeLabel: isUs ? "Covers ~50 sq ft" : "Covers ~4.5 m²",
      defaultUnitPrice: 0,
    });
  }

  materials.push({
    id: "countertop-silicone",
    name: isUs
      ? "100% Kitchen & Bath Neutral-Cure Silicone Caulk (10 oz)"
      : "Sanitary Neutral-Cure Silicone Sealant (310 ml)",
    category: "Installation Supplies",
    exactQtyLabel: `${formatLinear(backsplashWallRunM, input.unitSystem)} wall joint + ${sinkCutouts} sink`,
    purchaseCount: siliconeTubes,
    purchaseUnitLabel: "tubes",
    packSizeLabel: isUs ? "10 oz cartridge" : "310 ml cartridge",
    defaultUnitPrice: 0,
  });

  if (!wingsFit) materials.length = 0;
  const estimatedCost = materials.reduce(
    (sum, m) => sum + m.purchaseCount * m.defaultUnitPrice,
    0,
  );

  const proofSteps: string[] = [
    `Countertop Net Area (${input.layout.replace("_", "-").toUpperCase()}, corners non-overlapping): ${formatArea(countertopAreaM2, input.unitSystem)}${
      input.includeIsland ? ` + Island ${formatArea(islandAreaM2, input.unitSystem)}` : ""
    } = ${formatArea(totalSurfaceAreaM2, input.unitSystem)}.`,
    `Cutouts (${sinkCutouts} sink, ${cooktopCutouts} cooktop): Fabricators bill gross slab area across cutouts — sink/cooktop holes are NOT deducted from material area.`,
    `Exposed Polished Edge Length: ${formatLinear(polishedEdgeM, input.unitSystem)} (front counter edges${
      input.includeIsland ? " + 4-sided island perimeter" : ""
    }).`,
    preset.isLinearWorktop
      ? `Linear Worktop Count (${strips} strip(s) across depth, ${islandLinearFactor} across island): ceil(${formatLinear(linearRunM * (1 + activeScenario.wastePercent / 100), input.unitSystem)} ÷ ${formatMm(preset.slabLengthMm, input.unitSystem)}) = ${slabsToOrder} ${unitLabel}.`
      : `Slab Count (85% nesting yield, ${activeScenario.label} +${activeScenario.wastePercent}%): ceil(${formatArea(activeScenario.exactAreaM2, input.unitSystem)} ÷ ${formatArea(slabAreaM2 * 0.85, input.unitSystem)} usable/slab) = ${slabsToOrder} ${unitLabel}.`,
    ...(input.includeBacksplash
      ? [
          `Backsplash Area: ${formatLinear(backsplashWallRunM, input.unitSystem)} wall run × ${formatMm(backsplashHeightMm, input.unitSystem)} height = ${formatArea(backsplashAreaM2, input.unitSystem)} → ${backsplashBoxes} tile box${backsplashBoxes === 1 ? "" : "es"} (+12% outlet cuts).`,
        ]
      : []),
    `Seam & Layer Spec: ${seamCount} corner/span seam${seamCount === 1 ? "" : "s"}, ${edgeProfile.replace("_", " ")} edge profile${includeSubstrate ? `, ${substrateSheets} plywood sub-top sheet(s)` : ""}${includeSealer ? `, ${sealerBottles} sealer/oil bottle(s)` : ""}.`,
  ];

  return {
    input,
    preset,
    countertopAreaM2,
    islandAreaM2,
    totalSurfaceAreaM2,
    linearRunM,
    polishedEdgeM,
    backsplashWallRunM,
    backsplashAreaM2,
    backsplashBoxes,
    subwayTiles,
    siliconeTubes,
    seamCount,
    substrateSheets,
    sealerBottles,
    scenarios,
    activeScenario,
    slabsToOrder,
    materials,
    proofSteps,
    estimatedCost,
  };
}
