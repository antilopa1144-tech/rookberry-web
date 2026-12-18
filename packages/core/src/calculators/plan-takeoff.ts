import { purchaseCeil } from "../engine/packaging";
import { formatArea, formatLinear, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";
import type { MarketStandard, UnitSystem } from "../types/region";
import type { MaterialLineItem, MathProofStep } from "./drywall";

export interface PlanPointPx {
  x: number;
  y: number;
}

export type PlanTraceKind = "area" | "length" | "count";

export type PlanTradeId =
  | "flooring"
  | "tile"
  | "paint_ceiling"
  | "drywall_ceiling"
  | "concrete_slab"
  | "roofing"
  | "wall_drywall"
  | "wall_paint"
  | "baseboard"
  | "fence"
  | "gutter"
  | "recessed_light"
  | "outlet"
  | "door"
  | "post";

export interface PlanTradeMeta {
  id: PlanTradeId;
  kind: PlanTraceKind;
  label: string;
  color: string;
}

export const PLAN_TRADE_CATALOG: PlanTradeMeta[] = [
  { id: "flooring", kind: "area", label: "LVP / Hardwood Flooring", color: "#d96b27" },
  { id: "tile", kind: "area", label: "Ceramic / Porcelain Tile", color: "#2563eb" },
  { id: "paint_ceiling", kind: "area", label: "Ceiling Paint (2 coats)", color: "#7c3aed" },
  { id: "drywall_ceiling", kind: "area", label: "Ceiling Drywall / Plasterboard", color: "#0891b2" },
  { id: "concrete_slab", kind: "area", label: "Concrete Slab (4\" / 100 mm)", color: "#64748b" },
  { id: "roofing", kind: "area", label: "Roof Plan Shingles / Sheets", color: "#b45309" },
  { id: "wall_drywall", kind: "length", label: "Wall Framing & Drywall Run", color: "#0284c7" },
  { id: "wall_paint", kind: "length", label: "Interior Wall Paint (2 coats)", color: "#9333ea" },
  { id: "baseboard", kind: "length", label: "Baseboard / Skirting Trim", color: "#059669" },
  { id: "fence", kind: "length", label: "Fence Perimeter Run", color: "#65a30d" },
  { id: "gutter", kind: "length", label: "Eave Gutter Run", color: "#0d9488" },
  { id: "recessed_light", kind: "count", label: "Recessed Downlights", color: "#eab308" },
  { id: "outlet", kind: "count", label: "Receptacles / Outlets", color: "#e11d48" },
  { id: "door", kind: "count", label: "Interior Doors & Trim Kits", color: "#8b5cf6" },
  { id: "post", kind: "count", label: "Structural / Deck Posts", color: "#ea580c" },
];

export interface PlanScaleCalibration {
  p1: PlanPointPx;
  p2: PlanPointPx;
  realLengthMm: number;
}

export interface PlanTrace {
  id: string;
  label: string;
  room: string;
  kind: PlanTraceKind;
  trade: PlanTradeId;
  points: PlanPointPx[];
  closed?: boolean;
  isDeduction?: boolean;
  wastePercent?: number;
}

export interface PlanTakeoffInput {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  calibration: PlanScaleCalibration;
  wallHeightMm: number;
  slabThicknessMm: number;
  traces: PlanTrace[];
}

export interface MeasuredPlanTrace {
  id: string;
  label: string;
  room: string;
  kind: PlanTraceKind;
  trade: PlanTradeId;
  isDeduction: boolean;
  wastePercent: number;
  areaM2: number;
  lengthM: number;
  count: number;
  displayValue: string;
}

export interface PlanTakeoffResult {
  mmPerPx: number;
  pxDistance: number;
  netAreaM2: number;
  grossAreaM2: number;
  deductionAreaM2: number;
  totalLinearM: number;
  totalCounts: number;
  measuredTraces: MeasuredPlanTrace[];
  materials: Array<MaterialLineItem & { room?: string }>;
  mathProof: MathProofStep[];
  warnings: string[];
}

export function computePixelDistance(p1: PlanPointPx, p2: PlanPointPx): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.hypot(dx, dy);
}

