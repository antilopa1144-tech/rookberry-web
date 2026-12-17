import { DEFAULT_QUOTE_TAX, computeProjectQuote, type QuoteResult } from "../engine/quote";
import { estimateLaborFromBom } from "../engine/labor-benchmarks";
import { encodeShareState } from "../share/codec";
import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { formatArea, formatLinear, formatVolume } from "../units/dimension";
import { computeConcrete, createDefaultConcreteInput } from "./concrete";
import { computeDrywall, createDefaultDrywallInput, type MaterialLineItem } from "./drywall";
import { computePaint, createDefaultPaintInput } from "./paint";
import { calculateLinearCutLayout } from "../layouts/linear-cut";
import { computeTile, TILE_STANDARDS, createDefaultTileInput } from "../layouts/tile";
import { computeDeck, createDefaultDeckInput } from "../layouts/deck";
import { computeFlooring, createDefaultFlooringInput } from "./flooring";
import { computeFraming, createDefaultFramingInput } from "./framing";
import { computeRoofing, createDefaultRoofingInput } from "./roofing";
import { computeFence, createDefaultFenceInput } from "./fence";
import { computePaverPatio, createDefaultPaverPatioInput } from "./paver-patio";
import { computeInsulation, createDefaultInsulationInput } from "./insulation";
import { computeRoomProject, createDefaultRoomProjectInput, type RoomTradeId } from "./room-project";

export type AgentCalcTask =
  | {
      tool: "linear_cut";
      room: string;
      stockLengthMm: number;
      sawKerfMm: number;
      parts: Array<{ label: string; lengthMm: number; quantity: number }>;
    }
  | {
      tool: "concrete";
      room: string;
      lengthMm: number;
      widthMm: number;
      thicknessMm?: number;
      includeRebar?: boolean;
      includeSubBase?: boolean;
      includeFormwork?: boolean;
      supplyMode?: "ready-mix" | "bags";
    }
  | {
      tool: "drywall";
      includeFinishing?: boolean;
      boardType?: "standard" | "moisture" | "fire_x";
      room: string;
      wallLengthMm: number;
      roomWidthMm: number;
      wallHeightMm?: number;
      doorCount?: number;
      windowCount?: number;
      includeCeiling?: boolean;
    }
  | {
      tool: "paint";
      ceilingOnly?: boolean;
      room: string;
      roomLengthMm: number;
      roomWidthMm: number;
      wallHeightMm?: number;
      coats?: 1 | 2 | 3;
      doorCount?: number;
      windowCount?: number;
      includeCeiling?: boolean;
      includePrimer?: boolean;
    }
  | {
      tool: "tile";
      room: string;
      roomLengthMm: number;
      roomWidthMm: number;
      tileLengthMm?: number;
      tileWidthMm?: number;
      boxCoverageM2?: number;
      pattern?: "straight" | "offset-half" | "offset-third" | "diagonal";
    }
  | {
      tool: "deck";
      room: string;
      deckLengthMm: number;
      deckWidthMm: number;
    }
  | {
      tool: "flooring";
      room: string;
      roomLengthMm: number;
      roomWidthMm: number;
    }
  | {
      tool: "framing";
      room: string;
      wallLengthMm: number;
      wallHeightMm?: number;
    }
  | {
      tool: "roofing";
      room: string;
      buildingLengthMm: number;
      buildingWidthMm: number;
      pitchRisePer12?: number;
    }
  | {
      tool: "fence";
      room: string;
      totalLengthMm: number;
      fenceHeightMm?: number;
      gateCount?: number;
    }
  | {
      tool: "paver";
      room: string;
      patioLengthMm: number;
      patioWidthMm: number;
    }
  | {
      tool: "insulation";
      room: string;
      areaLengthMm: number;
      areaWidthMm: number;
      application?: "attic" | "wall" | "floor";
    }
  | {
      tool: "room_bundle";
      room: string;
      roomLengthMm: number;
      roomWidthMm: number;
      ceilingHeightMm?: number;
      doorCount?: number;
      windowCount?: number;
      trades?: RoomTradeId[];
    };

export interface AgentQuoteTerms {
  markupPercent?: number;
  laborHours?: number;
  laborRate?: number;
  laborFlatFee?: number;
  taxPercent?: number;
  notes?: string;
}

export interface AgentEstimatePlan {
  projectName: string;
  clientName?: string;
  summary: string;
  clarifyingQuestions: string[];
  tasks: AgentCalcTask[];
  quoteTerms?: AgentQuoteTerms;
}

