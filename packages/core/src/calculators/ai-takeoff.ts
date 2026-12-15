import { REGION_PRESETS, type MarketStandard, type UnitSystem } from "../types/region";
import { TOOL_CATALOG } from "../i18n/catalog";
import { encodeShareState } from "../share/codec";
import { formatArea, formatLinear, MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";
import { computeDrywall, createDefaultDrywallInput, type MaterialLineItem } from "./drywall";
import { computePaint, createDefaultPaintInput } from "./paint";
import { computeTile, createDefaultTileInput, TILE_STANDARDS } from "../layouts/tile";
import { computeConcrete, createDefaultConcreteInput } from "./concrete";
import { computeDeck, createDefaultDeckInput } from "../layouts/deck";
import { computeWireGauge, createDefaultWireGaugeInput } from "./wire-gauge";
import { computeInsulation, createDefaultInsulationInput, INSULATION_SPECS } from "./insulation";
import { computePaverPatio, createDefaultPaverPatioInput } from "./paver-patio";
import { computeHvac, createDefaultHvacInput } from "./hvac";

export interface ParsedBriefDimensions {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  runDistanceMm: number;
  thicknessMm: number;
  amps: number | null;
  voltage: number | null;
  doors: number;
  windows: number;
}

export interface AiTakeoffModuleCard {
  toolId: string;
  title: string;
  badge: string;
  headlineMetric: string;
  summary: string;
  deepLinkHref: string;
  materials: MaterialLineItem[];
}

export interface AiTakeoffResult {
  prompt: string;
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  parsed: ParsedBriefDimensions;
  detectedScopes: string[];
  modules: AiTakeoffModuleCard[];
  combinedMaterials: MaterialLineItem[];
  estimatedTotalCost: number;
}

export const AI_TAKEOFF_EXAMPLES: Record<MarketStandard, string[]> = {
  us: [
    "Remodel 12' x 16' basement bedroom with 8ft ceiling: framing, drywall, R-13 insulation, paint, and LVP/tile flooring (2 doors, 1 window)",
    "50A 240V EV charger run 65 ft from main panel + 20' x 20' x 4\" concrete garage slab",
    "14' x 18' backyard cedar deck + 12' x 16' herringbone paver patio + 18k mini-split HVAC",
  ],
  uk: [
    "Refurbish 4.5m x 3.6m bedroom (2.4m ceiling): plasterboard, emulsion paint, 100mm insulation & floor tile",
    "4.0m x 3.0m garden block paving patio + 5.0m x 3.5m timber deck",
    "32A 230V EV circuit 25m run + 5m x 4m living room mini-split AC sizing",
  ],
  eu: [
    "Renovate 5.0m x 4.0m apartment room (2.6m height): gypsum board, mineral wool 100mm, paint, and 600x600 tile",
    "11 kW 400V 3-phase wallbox 35m cable run + 6m x 4m x 120mm concrete slab",
    "5.0m x 3.5m paver terrace + 8.0m x 6.0m loft mini-split sizing",
  ],
};

function toMm(val: number, rawUnit: string | undefined, unitSystem: UnitSystem): number {
  const unit = (rawUnit ?? "").toLowerCase().trim();
  if (unit === "mm") return val;
  if (unit === "cm") return val * 10;
  if (unit === "m" || unit === "meters" || unit === "meter") return val * 1000;
  if (unit === '"' || unit === "in" || unit === "inch" || unit === "inches") return val * MM_PER_INCH;
  if (unit === "'" || unit === "ft" || unit === "foot" || unit === "feet") return val * MM_PER_FOOT;
  return unitSystem === "metric" ? val * 1000 : val * MM_PER_FOOT;
}

export function extractDimensionsFromBrief(
  prompt: string,
  marketStandard: MarketStandard,
  unitSystem: UnitSystem,
): ParsedBriefDimensions {
  const defaults =
    marketStandard === "us"
      ? {
          lengthMm: 14 * MM_PER_FOOT,
          widthMm: 12 * MM_PER_FOOT,
          heightMm: 8 * MM_PER_FOOT,
          runDistanceMm: 50 * MM_PER_FOOT,
          thicknessMm: 4 * MM_PER_INCH,
        }
      : {
          lengthMm: 4500,
          widthMm: 3500,
          heightMm: 2500,
          runDistanceMm: 25_000,
          thicknessMm: 100,
        };

  let lengthMm = defaults.lengthMm;
  let widthMm = defaults.widthMm;
  let heightMm = defaults.heightMm;
  let runDistanceMm = defaults.runDistanceMm;
  let thicknessMm = defaults.thicknessMm;

  // Match two dimensions like 12' x 16', 12 x 16 ft, 5.5m x 4.2m, 14 by 18
  const pairRegex =
    /(\d+(?:\.\d+)?)\s*(mm|cm|m|ft|feet|foot|'|in|inches|")?\s*(?:x|×|by)\s*(\d+(?:\.\d+)?)\s*(mm|cm|m|meters|meter|ft|feet|foot|'|in|inches|")?/i;
  const pairMatch = prompt.match(pairRegex);
  if (pairMatch) {
    const a = Number(pairMatch[1]);
    const unitA = pairMatch[2] || pairMatch[4];
    const b = Number(pairMatch[3]);
    const unitB = pairMatch[4] || pairMatch[2];
    if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0) {
      const mmA = toMm(a, unitA, unitSystem);
      const mmB = toMm(b, unitB, unitSystem);
      lengthMm = Math.max(mmA, mmB);
      widthMm = Math.min(mmA, mmB);
    }
  }

  const heightMatch = prompt.match(
    /(?:ceiling|wall|height|tall|high)\s*(?:of|:|is)?\s*(\d+(?:\.\d+)?)\s*(mm|cm|m|ft|feet|'|in|")?/i,
  ) ?? prompt.match(/(\d+(?:\.\d+)?)\s*(m|ft|feet|')\s*(?:ceiling|high|tall)/i);
  if (heightMatch) {
    const hVal = Number(heightMatch[1]);
    if (Number.isFinite(hVal) && hVal > 0) {
      const candidate = toMm(hVal, heightMatch[2], unitSystem);
      if (candidate >= 1500 && candidate <= 6000) heightMm = candidate;
    }
  }

  const runMatch = prompt.match(
    /(?:run|distance|wire|cable|length)\s*(?:of|:|is)?\s*(\d+(?:\.\d+)?)\s*(mm|cm|m|ft|feet|')/i,
  ) ?? prompt.match(/(\d+(?:\.\d+)?)\s*(m|ft|feet|')\s*(?:run|away|cable|wire)/i);
  if (runMatch) {
    const rVal = Number(runMatch[1]);
    if (Number.isFinite(rVal) && rVal > 0) {
      runDistanceMm = toMm(rVal, runMatch[2], unitSystem);
    }
  }

  const thickMatch = prompt.match(
    /(\d+(?:\.\d+)?)\s*(mm|cm|in|inch|inches|")\s*(?:thick|slab|concrete|base)/i,
  );
  if (thickMatch) {
    const tVal = Number(thickMatch[1]);
    if (Number.isFinite(tVal) && tVal > 0) {
      thicknessMm = toMm(tVal, thickMatch[2], unitSystem);
    }
  }

  const ampsMatch = prompt.match(/(\d+(?:\.\d+)?)\s*(?:a\b|amp|amps)/i);
  const amps = ampsMatch ? Number(ampsMatch[1]) : null;

  const voltMatch = prompt.match(/(\d{2,3})\s*(?:v\b|volt|volts)/i);
  const voltage = voltMatch ? Number(voltMatch[1]) : null;

  const doorMatch = prompt.match(/(\d+)\s*door/i);
  const winMatch = prompt.match(/(\d+)\s*window/i);

  return {
    lengthMm: Math.round(lengthMm),
    widthMm: Math.round(widthMm),
    heightMm: Math.round(heightMm),
    runDistanceMm: Math.round(runDistanceMm),
    thicknessMm: Math.round(thicknessMm),
    amps: amps && Number.isFinite(amps) ? amps : null,
    voltage: voltage && Number.isFinite(voltage) ? voltage : null,
    doors: doorMatch ? Math.min(10, Number(doorMatch[1])) : 1,
    windows: winMatch ? Math.min(15, Number(winMatch[1])) : 2,
  };
}

function catalogMeta(id: string): { title: string; href: string; badge: string } {
  const found = TOOL_CATALOG.find((t) => t.id === id);
  return {
    title: found?.title ?? id,
    href: found?.href ?? "/",
    badge: found?.badge ?? "Tool",
  };
}

export function parseProjectBrief(
  rawPrompt: string,
  marketStandard: MarketStandard,
  unitSystem: UnitSystem = REGION_PRESETS[marketStandard].unitSystem,
): AiTakeoffResult {
  const prompt = rawPrompt.trim() || AI_TAKEOFF_EXAMPLES[marketStandard][0]!;
  const lower = prompt.toLowerCase();
  const parsed = extractDimensionsFromBrief(prompt, marketStandard, unitSystem);

  const scopes: string[] = [];
  if (/\b(drywall|sheetrock|plasterboard|gypsum|basement|bedroom|remodel|walls?)\b/.test(lower)) scopes.push("drywall");
  if (/\b(paint|primer|emulsion|coats?|remodel|bedroom|room)\b/.test(lower)) scopes.push("paint");
  if (/\b(tile|tiles|floor|flooring|lvp|ceramic|porcelain|bathroom|kitchen)\b/.test(lower)) scopes.push("tile");
  if (/(insulat|\br-13\b|\br-19\b|\br-30\b|\br-38\b|\br-49\b|mineral wool|batts?|attic|cellulose)/.test(lower)) scopes.push("insulation");
  if (/\b(concrete|slab|footing|sonotube|cement|foundation|garage)\b/.test(lower)) scopes.push("concrete");
  if (/\b(deck|decking|trex|composite|joists?)\b/.test(lower)) scopes.push("deck");
  if (/\b(paver|pavers|patio|herringbone|flagstone|block paving|terrace)\b/.test(lower)) scopes.push("paver-patio");
  if (/\b(wire|wiring|awg|gauge|breaker|ev|charger|wallbox|amps?|volts?|subpanel|feeder|circuit)\b/.test(lower)) scopes.push("wire-gauge");
  if (/\b(hvac|mini-split|mini split|btu|air condition|ac|heat pump|cooling)\b/.test(lower)) scopes.push("hvac");

  if (scopes.length === 0) {
    scopes.push("drywall", "paint", "tile");
  }

  const uniqueScopes = [...new Set(scopes)];
  const modules: AiTakeoffModuleCard[] = [];

  for (const scope of uniqueScopes) {
    if (scope === "drywall") {
      const dwOpenings = [];
      if (parsed.doors > 0) {
        dwOpenings.push({
          id: "brief-doors",
          label: "Interior Door",
          widthMm: marketStandard === "us" ? 914 : 900,
          heightMm: marketStandard === "us" ? 2032 : 2050,
          count: parsed.doors,
        });
      }
      if (parsed.windows > 0) {
        dwOpenings.push({
          id: "brief-windows",
          label: "Standard Window",
          widthMm: marketStandard === "us" ? 914 : 1200,
          heightMm: marketStandard === "us" ? 1219 : 1200,
          count: parsed.windows,
        });
      }
      const inp = {
        ...createDefaultDrywallInput(marketStandard, unitSystem),
        scope: "room-walls" as const,
        wallLengthMm: parsed.lengthMm,
        roomWidthMm: parsed.widthMm,
        wallHeightMm: parsed.heightMm,
        openings: dwOpenings,
      };
      const res = computeDrywall(inp);
      const meta = catalogMeta("drywall");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "drywall",
        ...meta,
        headlineMetric: `${res.activeScenario.purchaseSheets} sheets`,
        summary: `Net ${formatArea(res.geometry.netAreaM2, unitSystem)} · ${res.sheetPreset.shortLabel}`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-drywall-${m.id}` })),
      });
    } else if (scope === "paint") {
      const inp = {
        ...createDefaultPaintInput(marketStandard, unitSystem),
        roomLengthMm: parsed.lengthMm,
        roomWidthMm: parsed.widthMm,
        wallHeightMm: parsed.heightMm,
        doorCount: parsed.doors,
        windowCount: parsed.windows,
      };
      const res = computePaint(inp);
      const meta = catalogMeta("paint");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "paint",
        ...meta,
        headlineMetric: res.wallPaintPlan.displayName || "1 can",
        summary: `Walls ${formatArea(res.netWallAreaM2, unitSystem)} · ${inp.coats} coats`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-paint-${m.id}` })),
      });
    } else if (scope === "tile") {
      const baseTile = createDefaultTileInput(marketStandard, unitSystem);
      const tileSizeMatch = prompt.match(/(\d{2,4})\s*(?:x|×)\s*(\d{2,4})\s*(?:mm|cm|in|")?\s*tile/i);
      let tilePresetId = baseTile.tilePresetId;
      let tileWidthMm = baseTile.tileWidthMm;
      let tileLengthMm = baseTile.tileLengthMm;
      if (tileSizeMatch) {
        const a = Number(tileSizeMatch[1]);
        const b = Number(tileSizeMatch[2]);
        if (Number.isFinite(a) && Number.isFinite(b) && a >= 50 && b >= 50) {
          const matchedPreset = TILE_STANDARDS[marketStandard].tiles.find(
            (t) =>
              (Math.abs(t.tileWidthMm - a) < 5 && Math.abs(t.tileLengthMm - b) < 5) ||
              (Math.abs(t.tileWidthMm - b) < 5 && Math.abs(t.tileLengthMm - a) < 5),
          );
          if (matchedPreset) {
            tilePresetId = matchedPreset.id;
            tileWidthMm = matchedPreset.tileWidthMm;
            tileLengthMm = matchedPreset.tileLengthMm;
          } else {
            tileWidthMm = a;
            tileLengthMm = b;
          }
        }
      }
      const inp = {
        ...baseTile,
        roomLengthMm: parsed.lengthMm,
        roomWidthMm: parsed.widthMm,
        tilePresetId,
        tileWidthMm,
        tileLengthMm,
      };
      const res = computeTile(inp);
      const meta = catalogMeta("tile");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "tile",
        ...meta,
        headlineMetric: `${res.activeScenario.purchaseBoxes} boxes`,
        summary: `${res.activeScenario.purchaseTiles} tiles · ${formatArea(res.roomAreaM2, unitSystem)}`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-tile-${m.id}` })),
      });
    } else if (scope === "insulation") {
      const baseInsul = createDefaultInsulationInput(marketStandard, unitSystem);
      const insulThickMatch = prompt.match(/(?:mineral wool|insulation|batt|batts|rockwool|wool)\s*(\d{2,3})\s*mm/i)
        ?? prompt.match(/(\d{2,3})\s*mm\s*(?:mineral wool|insulation|batt|batts|rockwool|wool)/i);
      let specId = baseInsul.specId;
      let cavityDepthMm = baseInsul.cavityDepthMm;
      if (insulThickMatch) {
        const targetMm = Number(insulThickMatch[1]);
        const specs = INSULATION_SPECS[marketStandard];
        const closest = [...specs].sort(
          (a, b) => Math.abs(a.thicknessMm - targetMm) - Math.abs(b.thicknessMm - targetMm),
        )[0];
        if (closest) {
          specId = closest.id;
          cavityDepthMm = closest.thicknessMm;
        }
      }
      const inp = {
        ...baseInsul,
        specId,
        cavityDepthMm,
        areaLengthMm: parsed.lengthMm,
        areaWidthMm: parsed.heightMm,
      };
      const res = computeInsulation(inp);
      const meta = catalogMeta("insulation");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "insulation",
        ...meta,
        headlineMetric: `${res.activeScenario.purchasePacks} ${res.spec.packUnitLabel}s`,
        summary: `${res.spec.shortLabel} · R-${res.rValueUs} / U=${res.uValueWm2K}`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-insul-${m.id}` })),
      });
    } else if (scope === "concrete") {
      const inp = {
        ...createDefaultConcreteInput(marketStandard, unitSystem),
        shape: "slab" as const,
        lengthMm: parsed.lengthMm,
        widthMm: parsed.widthMm,
        thicknessMm: parsed.thicknessMm,
      };
      const res = computeConcrete(inp);
      const meta = catalogMeta("concrete");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "concrete",
        ...meta,
        headlineMetric: res.activeScenario.orderDisplay,
        summary: `Slab ${formatArea((parsed.lengthMm * parsed.widthMm) / 1_000_000, unitSystem)}`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-concrete-${m.id}` })),
      });
    } else if (scope === "deck") {
      const inp = {
        ...createDefaultDeckInput(marketStandard, unitSystem),
        deckLengthMm: parsed.lengthMm,
        deckWidthMm: parsed.widthMm,
      };
      const res = computeDeck(inp);
      const meta = catalogMeta("deck");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "deck",
        ...meta,
        headlineMetric: `${res.activeScenario.purchaseBoards} deck boards`,
        summary: `${formatArea(res.deckAreaM2, unitSystem)} · ${res.joistCount} joists`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-deck-${m.id}` })),
      });
    } else if (scope === "paver-patio") {
      const pattern = /herringbone/.test(lower) ? ("herringbone_45" as const) : ("running_bond" as const);
      const inp = {
        ...createDefaultPaverPatioInput(marketStandard, unitSystem),
        patioLengthMm: parsed.lengthMm,
        patioWidthMm: parsed.widthMm,
        pattern,
      };
      const res = computePaverPatio(inp);
      const meta = catalogMeta("paver-patio");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "paver-patio",
        ...meta,
        headlineMetric: `${res.activeScenario.purchasePavers} pavers (${res.activeScenario.purchasePacks} packs)`,
        summary: `${formatArea(res.areaM2, unitSystem)} · ${pattern.replace("_", " ")}`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-paver-${m.id}` })),
      });
    } else if (scope === "wire-gauge") {
      const defaults = createDefaultWireGaugeInput(marketStandard, unitSystem);
      const isThree = /3-phase|three phase|400v|wallbox/.test(lower);
      const inp = {
        ...defaults,
        phase: isThree ? ("three" as const) : defaults.phase,
        voltage: parsed.voltage ?? (isThree ? 400 : /ev|charger/.test(lower) ? (marketStandard === "us" ? 240 : 230) : defaults.voltage),
        loadAmps: parsed.amps ?? (/ev|charger/.test(lower) ? 48 : defaults.loadAmps),
        oneWayLengthMm: parsed.runDistanceMm,
        continuousLoad: /ev|charger|continuous/.test(lower) || defaults.continuousLoad,
      };
      const res = computeWireGauge(inp);
      const meta = catalogMeta("wire-gauge");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "wire-gauge",
        ...meta,
        headlineMetric: `${res.recommendedSize?.shortLabel ?? "Oversized"} · ${res.breakerRatingAmps}A`,
        summary: `${res.input.loadAmps}A @ ${res.input.voltage}V · ${formatLinear(res.input.oneWayLengthMm / 1000, unitSystem)} · ${res.voltageDropPercent}% drop`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-wire-${m.id}` })),
      });
    } else if (scope === "hvac") {
      const inp = {
        ...createDefaultHvacInput(marketStandard, unitSystem),
        roomLengthMm: parsed.lengthMm,
        roomWidthMm: parsed.widthMm,
        ceilingHeightMm: parsed.heightMm,
        windowCount: parsed.windows,
        isKitchen: /kitchen/.test(lower),
      };
      const res = computeHvac(inp);
      const meta = catalogMeta("hvac");
      const token = encodeShareState({ v: 1, input: inp });
      modules.push({
        toolId: "hvac",
        ...meta,
        headlineMetric: res.activeScenario.equipmentLabel,
        summary: `${formatArea(res.areaM2, unitSystem)} · Load ${res.adjustedBtuPerHr} BTU/h (${res.adjustedKw} kW)`,
        deepLinkHref: `${meta.href}?s=${token}`,
        materials: res.materials.map((m) => ({ ...m, id: `ai-hvac-${m.id}` })),
      });
    }
  }

  const combinedMaterials = modules.flatMap((m) => m.materials);
  const estimatedTotalCost = Math.round(
    combinedMaterials.reduce((sum, item) => sum + item.purchaseCount * item.defaultUnitPrice, 0),
  );

  return {
    prompt,
    marketStandard,
    unitSystem,
    parsed,
    detectedScopes: uniqueScopes,
    modules,
    combinedMaterials,
    estimatedTotalCost,
  };
}