export function computeScaleMmPerPx(
  p1: PlanPointPx,
  p2: PlanPointPx,
  realLengthMm: number,
): { mmPerPx: number; pxDistance: number } {
  const span = computePixelDistance(p1, p2);
  const pxDistance = Number.isFinite(span) ? span : 0;
  const valid = pxDistance > 0 && Number.isFinite(realLengthMm) && realLengthMm > 0;
  return {
    mmPerPx: valid ? realLengthMm / pxDistance : 0,
    pxDistance,
  };
}

export function computePolygonAreaMm2(points: PlanPointPx[], mmPerPx: number): number {
  if (points.length < 3 || mmPerPx <= 0) return 0;
  let twiceAreaPx = 0;
  for (let i = 0; i < points.length; i += 1) {
    const cur = points[i]!;
    const next = points[(i + 1) % points.length]!;
    twiceAreaPx += cur.x * next.y - next.x * cur.y;
  }
  const areaPx2 = Math.abs(twiceAreaPx) * 0.5;
  return areaPx2 * mmPerPx * mmPerPx;
}

export function computePolylineLengthMm(
  points: PlanPointPx[],
  mmPerPx: number,
  closed = false,
): number {
  if (points.length < 2 || mmPerPx <= 0) return 0;
  let pxLen = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    pxLen += computePixelDistance(points[i]!, points[i + 1]!);
  }
  if (closed && points.length > 2) {
    pxLen += computePixelDistance(points[points.length - 1]!, points[0]!);
  }
  return pxLen * mmPerPx;
}

function roundUp(value: number): number {
  return Math.max(0, purchaseCeil(value));
}