export interface AgentBomItem {
  priceEntered?: boolean;
  id: string;
  sourceTool: string;
  room: string;
  name: string;
  category: string;
  purchaseCount: number;
  purchaseUnitLabel: string;
  packSizeLabel: string;
  exactLabel: string;
  unitPrice: number;
}

export interface AgentTaskBreakdown {
  tool: AgentCalcTask["tool"];
  room: string;
  title: string;
  headline: string;
  subMetric: string;
  toolHref: string;
  prefillHref: string;
  items: AgentBomItem[];
}

export interface AgentExecutionResult {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  currencySymbol: string;
  taxLabel: string;
  tasks: AgentTaskBreakdown[];
  combinedItems: AgentBomItem[];
  recommendedLaborHours: number;
  quote: QuoteResult;
}

/** The model proposes a plan. Only validated fields may reach the calculators. */
type Bounds = readonly [number, number];
const roomBounds = { roomLengthMm: [1200, 30000], roomWidthMm: [1200, 30000] } as const;
const taskDimensions: Record<AgentCalcTask["tool"], Record<string, Bounds>> = {
  concrete: { lengthMm: [200, 50000], widthMm: [200, 50000], thicknessMm: [40, 2000] },
  drywall: { wallLengthMm: [500, 30000], roomWidthMm: [500, 30000], wallHeightMm: [1000, 6000] },
  paint: { roomLengthMm: [800, 30000], roomWidthMm: [800, 30000], wallHeightMm: [1500, 6000] },
  tile: { roomLengthMm: [300, 30000], roomWidthMm: [300, 30000] },
  deck: { deckLengthMm: [500, 30000], deckWidthMm: [500, 30000] },
  flooring: { roomLengthMm: [900, 30000], roomWidthMm: [900, 30000] },
  framing: { wallLengthMm: [600, 30000], wallHeightMm: [1200, 5000] },
  roofing: { buildingLengthMm: [1000, 60000], buildingWidthMm: [1000, 40000], pitchRisePer12: [1, 18] },
  fence: { totalLengthMm: [1000, 200000], fenceHeightMm: [600, 3000] },
  paver: { patioLengthMm: [800, 50000], patioWidthMm: [800, 50000] },
  insulation: { areaLengthMm: [600, 60000], areaWidthMm: [600, 60000] },
  room_bundle: { ...roomBounds, ceilingHeightMm: [1800, 6000] },
  linear_cut: { stockLengthMm: [100, 20000], sawKerfMm: [0, 35] },
};
const extras: Partial<Record<AgentCalcTask["tool"], string[]>> = {
  concrete: ["supplyMode", "includeRebar", "includeSubBase", "includeFormwork"],
  drywall: ["includeCeiling", "includeFinishing", "boardType", "doorCount", "windowCount"],
  paint: ["coats", "includeCeiling", "includePrimer", "ceilingOnly", "doorCount", "windowCount"],
  tile: ["pattern", "tileLengthMm", "tileWidthMm", "boxCoverageM2"],
  fence: ["gateCount"], insulation: ["application"],
  room_bundle: ["trades", "doorCount", "windowCount"], linear_cut: ["parts"],
};
const ranges = { markupPercent: 200, laborHours: 5000, laborRate: 1000, laborFlatFee: 1000000, taxPercent: 50 };
function within(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function checkTask(value: unknown): AgentCalcTask {
  // The LLM sees the same room axes for paint and drywall. Keep existing saved plans compatible.
  let raw = value;
  if (record(value) && value.tool === "drywall" && "roomLengthMm" in value) {
    if ("wallLengthMm" in value) throw new Error("Confirm the two sides of the drywall room.");
    const { roomLengthMm, ...rest } = value;
    raw = { ...rest, wallLengthMm: roomLengthMm };
  }
  if (!record(raw) || typeof raw.tool !== "string" || !Object.hasOwn(taskDimensions, raw.tool)) {
    throw new Error("Choose a supported trade and provide its dimensions.");
  }
  const tool = raw.tool as AgentCalcTask["tool"];
  const dims = taskDimensions[tool];
  const allowed = new Set(["tool", "room", ...Object.keys(dims), ...(extras[tool] ?? [])]);
  if (Object.keys(raw).some(key => !allowed.has(key))) throw new Error("Unsupported fields in the " + tool + " task.");
  for (const [key, [min, max]] of Object.entries(dims)) {
    if (key === "wallHeightMm" && raw.ceilingOnly === true && raw[key] == null) continue;
    if (!within(raw[key], min, max)) {
      const label = key.replace(/Mm$/, "").replace(/[A-Z]/g, c => " " + c.toLowerCase());
      throw new Error("Please specify the " + tool.replace("_", " ") + " " + label + " (" + min + "–" + max + (key.endsWith("Mm") ? " mm)." : ")."));
    }
  }
  for (const key of ["includeCeiling","includeFinishing","includePrimer","ceilingOnly","includeRebar","includeSubBase","includeFormwork"]) {
    if (key in raw && typeof raw[key] !== "boolean") throw new Error("Confirm the options for " + tool + ".");
  }
  for (const [key, values] of Object.entries({
    supplyMode: ["ready-mix","bags"], pattern: ["straight","offset-half","offset-third","diagonal"],
    application: ["attic","wall","floor"], boardType: ["standard","moisture","fire_x"],
  })) {
    if (key in raw && (typeof raw[key] !== "string" || !values.includes(raw[key]))) throw new Error("Confirm the " + tool + " material or layout.");
  }
  for (const [key, max] of Object.entries({ doorCount: 10, windowCount: 15, gateCount: 6, coats: 3 })) {
    if (key in raw && (!Number.isInteger(raw[key]) || !within(raw[key], key === "coats" ? 1 : 0, max))) throw new Error("Check the " + tool + " counts.");
  }
  if (tool === "room_bundle") {
    const trades = createDefaultRoomProjectInput("us").trades;
    if (!Array.isArray(raw.trades) || !raw.trades.length || raw.trades.some(k => typeof k !== "string" || !Object.hasOwn(trades,k))) {
      throw new Error("Which supported trades should be included in this room?");
    }
  }
  const needsOpenings = tool === "drywall" || (tool === "paint" && !raw.ceilingOnly)
    || (tool === "room_bundle" && Array.isArray(raw.trades)
      && raw.trades.some(trade => ["drywall", "paint", "framing", "insulation", "baseboard"].includes(trade)));
  if (needsOpenings && (raw.doorCount == null || raw.windowCount == null)) {
    throw new Error("How many doors and windows are there in " + (text(raw.room, 48) || "this room") + "? Include zero counts.");
  }
  if (tool === "tile") {
    if (("tileLengthMm" in raw || "tileWidthMm" in raw) &&
      (!within(raw.tileLengthMm,50,2400) || !within(raw.tileWidthMm,50,2400))) throw new Error("Specify both tile dimensions in mm.");
    if ("boxCoverageM2" in raw && !within(raw.boxCoverageM2,0.1,20)) throw new Error("Check the tile box coverage.");
  }
  if (tool === "paint" && raw.ceilingOnly && (raw.includePrimer || raw.includeCeiling === false || (raw.coats && raw.coats !== 2))) {
    throw new Error("Ceiling-only estimates support two coats without primer. Confirm this scope.");
  }
  if (tool === "linear_cut") {
    if (!Array.isArray(raw.parts) || !raw.parts.length || raw.parts.length > 60) throw new Error("Provide 1–60 cut sizes.");
    let count = 0;
    for (const part of raw.parts) {
      if (!record(part) || !within(part.lengthMm,1,Number(raw.stockLengthMm)) || !within(part.quantity,1,500) ||
          !Number.isInteger(part.quantity) || typeof part.label !== "string" || part.label.length > 48) throw new Error("Check each cut length, label and quantity against the stock length.");
      count += part.quantity;
    }
    if (count > 500) throw new Error("Split the list into groups of up to 500 cuts.");
  }
  return { ...raw, room: text(raw.room,48) || "Main Space" } as AgentCalcTask;
}

function validateRoomSides(tasks: AgentCalcTask[], brief: string) {
  const rectangles: Array<[number, number]> = [];
  for (const task of tasks) {
    if ("roomLengthMm" in task) rectangles.push([task.roomLengthMm, task.roomWidthMm]);
  }
  // Check explicit side pairs even for a drywall-only brief. Never guess a correction.
  const pairs = /(\d+(?:[.,]\d+)?)\s*(mm|мм|cm|см|m|м|ft|['′])?\s*(?:x|×|х|by)\s*(\d+(?:[.,]\d+)?)\s*(mm|мм|cm|см|m|м|ft|['′])(?![\p{L}\d²])/giu;
  const mm = (n: string, unit: string) => Number(n.replace(",", ".")) *
    (/^(mm|мм)$/i.test(unit) ? 1 : /^(cm|см)$/i.test(unit) ? 10 : /^[mм]$/i.test(unit) ? 1000 : 304.8);
  for (const m of brief.matchAll(pairs)) rectangles.push([mm(m[1]!, m[2] ?? m[4]!), mm(m[3]!, m[4]!)]);
  const near = (a: number, b: number) => Math.abs(a - b) <= 2;
  for (const task of tasks) {
    if (task.tool !== "drywall") continue;
    const sides = [task.wallLengthMm, task.roomWidthMm];
    for (const [x,y] of rectangles) {
      if (sides.some((s,i) => near(s, 2 * (x + y)) &&
          (near(sides[1-i]!, x) || near(sides[1-i]!, y)))) {
        throw new Error(/[а-яё]/i.test(brief)
          ? "Похоже, в расчёт попал периметр. Уточните длину и ширину комнаты для гипсокартона."
          : "A drywall side looks like a perimeter. Confirm the room length and width for drywall.");
      }
    }
  }
}

export function parseAgentPlan(raw: unknown, brief = ""): AgentEstimatePlan {
  if (!record(raw)) throw new Error("Expected a project plan.");
  const questions = Array.isArray(raw.clarifyingQuestions)
    ? [...new Set(raw.clarifyingQuestions.map(q => text(q,240)).filter(Boolean))].slice(0,4) : [];
  const terms: AgentQuoteTerms = {};
  if (raw.quoteTerms != null) {
    if (!record(raw.quoteTerms)) throw new Error("Check the quote terms.");
    if (Object.keys(raw.quoteTerms).some(k => k !== "notes" && !Object.hasOwn(ranges, k))) {
      throw new Error("Confirm labor, material markup and tax. Other quote adjustments are not supported.");
    }
    for (const key of Object.keys(ranges) as Array<keyof typeof ranges>) {
      const val = raw.quoteTerms[key];
      if (val == null) continue;
      if (!within(val,0,ranges[key])) throw new Error("Please check " + key + " in the quote terms.");
      terms[key] = val;
    }
    terms.notes = text(raw.quoteTerms.notes,500) || undefined;
  }
  const tasks = raw.tasks ?? [];
  if (!Array.isArray(tasks) || tasks.length > 8) throw new Error("Split this estimate into at most eight tasks per request.");
  if (!tasks.length && !questions.length) throw new Error("Specify the trade and dimensions to estimate.");
  const checked = questions.length ? [] : tasks.map(checkTask);
  validateRoomSides(checked, brief);
  return {
    projectName: text(raw.projectName,80) || "Project estimate",
    clientName: text(raw.clientName,80) || undefined,
    summary: text(raw.summary,320),
    clarifyingQuestions: questions,
    tasks: checked,
    quoteTerms: terms,
  };
}


function shareLink(href: string, input: unknown): string {
  return `${href}?s=${encodeURIComponent(encodeShareState({ v: 1, input }))}`;
}

function mapItems(
  room: string,
  tool: string,
  list: MaterialLineItem[],
  prefix: string,
): AgentBomItem[] {
  return list.map((m, idx) => ({
    id: `${prefix}-${idx}-${m.id}`,
    sourceTool: tool,
    room,
    name: m.name,
    category: m.category,
    purchaseCount: m.purchaseCount,
    purchaseUnitLabel: m.purchaseUnitLabel,
    packSizeLabel: m.packSizeLabel,
    exactLabel: m.exactQtyLabel,
    unitPrice: m.defaultUnitPrice,
  }));
}

export function executeAgentEstimatePlan(
  plan: AgentEstimatePlan,
  market: MarketStandard,
  unitSystem: UnitSystem,
): AgentExecutionResult {
  const region = REGION_PRESETS[market];
  const taxMeta = DEFAULT_QUOTE_TAX[market];
  const tasks: AgentTaskBreakdown[] = [];
  const combinedItems: AgentBomItem[] = [];

  plan = parseAgentPlan(plan);
  if (!plan.tasks.length) throw new Error("Resolve the scope questions before pricing.");
  plan.tasks.forEach((task, taskIdx) => {
    const room = (task.room || "Main Space").trim().slice(0, 48) || "Main Space";
    const prefix = `ag-${taskIdx}`;

    if (task.tool === "linear_cut") {
      const input = {
        stockLengthMm: task.stockLengthMm,
        sawKerfMm: task.sawKerfMm,
        reusableOffcutMm: Math.min(300,task.stockLengthMm),
        parts: task.parts.map((part,i) => ({ id: `part-${i}`, label: part.label, lengthMm: part.lengthMm, quantity: part.quantity })),
      };
      const res = calculateLinearCutLayout(input);
      if (res.errors.length) throw new Error("Check the dimensions and available stock.");
      const href = "/tools/cut-list-optimizer";
      const stock = formatLinear(task.stockLengthMm / 1000, unitSystem);
      const items = [{
        id: prefix + "-stock", sourceTool: "linear-cut", room, name: `Linear stock (${task.stockLengthMm} mm)`,
        category: "Lumber & Linear Stock", purchaseCount: res.stockCount,
        purchaseUnitLabel: res.stockCount === 1 ? "board" : "boards",
        packSizeLabel: stock, exactLabel: formatLinear(res.exactLengthM, unitSystem),
        unitPrice: 0,
      }];
      const token = encodeShareState({ v: 1, market, stockPresetId: "custom", ...input });
      tasks.push({ tool: task.tool, room, title: "Linear cut list", headline: `${res.stockCount} × ${stock}`,
        subMetric: `${res.partCount} cuts · ${res.wastePercent}% offcut`, toolHref: href,
        prefillHref: `${href}?s=${encodeURIComponent(token)}`, items });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "concrete") {
      const def = createDefaultConcreteInput(market, unitSystem);
      const input = {
        ...def,
        shape: "slab" as const,
        includeRebar: task.includeRebar ?? false,
        includeFormwork: task.includeFormwork ?? false,
        includeSubBase: task.includeSubBase ?? false,
        supplyMode: task.supplyMode ?? def.supplyMode,
        lengthMm: task.lengthMm!,
        widthMm: task.widthMm!,
        thicknessMm: task.thicknessMm!,
      };
      const res = computeConcrete(input);
      const items = mapItems(room, "concrete", res.materials, prefix);
      tasks.push({
        tool: "concrete",
        room,
        title: input.includeRebar ? "Concrete Slab & Rebar" : "Concrete Slab",
        headline: res.activeScenario.orderDisplay,
        subMetric: `${res.activeScenario.bagsCount} bags alt · ${formatArea(res.footprintAreaM2, unitSystem)}`,
        toolHref: "/calculators/concrete-calculator",
        prefillHref: shareLink("/calculators/concrete-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "drywall") {
      const def = createDefaultDrywallInput(market, unitSystem);
      const includeCeiling = task.includeCeiling ?? false;
      const sizes = createDefaultRoomProjectInput(market, unitSystem);
      const input = {
        ...def,
        includeFraming: false,
        // A rectangular room has inside corners. Do not add paint prep to tile backing.
        outsideCornersCount: 0,
        includeFinishing: task.includeFinishing ?? false,
        boardType: task.boardType ?? "standard",
        openings: [
          { id: "door", label: "Door", widthMm: sizes.doorWidthMm, heightMm: sizes.doorHeightMm, count: task.doorCount ?? 0 },
          { id: "window", label: "Window", widthMm: sizes.windowWidthMm, heightMm: sizes.windowHeightMm, count: task.windowCount ?? 0 },
        ].filter(o => o.count > 0),
        scope: includeCeiling ? ("room-and-ceiling" as const) : ("room-walls" as const),
        wallLengthMm: task.wallLengthMm!,
        roomWidthMm: task.roomWidthMm!,
        wallHeightMm: task.wallHeightMm!,
      };
      const res = computeDrywall(input);
      const items = mapItems(room, "drywall", res.materials, prefix);
      tasks.push({
        tool: "drywall",
        room,
        title: input.includeFinishing ? "Drywall & Paint Prep" : "Drywall Sheets & Screws Only",
        headline: `${res.activeScenario.purchaseSheets} sheets`,
        subMetric: `${formatArea(res.geometry.netAreaM2, unitSystem)} net · ${res.materials[0]!.name}`,
        toolHref: "/calculators/drywall-calculator",
        prefillHref: shareLink("/calculators/drywall-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "paint") {
      const def = createDefaultPaintInput(market, unitSystem);
      const input = {
        ...def,
        roomLengthMm: task.roomLengthMm!,
        roomWidthMm: task.roomWidthMm!,
        wallHeightMm: task.wallHeightMm ?? def.wallHeightMm,
        coats: (task.coats === 1 || task.coats === 3 ? task.coats : 2) as 1 | 2 | 3,
        doorCount: task.doorCount ?? 0,
        windowCount: task.windowCount ?? 0,
        includeCeiling: task.ceilingOnly || (task.includeCeiling ?? false),
        includePrimer: task.includePrimer ?? false,
      };
      const res = computePaint(input);
      const scope = task.ceilingOnly ? res.materials.filter(m => m.id === "paint-ceiling") : res.materials;
      const items = mapItems(room, "paint", scope, prefix);
      const first = scope[0];
      tasks.push({
        tool: "paint",
        room,
        title: task.ceilingOnly ? "Ceiling paint only" : "Interior Paint",
        headline: first ? `${first.purchaseCount} ${first.purchaseUnitLabel}` : "Paint Kit",
        subMetric: task.ceilingOnly ? `${formatArea(res.ceilingAreaM2, unitSystem)} ceiling · 2 coats` : `${formatArea(res.netWallAreaM2, unitSystem)} walls · ${input.coats} coats`,
        toolHref: "/calculators/paint-calculator",
        prefillHref: task.ceilingOnly ? "" : shareLink("/calculators/paint-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "tile") {
      const def = createDefaultTileInput(market, unitSystem);
      const preset = TILE_STANDARDS[market].tiles.find(t => t.tileLengthMm === task.tileLengthMm && t.tileWidthMm === task.tileWidthMm);
      const input = {
        ...def,
        roomLengthMm: task.roomLengthMm!,
        roomWidthMm: task.roomWidthMm!,
        tilePresetId: preset?.id ?? def.tilePresetId,
        tileThicknessMm: preset?.tileThicknessMm ?? def.tileThicknessMm,
        groutWidthMm: preset?.defaultGroutMm ?? def.groutWidthMm,
        includeLevelingClips: Math.max(task.tileLengthMm ?? def.tileLengthMm, task.tileWidthMm ?? def.tileWidthMm) >= 380,
        tileLengthMm: task.tileLengthMm ?? def.tileLengthMm,
        tileWidthMm: task.tileWidthMm ?? def.tileWidthMm,
        boxCoverageM2: task.boxCoverageM2 ?? preset?.boxCoverageM2 ?? def.boxCoverageM2,
        pattern: task.pattern ?? def.pattern,
      };
      const res = computeTile(input);
      const items = mapItems(room, "tile", res.materials, prefix);
      const boxes = items.find(m => m.id.endsWith("-tile-boxes"));
      if (boxes && task.tileLengthMm && !preset) boxes.name = `Tile ${input.tileLengthMm} × ${input.tileWidthMm} mm`;
      tasks.push({
        tool: "tile",
        room,
        title: "Tile, Adhesive & Grout",
        headline: `${res.activeScenario.purchaseBoxes} boxes`,
        subMetric: `${res.activeScenario.purchaseTiles} tiles · ${input.tileLengthMm} × ${input.tileWidthMm} mm · ${formatArea(res.roomAreaM2, unitSystem)}`,
        toolHref: "/calculators/tile-calculator",
        prefillHref: shareLink("/calculators/tile-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "deck") {
      const def = createDefaultDeckInput(market, unitSystem);
      const input = {
        ...def,
        deckLengthMm: task.deckLengthMm!,
        deckWidthMm: task.deckWidthMm!,
      };
      const res = computeDeck(input);
      const items = mapItems(room, "deck", res.materials, prefix);
      tasks.push({
        tool: "deck",
        room,
        title: "Deck Boards & Framing",
        headline: `${res.activeScenario.purchaseBoards} deck boards`,
        subMetric: `${formatArea(res.deckAreaM2, unitSystem)} · ${res.joistCount} joists`,
        toolHref: "/calculators/deck-calculator",
        prefillHref: shareLink("/calculators/deck-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "flooring") {
      const def = createDefaultFlooringInput(market, unitSystem);
      const input = {
        ...def,
        roomLengthMm: task.roomLengthMm!,
        roomWidthMm: task.roomWidthMm!,
      };
      const res = computeFlooring(input);
      const items: AgentBomItem[] = res.materials.map((m, idx) => ({
        id: `${prefix}-${idx}-${m.id}`,
        sourceTool: "flooring",
        room,
        name: m.name,
        category: m.category,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        exactLabel: m.exactQtyLabel,
        unitPrice: m.defaultUnitPrice,
      }));
      tasks.push({
        tool: "flooring",
        room,
        title: "LVP / Hardwood Flooring",
        headline: `${res.boxesToOrder} boxes`,
        subMetric: `${formatArea(res.netAreaM2, unitSystem)} · ${res.underlaymentRolls} underlay rolls`,
        toolHref: "/calculators/flooring-calculator",
        prefillHref: shareLink("/calculators/flooring-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "framing") {
      const def = createDefaultFramingInput(market, unitSystem);
      const input = {
        ...def,
        openings: [],
        wallLengthMm: task.wallLengthMm!,
        wallHeightMm: task.wallHeightMm!,
      };
      const res = computeFraming(input);
      const items = mapItems(room, "framing", res.materials, prefix);
      tasks.push({
        tool: "framing",
        room,
        title: "Wall Stud Framing",
        headline: `${res.totalStudSticks} studs`,
        subMetric: `Length ${formatLinear(input.wallLengthMm / 1000, unitSystem)}`,
        toolHref: "/calculators/wall-framing-calculator",
        prefillHref: shareLink("/calculators/wall-framing-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "roofing") {
      const def = createDefaultRoofingInput(market, unitSystem);
      const input = {
        ...def,
        buildingLengthMm: task.buildingLengthMm!,
        buildingWidthMm: task.buildingWidthMm!,
        pitchRisePer12: task.pitchRisePer12!,
      };
      const res = computeRoofing(input);
      const items = mapItems(room, "roofing", res.materials, prefix);
      tasks.push({
        tool: "roofing",
        room,
        title: "Roofing Shingles / Panels",
        headline: `${res.activeScenario.bundlesOrUnits} bundles / panels`,
        subMetric: `${formatArea(res.roofAreaM2, unitSystem)} sloped roof`,
        toolHref: "/calculators/roofing-calculator",
        prefillHref: shareLink("/calculators/roofing-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "fence") {
      const def = createDefaultFenceInput(market, unitSystem);
      const totalLengthMm = task.totalLengthMm!;
      const input = {
        ...def,
        runs: [{ id: "run-1", label: room, lengthMm: totalLengthMm }],
        fenceHeightMm: task.fenceHeightMm!,
        gateCount: task.gateCount ?? 0,
      };
      const res = computeFence(input);
      const items = mapItems(room, "fence", res.materials, prefix);
      tasks.push({
        tool: "fence",
        room,
        title: "Privacy Fence",
        headline: `${res.postCount} posts`,
        subMetric: `${res.picketCount} pickets · ${formatLinear(totalLengthMm / 1000, unitSystem)}`,
        toolHref: "/calculators/fence-calculator",
        prefillHref: shareLink("/calculators/fence-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "paver") {
      const def = createDefaultPaverPatioInput(market, unitSystem);
      const input = {
        ...def,
        patioLengthMm: task.patioLengthMm!,
        patioWidthMm: task.patioWidthMm!,
      };
      const res = computePaverPatio(input);
      const items = mapItems(room, "paver-patio", res.materials, prefix);
      tasks.push({
        tool: "paver",
        room,
        title: "Paver Patio & Base",
        headline: `${res.activeScenario.purchasePavers} pavers`,
        subMetric: `${formatArea(res.areaM2, unitSystem)} · ${formatVolume(res.gravelBaseVolumeM3, unitSystem)} gravel`,
        toolHref: "/calculators/paver-patio-calculator",
        prefillHref: shareLink("/calculators/paver-patio-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "insulation") {
      const def = createDefaultInsulationInput(market, unitSystem);
      const application = task.application === "attic" ? "attic_floor"
        : task.application === "floor" ? "crawlspace" : task.application ?? def.application;
      const input = {
        ...def,
        application,
        includeVaporBarrier: application === "wall" || application === "cathedral_ceiling",
        includeBaffles: application === "attic_floor" || application === "cathedral_ceiling",
        includeWireSupports: application === "crawlspace",
        openingsAreaM2: 0,
        areaLengthMm: task.areaLengthMm!,
        areaWidthMm: task.areaWidthMm!,
      };
      const res = computeInsulation(input);
      const items = mapItems(room, "insulation", res.materials, prefix);
      tasks.push({
        tool: "insulation",
        room,
        title: "Thermal Insulation",
        headline: `${res.activeScenario.purchasePacks} packs`,
        subMetric: `${formatArea(res.netAreaM2, unitSystem)} net`,
        toolHref: "/calculators/insulation-calculator",
        prefillHref: shareLink("/calculators/insulation-calculator", input),
        items,
      });
      combinedItems.push(...items);
      return;
    }

    if (task.tool === "room_bundle") {
      const def = createDefaultRoomProjectInput(market, unitSystem);
      const trades = { ...def.trades };
      if (Array.isArray(task.trades) && task.trades.length > 0) {
        (Object.keys(trades) as RoomTradeId[]).forEach((k) => {
          trades[k] = task.trades!.includes(k);
        });
      }
      const input = {
        ...def,
        roomName: room,
        roomShape: "rect" as const,
        roomLengthMm: task.roomLengthMm!,
        roomWidthMm: task.roomWidthMm!,
        ceilingHeightMm: task.ceilingHeightMm!,
        doorCount: task.doorCount ?? 0,
        windowCount: task.windowCount ?? 0,
        trades,
      };
      const res = computeRoomProject(input);
      const items: AgentBomItem[] = res.combinedMaterials.map((m, idx) => ({
        id: `${prefix}-${idx}-${m.id}`,
        sourceTool: "room-takeoff",
        room,
        name: m.name,
        category: m.category,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        exactLabel: m.exactQtyLabel,
        unitPrice: m.defaultUnitPrice,
      }));
      const enabledCount = res.trades.filter((t) => t.enabled).length;
      tasks.push({
        tool: "room_bundle",
        room,
        title: `Multi-Trade Room (${enabledCount} trades)`,
        headline: `${items.length} material lines`,
        subMetric: `${formatArea(res.geometry.floorAreaM2, unitSystem)} floor · ${formatArea(res.geometry.netWallAreaM2, unitSystem)} walls`,
        toolHref: "/planners/room-takeoff",
        prefillHref: shareLink("/planners/room-takeoff", input),
        items,
      });
      combinedItems.push(...items);
    }
  });

  if (!combinedItems.length || combinedItems.some(i => !Number.isFinite(i.purchaseCount) || i.purchaseCount < 0 || !Number.isFinite(i.unitPrice))) {
    throw new Error("No valid material quantities. Please review the dimensions.");
  }
  const laborBench = estimateLaborFromBom(
    combinedItems.map((i) => ({
      sourceTool: i.sourceTool,
      name: i.name,
      purchaseCount: i.purchaseCount,
      purchaseUnitLabel: i.purchaseUnitLabel,
    })),
    market,
  );

  const qt = plan.quoteTerms ?? {};
  const recommendedLaborHours = qt.laborHours ?? (qt.laborFlatFee !== undefined ? 0 : laborBench.recommendedHours);

  const quote = computeProjectQuote({
    items: combinedItems.map((i) => ({
      id: i.id,
      name: i.name,
      quantity: i.purchaseCount,
      unitLabel: i.purchaseUnitLabel,
      baseUnitPrice: i.unitPrice,
      room: i.room,
    })),
    markupPercent: qt.markupPercent ?? 0,
    laborHours: qt.laborHours ?? 0,
    laborRate: qt.laborRate ?? 0,
    laborFlatFee: qt.laborFlatFee ?? 0,
    taxPercent: qt.taxPercent ?? 0,
    taxLabor: taxMeta.taxLabor,
  });

  return {
    marketStandard: market,
    unitSystem,
    currencySymbol: region.currencySymbol,
    taxLabel: taxMeta.label,
    tasks,
    combinedItems,
    recommendedLaborHours,
    quote,
  };
}

/** Apply local prices without sending the contractor's price book to the model. */
export function repriceAgentEstimate(result: AgentExecutionResult, resolve: (item: AgentBomItem) => number | undefined): AgentExecutionResult {
  const tasks = result.tasks.map(task => ({
    ...task,
    items: task.items.map(item => {
      const price = resolve(item);
      return price !== undefined && Number.isFinite(price) && price >= 0 ? { ...item, unitPrice: price, priceEntered: true } : item;
    }),
  }));
  const combinedItems = tasks.flatMap(task => task.items);
  const quote = computeProjectQuote({
    ...result.quote.input,
    items: combinedItems.map(i => ({ id: i.id, name: i.name, quantity: i.purchaseCount, unitLabel: i.purchaseUnitLabel, baseUnitPrice: i.unitPrice, room: i.room })),
  });
  return { ...result, tasks, combinedItems, quote };
}
