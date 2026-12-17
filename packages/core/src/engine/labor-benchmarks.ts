import type { MarketStandard } from "../types/region";

export interface LaborBenchmarkItemInput {
  sourceTool: string;
  name: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
}

export interface LaborTradeEstimate {
  trade: string;
  hours: number;
  note: string;
}

export interface LaborBenchmarkResult {
  recommendedHours: number;
  crewDays: number;
  breakdown: LaborTradeEstimate[];
}

const TOOL_HOURS_PER_PRIMARY_UNIT: Record<
  string,
  { trade: string; matchWords: string[]; hoursPerUnit: number; baseSetupHours: number; note: string }
> = {
  drywall: { trade: "Drywall Hang & Tape", matchWords: ["board", "drywall", "gypsum", "plasterboard", "sheet"], hoursPerUnit: 0.65, baseSetupHours: 1.5, note: "~0.65 hr/sheet incl. tape & 3-coat mud" },
  paint: { trade: "Prep & Painting", matchWords: ["paint", "emulsion", "primer", "gallon", "tin", "litre"], hoursPerUnit: 1.4, baseSetupHours: 1.0, note: "~1.4 hr/gal or tin incl. masking & cut-in" },
  tile: { trade: "Tile Setting & Grouting", matchWords: ["tile", "porcelain", "ceramic", "box"], hoursPerUnit: 1.5, baseSetupHours: 2.0, note: "~1.5 hr/box incl. thinset, leveling & grout" },
  flooring: { trade: "Flooring Install", matchWords: ["plank", "lvp", "laminate", "hardwood", "floor", "pack", "box"], hoursPerUnit: 1.1, baseSetupHours: 1.5, note: "~1.1 hr/box incl. underlay & transitions" },
  framing: { trade: "Stud Framing", matchWords: ["stud", "plate", "lumber", "timber"], hoursPerUnit: 0.35, baseSetupHours: 1.5, note: "~0.35 hr/member layout & fastening" },
  "baseboard-trim": { trade: "Trim & Miter Carpentry", matchWords: ["baseboard", "skirting", "crown", "casing", "trim", "stick", "length"], hoursPerUnit: 0.45, baseSetupHours: 1.0, note: "~0.45 hr/length coping, mitering & caulking" },
  insulation: { trade: "Insulation & Vapor Seal", matchWords: ["batt", "roll", "foam", "mineral", "pack", "bag"], hoursPerUnit: 0.45, baseSetupHours: 0.75, note: "~0.45 hr/pack fit & air sealing" },
  lighting: { trade: "Recessed Light Rough-In & Trim", matchWords: ["light", "downlight", "fixture", "recessed"], hoursPerUnit: 0.85, baseSetupHours: 1.0, note: "~0.85 hr/fixture layout, cut & terminate" },
  concrete: { trade: "Formwork & Pour / Mix", matchWords: ["concrete", "bag", "ready-mix", "m3", "yd"], hoursPerUnit: 0.35, baseSetupHours: 2.5, note: "~2.5 hr form setup + mix/screed" },
  deck: { trade: "Deck Framing & Decking", matchWords: ["deck", "board", "joist", "post"], hoursPerUnit: 0.4, baseSetupHours: 4.0, note: "Footings, ledger & board fastening" },
  fence: { trade: "Fence Post Setting & Rails", matchWords: ["post", "panel", "picket"], hoursPerUnit: 0.55, baseSetupHours: 2.0, note: "Digging, concrete setting & rails" },
  masonry: { trade: "Brick / Block Masonry", matchWords: ["brick", "block", "cmu"], hoursPerUnit: 0.035, baseSetupHours: 2.5, note: "Layout, mortar mixing & course laying" },
  roofing: { trade: "Roof Tear-Off & Shingling", matchWords: ["bundle", "sheet", "panel", "tile", "square"], hoursPerUnit: 0.9, baseSetupHours: 3.0, note: "Underlayment, flashing & courses" },
  siding: { trade: "Cladding & Flashing Install", matchWords: ["siding", "plank", "panel", "cladding", "square"], hoursPerUnit: 0.95, baseSetupHours: 2.5, note: "Wrap, starter trim & nailing" },
  gutter: { trade: "Gutter & Downspout Hang", matchWords: ["gutter", "downspout", "length", "pipe"], hoursPerUnit: 0.65, baseSetupHours: 1.0, note: "Pitch string line, hangers & outlets" },
  "paver-patio": { trade: "Hardscape Base & Paving", matchWords: ["paver", "cobble", "pack", "ton", "bag"], hoursPerUnit: 1.1, baseSetupHours: 4.0, note: "Excavation, plate compaction & bedding" },
  asphalt: { trade: "Grading, Sub-Base & Paving", matchWords: ["asphalt", "bituminous", "ton"], hoursPerUnit: 0.75, baseSetupHours: 4.0, note: "Base prep, tack & roller compaction" },
};