export function computePlanTakeoff(input: PlanTakeoffInput): PlanTakeoffResult {
  const { mmPerPx, pxDistance } = computeScaleMmPerPx(
    input.calibration.p1,
    input.calibration.p2,
    input.calibration.realLengthMm,
  );
  const wallHeightMm = Math.max(1000, Math.min(8000, input.wallHeightMm || 2440));
  const slabThicknessMm = Math.max(50, Math.min(600, input.slabThicknessMm || 100));
  const unitSys = input.unitSystem;
  const market = input.marketStandard;
  const isUs = market === "us";

  const measuredTraces: MeasuredPlanTrace[] = [];
  let grossAreaM2 = 0;
  let deductionAreaM2 = 0;
  let totalLinearM = 0;
  let totalCounts = 0;

  interface Bucket {
    room: string;
    trade: PlanTradeId;
    areaM2: number;
    lengthM: number;
    count: number;
    grossArea: number;
    bufferedArea: number;
    bufferedLength: number;
  }
  const buckets = new Map<string, Bucket>();

  for (const trace of input.traces) {
    const wastePct = Math.max(0, Math.min(50, trace.wastePercent ?? (trace.kind === "area" ? 10 : 8)));
    const isDed = Boolean(trace.isDeduction && trace.kind === "area");
    let areaM2 = 0;
    let lengthM = 0;
    let count = 0;
    let displayValue = "—";

    if (trace.kind === "area") {
      areaM2 = computePolygonAreaMm2(trace.points, mmPerPx) / 1_000_000;
      if (isDed) {
        deductionAreaM2 += areaM2;
        displayValue = `-${formatArea(areaM2, unitSys)}`;
      } else {
        grossAreaM2 += areaM2;
        displayValue = formatArea(areaM2, unitSys);
      }
    } else if (trace.kind === "length") {
      lengthM = computePolylineLengthMm(trace.points, mmPerPx, Boolean(trace.closed)) / 1000;
      totalLinearM += lengthM;
      displayValue = formatLinear(lengthM, unitSys);
    } else {
      count = trace.points.length;
      totalCounts += count;
      displayValue = `${count} pcs`;
    }

    measuredTraces.push({
      id: trace.id,
      label: trace.label,
      room: trace.room || "Main Plan",
      kind: trace.kind,
      trade: trace.trade,
      isDeduction: isDed,
      wastePercent: wastePct,
      areaM2,
      lengthM,
      count,
      displayValue,
    });

    const bKey = JSON.stringify([trace.room || "Main Plan", trace.trade]);
    const existing = buckets.get(bKey) ?? {
      room: trace.room || "Main Plan",
      trade: trace.trade,
      areaM2: 0,
      lengthM: 0,
      count: 0,
      grossArea: 0, bufferedArea: 0, bufferedLength: 0,
    };
    const sign = isDed ? -1 : 1;
    // A deduction shares the weighted allowance of positive surfaces in this room/trade.
    // The order of drawing or deleting traces must not change the estimate.
    existing.areaM2 += sign * areaM2;
    if (!isDed) {
      existing.grossArea += areaM2;
      existing.bufferedArea += areaM2 * (1 + wastePct / 100);
    }
    existing.bufferedLength += lengthM * (1 + wastePct / 100);
    existing.lengthM += lengthM;
    existing.count += count;
    buckets.set(bKey, existing);
  }

  const materials: Array<MaterialLineItem & { room?: string }> = [];
  let idx = 0;
  for (const b of buckets.values()) {
    idx += 1;
    const netArea = b.grossArea ? Math.max(0, b.areaM2) * b.bufferedArea / b.grossArea : 0;
    const netLen = b.bufferedLength;
    const wallH_M = wallHeightMm / 1000;

    switch (b.trade) {
      case "flooring": {
        if (netArea <= 0) break;
        const boxCovM2 = isUs ? 24 * 0.3048 ** 2 : 2.13; // ~24 sq ft vs 2.13 m²
        const boxes = roundUp(netArea / boxCovM2);
        materials.push({
          id: `pt-floor-${idx}`,
          room: b.room,
          category: "finishing",
          name: isUs ? "LVP / Engineered Flooring Box (24 sq ft)" : "Laminate / LVT Pack (2.13 m²)",
          subtitle: `${b.room} floor trace`,
          exactQtyLabel: formatArea(b.areaM2, unitSys),
          purchaseCount: boxes,
          purchaseUnitLabel: boxes === 1 ? "box" : "boxes",
          packSizeLabel: isUs ? "24 sq ft/box" : "2.13 m²/pack",
          defaultUnitPrice: 0,
          affiliateQuery: "lvp flooring",
        });
        break;
      }
      case "tile": {
        if (netArea <= 0) break;
        const boxM2 = isUs ? 1.39 : 1.44; // ~15 sq ft
        const boxes = roundUp(netArea / boxM2);
        const mortarBags = Math.max(1, roundUp(netArea / 5.5));
        materials.push(
          {
            id: `pt-tile-${idx}`,
            room: b.room,
            category: "finishing",
            name: isUs ? "Porcelain Floor Tile Carton (15 sq ft)" : "Porcelain Tile Box (1.44 m²)",
            subtitle: `${b.room} tile trace`,
            exactQtyLabel: formatArea(b.areaM2, unitSys),
            purchaseCount: boxes,
            purchaseUnitLabel: boxes === 1 ? "box" : "boxes",
            packSizeLabel: isUs ? "15 sq ft/box" : "1.44 m²/box",
            defaultUnitPrice: 0,
            affiliateQuery: "porcelain floor tile",
          },
          {
            id: `pt-thinset-${idx}`,
            room: b.room,
            category: "finishing",
            name: isUs ? "Modified Thinset Mortar (50 lb bag)" : "Flexible C2 Tile Adhesive (20 kg bag)",
            subtitle: `${b.room} tile adhesive`,
            exactQtyLabel: formatArea(b.areaM2, unitSys),
            purchaseCount: mortarBags,
            purchaseUnitLabel: mortarBags === 1 ? "bag" : "bags",
            packSizeLabel: isUs ? "50 lb bag" : "20 kg bag",
            defaultUnitPrice: 0,
            affiliateQuery: "thinset mortar",
          },
        );
        break;
      }
      case "paint_ceiling": {
        if (netArea <= 0) break;
        const covPerUnitM2 = isUs ? 350 * 0.3048 ** 2 : 30; // ~350 sq ft/gal vs 2.5L–3L tin
        const twoCoatsM2 = netArea * 2;
        const tins = Math.max(1, roundUp(twoCoatsM2 / covPerUnitM2));
        materials.push({
          id: `pt-cpaint-${idx}`,
          room: b.room,
          category: "finishing",
          name: isUs ? "Flat Ceiling Paint (1 Gallon)" : "Matt Ceiling Emulsion (2.5 L Tin)",
          subtitle: `${b.room} 2 coats`,
          exactQtyLabel: formatArea(b.areaM2 * 2, unitSys),
          purchaseCount: tins,
          purchaseUnitLabel: isUs ? (tins === 1 ? "gal" : "gals") : tins === 1 ? "tin" : "tins",
          packSizeLabel: isUs ? "350 sq ft/gal" : "30 m²/tin",
          defaultUnitPrice: 0,
          affiliateQuery: "ceiling paint",
        });
        break;
      }
      case "drywall_ceiling": {
        if (netArea <= 0) break;
        const sheetM2 = isUs ? 32 * 0.3048 ** 2 : 2.88; // 4x8 vs 1200x2400
        const sheets = Math.max(1, roundUp(netArea / sheetM2));
        materials.push({
          id: `pt-cdry-${idx}`,
          room: b.room,
          category: "sheets",
          name: isUs ? '5/8" Sag-Resistant Drywall 4×8 ft' : "12.5 mm Plasterboard 1200×2400 mm",
          subtitle: `${b.room} ceiling boards`,
          exactQtyLabel: formatArea(b.areaM2, unitSys),
          purchaseCount: sheets,
          purchaseUnitLabel: sheets === 1 ? "sheet" : "sheets",
          packSizeLabel: isUs ? "32 sq ft/sheet" : "2.88 m²/sheet",
          defaultUnitPrice: 0,
          affiliateQuery: "drywall sheet",
        });
        break;
      }
      case "concrete_slab": {
        if (netArea <= 0) break;
        const volM3 = netArea * (slabThicknessMm / 1000);
        const bagYieldM3 = isUs ? 0.6 * 0.3048 ** 3 : 0.0125; // 80 lb vs 25 kg
        const bags = roundUp(volM3 / bagYieldM3);
        materials.push({
          id: `pt-conc-${idx}`,
          room: b.room,
          category: "framing",
          name: isUs ? `Concrete Slab (${volM3.toFixed(2)} m³ · 80 lb Bags)` : `Concrete Slab (${volM3.toFixed(2)} m³ · 25 kg Bags)`,
          subtitle: `${slabThicknessMm} mm slab thickness`,
          exactQtyLabel: `${volM3.toFixed(2)} m³`,
          purchaseCount: bags,
          purchaseUnitLabel: bags === 1 ? "bag" : "bags",
          packSizeLabel: isUs ? "80 lb = 0.6 cu ft" : "25 kg = 12.5 L",
          defaultUnitPrice: 0,
          affiliateQuery: "concrete mix bag",
        });
        break;
      }
      case "roofing": {
        if (netArea <= 0) break;
        const bundleM2 = isUs ? 33.3 * 0.3048 ** 2 : 3.0;
        const bundles = Math.max(1, roundUp(netArea / bundleM2));
        materials.push({
          id: `pt-roof-${idx}`,
          room: b.room,
          category: "sheets",
          name: isUs ? "Architectural Shingle Bundle (33.3 sq ft)" : "Roofing Slate / Shingle Pack (3.0 m²)",
          subtitle: `${b.room} roof polygon`,
          exactQtyLabel: formatArea(b.areaM2, unitSys),
          purchaseCount: bundles,
          purchaseUnitLabel: bundles === 1 ? "bundle" : "bundles",
          packSizeLabel: isUs ? "33.3 sq ft" : "3.0 m²",
          defaultUnitPrice: 0,
          affiliateQuery: "roof shingles",
        });
        break;
      }
      case "wall_drywall": {
        if (netLen <= 0) break;
        const wallAreaM2 = netLen * wallH_M;
        const sheetM2 = isUs ? 32 * 0.3048 ** 2 : 2.88;
        const sheets = Math.max(1, roundUp(wallAreaM2 / sheetM2));
        const studSpacingM = isUs ? 0.4064 : 0.6;
        const studs = Math.max(2, roundUp(netLen / studSpacingM) + 2);
        materials.push(
          {
            id: `pt-wdry-${idx}`,
            room: b.room,
            category: "sheets",
            name: isUs ? '1/2" Gypsum Drywall 4×8 ft' : "12.5 mm Wall Plasterboard 1200×2400 mm",
            subtitle: `${b.room} perimeter walls`,
            exactQtyLabel: formatArea(wallAreaM2, unitSys),
            purchaseCount: sheets,
            purchaseUnitLabel: sheets === 1 ? "sheet" : "sheets",
            packSizeLabel: isUs ? "32 sq ft/sheet" : "2.88 m²/sheet",
            defaultUnitPrice: 0,
            affiliateQuery: "drywall panel",
          },
          {
            id: `pt-wstud-${idx}`,
            room: b.room,
            category: "framing",
            name: isUs ? '2×4×8\' SPF Framing Studs (16" OC)' : "45×95 mm CLS / KVH Studs (600 mm OC)",
            subtitle: `${b.room} wall framing`,
            exactQtyLabel: formatLinear(b.lengthM, unitSys),
            purchaseCount: studs,
            purchaseUnitLabel: studs === 1 ? "stud" : "studs",
            packSizeLabel: isUs ? "8 ft length" : "2.4 m length",
            defaultUnitPrice: 0,
            affiliateQuery: "2x4 framing stud",
          },
        );
        break;
      }
      case "wall_paint": {
        if (netLen <= 0) break;
        const wallArea2CoatsM2 = netLen * wallH_M * 2;
        const covM2 = isUs ? 350 * 0.3048 ** 2 : 30;
        const tins = Math.max(1, roundUp(wallArea2CoatsM2 / covM2));
        materials.push({
          id: `pt-wpaint-${idx}`,
          room: b.room,
          category: "finishing",
          name: isUs ? "Interior Eggshell Wall Paint (1 Gallon)" : "Washable Wall Emulsion (2.5 L Tin)",
          subtitle: `${b.room} walls · 2 coats`,
          exactQtyLabel: formatArea(wallArea2CoatsM2, unitSys),
          purchaseCount: tins,
          purchaseUnitLabel: isUs ? (tins === 1 ? "gal" : "gals") : tins === 1 ? "tin" : "tins",
          packSizeLabel: isUs ? "350 sq ft/gal" : "30 m²/tin",
          defaultUnitPrice: 0,
          affiliateQuery: "interior wall paint",
        });
        break;
      }
      case "baseboard": {
        if (netLen <= 0) break;
        const stickM = isUs ? 2.4384 : 2.4; // 8 ft vs 2.4 m
        const sticks = Math.max(1, roundUp(netLen / stickM));
        materials.push({
          id: `pt-trim-${idx}`,
          room: b.room,
          category: "finishing",
          name: isUs ? 'MDF Baseboard Moulding (8 ft Stick)' : "MDF Skirting Board (2.4 m Length)",
          subtitle: `${b.room} trim run`,
          exactQtyLabel: formatLinear(b.lengthM, unitSys),
          purchaseCount: sticks,
          purchaseUnitLabel: sticks === 1 ? "stick" : "sticks",
          packSizeLabel: isUs ? "8 ft/stick" : "2.4 m/length",
          defaultUnitPrice: 0,
          affiliateQuery: "baseboard moulding",
        });
        break;
      }
      case "fence": {
        if (netLen <= 0) break;
        const panelM = isUs ? 2.4384 : 1.83;
        const bays = Math.max(1, roundUp(netLen / panelM));
        const posts = bays + 1;
        materials.push(
          {
            id: `pt-fpanel-${idx}`,
            room: b.room,
            category: "framing",
            name: isUs ? "6×8 ft Cedar Fence Section" : "1.83 m Timber Fence Bay",
            subtitle: `${b.room} fence run`,
            exactQtyLabel: formatLinear(b.lengthM, unitSys),
            purchaseCount: bays,
            purchaseUnitLabel: bays === 1 ? "bay" : "bays",
            packSizeLabel: isUs ? "8 ft span" : "1.83 m span",
            defaultUnitPrice: 0,
            affiliateQuery: "wood fence panel",
          },
          {
            id: `pt-fpost-${idx}`,
            room: b.room,
            category: "framing",
            name: isUs ? "4×4×8' Pressure-Treated Fence Post" : "100×100 mm Treated Fence Post (2.4 m)",
            subtitle: `${b.room} line posts`,
            exactQtyLabel: `${posts} posts`,
            purchaseCount: posts,
            purchaseUnitLabel: posts === 1 ? "post" : "posts",
            packSizeLabel: isUs ? "8 ft post" : "2.4 m post",
            defaultUnitPrice: 0,
            affiliateQuery: "4x4 fence post",
          },
        );
        break;
      }
      case "gutter": {
        if (netLen <= 0) break;
        const secM = isUs ? 3.048 : 4.0;
        const sections = Math.max(1, roundUp(netLen / secM));
        materials.push({
          id: `pt-gut-${idx}`,
          room: b.room,
          category: "framing",
          name: isUs ? '5" K-Style Aluminum Gutter (10 ft Section)' : "112 mm Half-Round Gutter (4.0 m Length)",
          subtitle: `${b.room} eave drainage`,
          exactQtyLabel: formatLinear(b.lengthM, unitSys),
          purchaseCount: sections,
          purchaseUnitLabel: sections === 1 ? "length" : "lengths",
          packSizeLabel: isUs ? "10 ft/length" : "4.0 m/length",
          defaultUnitPrice: 0,
          affiliateQuery: "aluminum gutter section",
        });
        break;
      }
      case "recessed_light": {
        if (b.count <= 0) break;
        materials.push({
          id: `pt-light-${idx}`,
          room: b.room,
          category: "fasteners",
          name: isUs ? '4" / 6" Slim LED Recessed Downlight (IC Rated)' : "LED Fire-Rated Recessed Downlight (IP65)",
          subtitle: `${b.room} lighting count`,
          exactQtyLabel: `${b.count} pins`,
          purchaseCount: b.count,
          purchaseUnitLabel: b.count === 1 ? "fixture" : "fixtures",
          packSizeLabel: "1 fixture each",
          defaultUnitPrice: 0,
          affiliateQuery: "recessed led downlight",
        });
        break;
      }
      case "outlet": {
        if (b.count <= 0) break;
        materials.push({
          id: `pt-out-${idx}`,
          room: b.room,
          category: "fasteners",
          name: isUs ? "15A/20A Tamper-Resistant Duplex Receptacle + Box" : "Double Switched Socket + Back Box",
          subtitle: `${b.room} electrical points`,
          exactQtyLabel: `${b.count} pins`,
          purchaseCount: b.count,
          purchaseUnitLabel: b.count === 1 ? "set" : "sets",
          packSizeLabel: "Outlet + box + plate",
          defaultUnitPrice: 0,
          affiliateQuery: "duplex receptacle kit",
        });
        break;
      }
      case "door": {
        if (b.count <= 0) break;
        materials.push({
          id: `pt-door-${idx}`,
          room: b.room,
          category: "framing",
          name: isUs ? "Pre-Hung Interior Door + Casing Kit" : "Internal Door Leaf + Lining & Architrave Set",
          subtitle: `${b.room} door openings`,
          exactQtyLabel: `${b.count} doors`,
          purchaseCount: b.count,
          purchaseUnitLabel: b.count === 1 ? "door" : "doors",
          packSizeLabel: "Complete door unit",
          defaultUnitPrice: 0,
          affiliateQuery: "interior prehung door",
        });
        break;
      }
      case "post": {
        if (b.count <= 0) break;
        materials.push({
          id: `pt-post-${idx}`,
          room: b.room,
          category: "framing",
          name: isUs ? "4×4 / 6×6 Structural Post + Concrete Pier Bag" : "100×100 mm Treated Post + Postcrete Bag",
          subtitle: `${b.room} post layout`,
          exactQtyLabel: `${b.count} pins`,
          purchaseCount: b.count,
          purchaseUnitLabel: b.count === 1 ? "post" : "posts",
          packSizeLabel: "Post + footing mix",
          defaultUnitPrice: 0,
          affiliateQuery: "deck structural post",
        });
        break;
      }
    }
  }

  const netAreaM2 = [...buckets.values()].reduce((s,b)=>s+Math.max(0,b.areaM2),0);
  const excessDeduction = [...buckets.values()].some(b => b.areaM2 < -1e-9);
  const warnings: string[] = [];
  if (excessDeduction) warnings.push("Excess deductions ignored within each room and trade. Check the boundaries and the selected trade.");
  if (!mmPerPx) {
    materials.length = 0;
    warnings.push("Select two distinct points and a positive dimension to calibrate the plan before ordering.");
  } else if (pxDistance < 20) {
    warnings.push("Calibration segment is very short (< 20 px) — re-calibrate across the longest known dimension for tighter accuracy.");
  }
  if (input.traces.length === 0) {
    warnings.push("Click on the plan to calibrate scale and add at least one Area, Length, or Pin trace.");
  }

  const mathProof: MathProofStep[] = [
    {
      step: "1. Scale Ratio",
      formula: !mmPerPx ? "Calibration required" : `${Math.round(input.calibration.realLengthMm)} mm ÷ ${pxDistance.toFixed(1)} px`,
      result: `${mmPerPx.toFixed(2)} mm/px`,
    },
    {
      step: "2. Area Sum (Shoelace)",
      formula: `${formatArea(grossAreaM2, unitSys)} gross − ${formatArea(deductionAreaM2, unitSys)} deductions`,
      result: formatArea(netAreaM2, unitSys) + (excessDeduction ? " (each room and trade floored at zero)" : ""),
    },
    {
      step: "3. Perimeter & Pins",
      formula: `${measuredTraces.filter((t) => t.kind === "length").length} linear runs, ${totalCounts} marker pins`,
      result: `${formatLinear(totalLinearM, unitSys)} · ${totalCounts} pcs`,
    },
  ];

  return {
    mmPerPx,
    pxDistance,
    netAreaM2,
    grossAreaM2,
    deductionAreaM2,
    totalLinearM,
    totalCounts,
    measuredTraces,
    materials,
    mathProof,
    warnings,
  };
}

export interface PlanBlueprintPreset {
  id: string;
  label: string;
  roomSummary: string;
  canvasWidth: number;
  canvasHeight: number;
  calibration: PlanScaleCalibration;
  wallHeightMm: number;
  slabThicknessMm: number;
  traces: PlanTrace[];
}

export const PLAN_BLUEPRINT_PRESETS: Record<MarketStandard, PlanBlueprintPreset> = {
  us: {
    id: "us-suite-plan",
    label: "1 Bedroom + Bath Suite (24' × 14' Plan)",
    roomSummary: "24' × 14' residential remodel blueprint with living suite, tiled bath, recessed lights & doors",
    canvasWidth: 960,
    canvasHeight: 600,
    calibration: {
      p1: { x: 110, y: 500 },
      p2: { x: 830, y: 500 },
      realLengthMm: 24 * MM_PER_FOOT, // 720 px = 24 ft -> 1 ft = 30 px
    },
    wallHeightMm: 8 * MM_PER_FOOT,
    slabThicknessMm: 4 * MM_PER_INCH,
    traces: [
      {
        id: "t-us-lvp",
        label: "Suite Main Floor",
        room: "Bedroom Suite",
        kind: "area",
        trade: "flooring",
        wastePercent: 10,
        points: [
          { x: 110, y: 100 },
          { x: 560, y: 100 },
          { x: 560, y: 460 },
          { x: 110, y: 460 },
        ],
      },
      {
        id: "t-us-bath-tile",
        label: "En-Suite Bath Floor",
        room: "En-Suite Bath",
        kind: "area",
        trade: "tile",
        wastePercent: 12,
        points: [
          { x: 560, y: 100 },
          { x: 830, y: 100 },
          { x: 830, y: 340 },
          { x: 560, y: 340 },
        ],
      },
      {
        id: "t-us-walls",
        label: "Suite Perimeter & Partition Walls",
        room: "Bedroom Suite",
        kind: "length",
        trade: "wall_drywall",
        closed: false,
        wastePercent: 8,
        points: [
          { x: 110, y: 100 },
          { x: 560, y: 100 },
          { x: 560, y: 460 },
          { x: 110, y: 460 },
          { x: 110, y: 100 },
        ],
      },
      {
        id: "t-us-lights",
        label: "Suite Downlights",
        room: "Bedroom Suite",
        kind: "count",
        trade: "recessed_light",
        points: [
          { x: 225, y: 190 },
          { x: 445, y: 190 },
          { x: 225, y: 370 },
          { x: 445, y: 370 },
          { x: 695, y: 220 },
        ],
      },
      {
        id: "t-us-doors",
        label: "Suite Entry & Bath Doors",
        room: "Bedroom Suite",
        kind: "count",
        trade: "door",
        points: [
          { x: 560, y: 220 },
          { x: 695, y: 460 },
        ],
      },
    ],
  },
  uk: {
    id: "uk-flat-plan",
    label: "Kitchen-Diner + WC Extension (7.2 × 4.2 m)",
    roomSummary: "7.2 m × 4.2 m UK ground floor renovation plan calibrated in millimetres",
    canvasWidth: 960,
    canvasHeight: 600,
    calibration: {
      p1: { x: 110, y: 500 },
      p2: { x: 830, y: 500 },
      realLengthMm: 7200, // 720 px = 7200 mm -> 10 mm/px
    },
    wallHeightMm: 2400,
    slabThicknessMm: 100,
    traces: [
      {
        id: "t-uk-lvp",
        label: "Kitchen & Diner Floor",
        room: "Kitchen-Diner",
        kind: "area",
        trade: "flooring",
        wastePercent: 10,
        points: [
          { x: 110, y: 100 },
          { x: 560, y: 100 },
          { x: 560, y: 460 },
          { x: 110, y: 460 },
        ],
      },
      {
        id: "t-uk-tile",
        label: "Utility & WC Floor Tiles",
        room: "Utility & WC",
        kind: "area",
        trade: "tile",
        wastePercent: 12,
        points: [
          { x: 560, y: 100 },
          { x: 830, y: 100 },
          { x: 830, y: 340 },
          { x: 560, y: 340 },
        ],
      },
      {
        id: "t-uk-trim",
        label: "Skirting Perimeter Run",
        room: "Kitchen-Diner",
        kind: "length",
        trade: "baseboard",
        closed: true,
        wastePercent: 8,
        points: [
          { x: 110, y: 100 },
          { x: 560, y: 100 },
          { x: 560, y: 460 },
          { x: 110, y: 460 },
        ],
      },
      {
        id: "t-uk-lights",
        label: "IP65 Ceiling Downlights",
        room: "Kitchen-Diner",
        kind: "count",
        trade: "recessed_light",
        points: [
          { x: 225, y: 190 },
          { x: 445, y: 190 },
          { x: 225, y: 370 },
          { x: 445, y: 370 },
          { x: 695, y: 220 },
        ],
      },
    ],
  },
  eu: {
    id: "eu-wohnung-plan",
    label: "Apartment Remodel Plan (7,20 × 4,20 m DIN)",
    roomSummary: "7,20 m × 4,20 m metric architectural floorplan with DIN calibration & multi-room takeoff",
    canvasWidth: 960,
    canvasHeight: 600,
    calibration: {
      p1: { x: 110, y: 500 },
      p2: { x: 830, y: 500 },
      realLengthMm: 7200,
    },
    wallHeightMm: 2500,
    slabThicknessMm: 100,
    traces: [
      {
        id: "t-eu-floor",
        label: "Living / Bedroom Parkett",
        room: "Wohnzimmer",
        kind: "area",
        trade: "flooring",
        wastePercent: 10,
        points: [
          { x: 110, y: 100 },
          { x: 560, y: 100 },
          { x: 560, y: 460 },
          { x: 110, y: 460 },
        ],
      },
      {
        id: "t-eu-bath",
        label: "Bathroom Ceramic Tile",
        room: "Bad",
        kind: "area",
        trade: "tile",
        wastePercent: 12,
        points: [
          { x: 560, y: 100 },
          { x: 830, y: 100 },
          { x: 830, y: 340 },
          { x: 560, y: 340 },
        ],
      },
      {
        id: "t-eu-paint",
        label: "Interior Wall Paint",
        room: "Wohnzimmer",
        kind: "length",
        trade: "wall_paint",
        closed: true,
        wastePercent: 8,
        points: [
          { x: 110, y: 100 },
          { x: 560, y: 100 },
          { x: 560, y: 460 },
          { x: 110, y: 460 },
        ],
      },
      {
        id: "t-eu-outlets",
        label: "230V Sockets",
        room: "Wohnzimmer",
        kind: "count",
        trade: "outlet",
        points: [
          { x: 120, y: 180 },
          { x: 120, y: 360 },
          { x: 350, y: 450 },
          { x: 550, y: 180 },
        ],
      },
    ],
  },
};