export function estimateLaborFromBom(
  items: LaborBenchmarkItemInput[],
  marketStandard: MarketStandard,
): LaborBenchmarkResult {
  if (items.length === 0) {
    return { recommendedHours: 0, crewDays: 0, breakdown: [] };
  }

  const perTool = new Map<string, LaborTradeEstimate>();
  let fallbackCount = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.purchaseCount) || 0);
    if (qty <= 0) continue;

    let key = item.sourceTool;
    if (key === "room-takeoff" || key === "custom" || key === "room-3d" || key === "ai-takeoff" || key === "plan-takeoff") {
      const lower = `${item.name} ${item.purchaseUnitLabel}`.toLowerCase();
      if (lower.includes("sheet") && (lower.includes("drywall") || lower.includes("gypsum") || lower.includes("plasterboard"))) key = "drywall";
      else if (lower.includes("paint") || lower.includes("primer") || lower.includes("emulsion")) key = "paint";
      else if (lower.includes("tile") && !lower.includes("spacers")) key = "tile";
      else if (lower.includes("lvp") || lower.includes("laminate") || lower.includes("oak") || lower.includes("floor")) key = "flooring";
      else if (lower.includes("skirting") || lower.includes("baseboard") || lower.includes("casing") || lower.includes("architrave")) key = "baseboard-trim";
      else if (lower.includes("stud") || lower.includes("sheathing")) key = "framing";
      else if (lower.includes("insulation") || lower.includes("wool") || lower.includes("batt")) key = "insulation";
      else if (lower.includes("downlight") || lower.includes("recessed") || lower.includes("dimmer")) key = "lighting";
    }

    const rule = TOOL_HOURS_PER_PRIMARY_UNIT[key];
    if (!rule) {
      fallbackCount += 1;
      continue;
    }

    const lowerName = item.name.toLowerCase();
    const isPrimary = rule.matchWords.some((w) => lowerName.includes(w) || item.purchaseUnitLabel.toLowerCase().includes(w));
    const hrs = isPrimary ? qty * rule.hoursPerUnit : Math.min(2, qty * 0.12);

    const existing = perTool.get(rule.trade);
    if (existing) {
      existing.hours += hrs;
    } else {
      perTool.set(rule.trade, {
        trade: rule.trade,
        hours: rule.baseSetupHours + hrs,
        note: rule.note,
      });
    }
  }

  if (fallbackCount > 0 && perTool.size === 0) {
    perTool.set("General Site Installation", {
      trade: "General Site Installation",
      hours: Math.max(2, fallbackCount * 1.25),
      note: marketStandard === "us" ? "General US crew allowance (~1.25 hr/line)" : "General crew allowance (~1.25 hr/line)",
    });
  }

  const breakdown = Array.from(perTool.values()).map((b) => ({
    ...b,
    hours: Math.round(b.hours * 2) / 2,
  }));
  const total = Math.round(breakdown.reduce((s, b) => s + b.hours, 0) * 2) / 2;
  const crewDays = total > 0 ? Number((total / 8).toFixed(1)) : 0;

  return {
    recommendedHours: total,
    crewDays,
    breakdown,
  };
}
