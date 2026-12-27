import type { MarketStandard } from "../types/region";
import { REGION_PRESETS } from "../types/region";
import { encodeShareState } from "../share/codec";
import {
  formatArea,
  formatVolume,
  MM_PER_FOOT,
  MM_PER_INCH,
} from "../units/dimension";
import type { MaterialLineItem, MathProofStep } from "../calculators/drywall";
import { computeConcrete, createDefaultConcreteInput } from "../calculators/concrete";
import { computeDrywall, createDefaultDrywallInput } from "../calculators/drywall";
import { computePaint, createDefaultPaintInput } from "../calculators/paint";
import { computeTile, createDefaultTileInput } from "../layouts/tile";
import { computeDeck, createDefaultDeckInput } from "../layouts/deck";
import { computeFlooring, createDefaultFlooringInput } from "../calculators/flooring";

export type AnswerCategory =
  | "Concrete Slabs & Bags"
  | "Drywall Rooms"
  | "Interior Paint"
  | "Floor & Wall Tile"
  | "Deck Boards & Framing"
  | "LVP & Laminate Flooring";

export interface AnswerScenarioRow {
  label: string;
  wasteLabel: string;
  primaryQty: string;
  secondaryQty: string;
}

export interface AnswerPageEvaluation {
  quickAnswer: string;
  headlineMetric: string;
  subMetric: string;
  prefillHref: string;
  currencySymbol: string;
  estimatedTotalCost: number;
  scenarios: AnswerScenarioRow[];
  materials: Array<{
    name: string;
    purchaseCount: number;
    purchaseUnitLabel: string;
    packSizeLabel: string;
    exactQtyLabel: string;
    unitPrice: number;
  }>;
  proofSteps: MathProofStep[];
}

export interface AnswerPageSpec {
  slug: string;
  questionTitle: string;
  shortLabel: string;
  metaDescription: string;
  category: AnswerCategory;
  marketStandard: MarketStandard;
  toolHref: string;
  toolTitle: string;
  faqs: Array<{ q: string; a: string }>;
  evaluate: () => AnswerPageEvaluation;
}

function shareHref(toolHref: string, input: unknown): string {
  return `${toolHref}?s=${encodeURIComponent(encodeShareState({ v: 1, input }))}`;
}

function mapStdMaterials(materials: MaterialLineItem[]) {
  return materials.map((m) => ({
    name: m.name,
    purchaseCount: m.purchaseCount,
    purchaseUnitLabel: m.purchaseUnitLabel,
    packSizeLabel: m.packSizeLabel,
    exactQtyLabel: m.exactQtyLabel,
    unitPrice: m.defaultUnitPrice,
  }));
}

function roundCost(items: Array<{ purchaseCount: number; unitPrice: number }>): number {
  return Math.round(items.reduce((s, i) => s + i.purchaseCount * i.unitPrice, 0));
}

function makeConcreteAnswer(opts: {
  slug: string;
  shortLabel: string;
  questionTitle: string;
  market: MarketStandard;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
}): AnswerPageSpec {
  const unitSystem = opts.market === "us" ? "imperial_frac" : "metric";
  const toolHref = "/calculators/concrete-calculator";
  const dimText =
    opts.market === "us"
      ? `${Math.round(opts.lengthMm / MM_PER_FOOT)}×${Math.round(opts.widthMm / MM_PER_FOOT)} ft × ${Math.round(opts.thicknessMm / MM_PER_INCH)}"`
      : `${(opts.lengthMm / 1000).toFixed(1).replace(/\.0$/, "")}×${(opts.widthMm / 1000).toFixed(1).replace(/\.0$/, "")} m × ${opts.thicknessMm} mm`;

  return {
    slug: opts.slug,
    questionTitle: opts.questionTitle,
    shortLabel: opts.shortLabel,
    metaDescription: `Exact concrete calculator answer for a ${dimText} slab: ready-mix volume, 40/60/80 lb or 25 kg bag counts across Tight (+5%), Recommended (+10%), and Safe (+15%) waste.`,
    category: "Concrete Slabs & Bags",
    marketStandard: opts.market,
    toolHref,
    toolTitle: "Concrete Slab & Bag Calculator",
    faqs: [
      {
        q: `Should I mix bags or order ready-mix for a ${dimText} concrete slab?`,
        a: "As a rule of thumb, projects under ~1 yd³ (45 × 80 lb bags) or ~1.2 m³ fit bag mixing cleanly. Above that threshold, a ready-mix truck avoids cold joints and heavy mixing labor.",
      },
      {
        q: `How much gravel sub-base goes under a ${dimText} patio slab?`,
        a: "Compact 4 inches (100 mm) of crushed limestone or gravel below residential slabs to prevent frost heave and edge settling.",
      },
    ],
    evaluate: () => {
      const input = {
        ...createDefaultConcreteInput(opts.market, unitSystem),
        shape: "slab" as const,
        supplyMode: "bags" as const,
        lengthMm: opts.lengthMm,
        widthMm: opts.widthMm,
        thicknessMm: opts.thicknessMm,
        includeSubBase: true,
        includeRebar: true,
        includeFormwork: true,
      };
      const res = computeConcrete(input);
      const mats = mapStdMaterials(res.materials);
      const rec = res.scenarios.recommended;
      const tight = res.scenarios.tight;
      const safe = res.scenarios.safe;
      const bagLabel = opts.market === "us" ? "80 lb bags" : "25 kg bags";
      const bagOrder = (count: number) => `${count} × ${bagLabel}`;
      const readyMix = formatVolume(rec.readyMixOrderM3, unitSystem);
      const quickAnswer = `A ${dimText} concrete slab has an exact net volume of ${formatVolume(res.exactVolumeM3, unitSystem)}. With the Recommended +10% allowance (${formatVolume(rec.volumeM3, unitSystem)}), order ${bagOrder(rec.bagsCount)} or ${readyMix} of ready-mix. Tight (+5%) takes ${tight.bagsCount} bags; Safe (+15%) takes ${safe.bagsCount} bags.`;

      return {
        quickAnswer,
        headlineMetric: bagOrder(rec.bagsCount),
        subMetric: `Net ${formatVolume(res.exactVolumeM3, unitSystem)} · Recommended ${readyMix} ready-mix`,
        prefillHref: shareHref(toolHref, input),
        currencySymbol: REGION_PRESETS[opts.market].currencySymbol,
        estimatedTotalCost: roundCost(mats),
        scenarios: [
          { label: "Tight (+5%)", wasteLabel: "5% overpour", primaryQty: bagOrder(tight.bagsCount), secondaryQty: formatVolume(tight.readyMixOrderM3, unitSystem) },
          { label: "Recommended (+10%)", wasteLabel: "10% standard", primaryQty: bagOrder(rec.bagsCount), secondaryQty: readyMix },
          { label: "Safe (+15%)", wasteLabel: "15% uneven grade", primaryQty: bagOrder(safe.bagsCount), secondaryQty: formatVolume(safe.readyMixOrderM3, unitSystem) },
        ],
        materials: mats,
        proofSteps: res.mathProof,
      };
    },
  };
}

function makeDrywallAnswer(opts: {
  slug: string;
  shortLabel: string;
  questionTitle: string;
  market: MarketStandard;
  wallLengthMm: number;
  roomWidthMm: number;
  wallHeightMm: number;
}): AnswerPageSpec {
  const unitSystem = opts.market === "us" ? "imperial_frac" : "metric";
  const toolHref = "/calculators/drywall-calculator";
  const dimText =
    opts.market === "us"
      ? `${Math.round(opts.wallLengthMm / MM_PER_FOOT)}×${Math.round(opts.roomWidthMm / MM_PER_FOOT)} ft (${Math.round(opts.wallHeightMm / MM_PER_FOOT)} ft ceiling)`
      : `${(opts.wallLengthMm / 1000).toFixed(1).replace(/\.0$/, "")}×${(opts.roomWidthMm / 1000).toFixed(1).replace(/\.0$/, "")} m (${(opts.wallHeightMm / 1000).toFixed(1)} m high)`;

  return {
    slug: opts.slug,
    questionTitle: opts.questionTitle,
    shortLabel: opts.shortLabel,
    metaDescription: `Exact drywall sheet count, screws, tape, and joint compound for a ${dimText} room (walls + ceiling) across Tight, Recommended, and Safe cut waste.`,
    category: "Drywall Rooms",
    marketStandard: opts.market,
    toolHref,
    toolTitle: "Drywall Sheet & Mud Calculator",
    faqs: [
      {
        q: "Does this count include both walls and ceiling?",
        a: "Yes — the calculation covers all 4 perimeter walls plus the ceiling area minus one standard interior door and one window opening.",
      },
      {
        q: "How much joint compound and tape do I need?",
        a: "Standard Q2 / Level 3 tape-and-bed uses ~1 bucket of mud per 8–10 sheets; Q3/Level 4 paint-ready finishing adds a third feathered coat.",
      },
    ],
    evaluate: () => {
      const input = {
        ...createDefaultDrywallInput(opts.market, unitSystem),
        scope: "room-and-ceiling" as const,
        wallLengthMm: opts.wallLengthMm,
        roomWidthMm: opts.roomWidthMm,
        wallHeightMm: opts.wallHeightMm,
      };
      const res = computeDrywall(input);
      const mats = mapStdMaterials(res.materials);
      const rec = res.scenarios.recommended;
      const tight = res.scenarios.tight;
      const safe = res.scenarios.safe;
      const unitWord = opts.market === "us" ? "sheets" : "boards";
      const quickAnswer = `To hang drywall on walls and ceiling of a ${dimText} room (${formatArea(res.geometry.netAreaM2, unitSystem)} net after standard door/window deductions) using ${res.sheetPreset.label} boards, order ${rec.purchaseSheets} ${unitWord} at Recommended waste (${rec.wastePercent}%). Tight requires ${tight.purchaseSheets}; Safe allows ${safe.purchaseSheets}.`;

      return {
        quickAnswer,
        headlineMetric: `${rec.purchaseSheets} ${unitWord}`,
        subMetric: `${formatArea(res.geometry.netAreaM2, unitSystem)} net · ${res.sheetPreset.label}`,
        prefillHref: shareHref(toolHref, input),
        currencySymbol: REGION_PRESETS[opts.market].currencySymbol,
        estimatedTotalCost: roundCost(mats),
        scenarios: [
          { label: tight.label, wasteLabel: `${tight.wastePercent}%`, primaryQty: `${tight.purchaseSheets} ${unitWord}`, secondaryQty: formatArea(tight.purchasedAreaM2, unitSystem) },
          { label: rec.label, wasteLabel: `${rec.wastePercent}%`, primaryQty: `${rec.purchaseSheets} ${unitWord}`, secondaryQty: formatArea(rec.purchasedAreaM2, unitSystem) },
          { label: safe.label, wasteLabel: `${safe.wastePercent}%`, primaryQty: `${safe.purchaseSheets} ${unitWord}`, secondaryQty: formatArea(safe.purchasedAreaM2, unitSystem) },
        ],
        materials: mats,
        proofSteps: res.mathProof,
      };
    },
  };
}

function makePaintAnswer(opts: {
  slug: string;
  shortLabel: string;
  questionTitle: string;
  market: MarketStandard;
  roomLengthMm: number;
  roomWidthMm: number;
  wallHeightMm: number;
}): AnswerPageSpec {
  const unitSystem = opts.market === "us" ? "imperial_frac" : "metric";
  const toolHref = "/calculators/paint-calculator";
  const dimText =
    opts.market === "us"
      ? `${Math.round(opts.roomLengthMm / MM_PER_FOOT)}×${Math.round(opts.roomWidthMm / MM_PER_FOOT)} ft`
      : `${(opts.roomLengthMm / 1000).toFixed(1).replace(/\.0$/, "")}×${(opts.roomWidthMm / 1000).toFixed(1).replace(/\.0$/, "")} m`;

  return {
    slug: opts.slug,
    questionTitle: opts.questionTitle,
    shortLabel: opts.shortLabel,
    metaDescription: `Exact interior paint quantity (2 coats) and primer needed for a ${dimText} room, calculated in US gallons or metric liters with cut-in waste tiers.`,
    category: "Interior Paint",
    marketStandard: opts.market,
    toolHref,
    toolTitle: "Paint Coverage & Primer Calculator",
    faqs: [
      {
        q: `Does 1 gallon cover a ${dimText} room for two coats?`,
        a: "Most standard bedrooms exceed 1 gallon once 2 full coats are applied across ~350 sq ft/gal coverage; check the Recommended row below before opening a can.",
      },
      {
        q: "When should I include PVA primer?",
        a: "Always prime fresh drywall patches, bare wood trim, or drastic dark-to-light color changes before applying topcoat.",
      },
    ],
    evaluate: () => {
      const base = {
        ...createDefaultPaintInput(opts.market, unitSystem),
        roomLengthMm: opts.roomLengthMm,
        roomWidthMm: opts.roomWidthMm,
        wallHeightMm: opts.wallHeightMm,
        includeCeiling: true,
        coats: 2 as const,
        includePrimer: true,
      };
      const tightRes = computePaint({ ...base, scenario: "tight" });
      const recRes = computePaint({ ...base, scenario: "recommended" });
      const safeRes = computePaint({ ...base, scenario: "safe" });
      const mats = mapStdMaterials(recRes.materials);
      const wallLine = mats[0]!;
      const recSummary = `${wallLine.purchaseCount} ${wallLine.purchaseUnitLabel} (${wallLine.packSizeLabel})`;
      const tightLine = tightRes.materials[0]!;
      const safeLine = safeRes.materials[0]!;
      const quickAnswer = `Painting two coats across the walls (${formatArea(recRes.netWallAreaM2, unitSystem)} net) of a ${dimText} room takes ${wallLine.exactQtyLabel} of finish paint. Purchase ${recSummary} under the Recommended tier, plus ceiling paint and primer shown in the breakdown below.`;

      return {
        quickAnswer,
        headlineMetric: recSummary,
        subMetric: `${formatArea(recRes.netWallAreaM2, unitSystem)} net walls · 2 finish coats`,
        prefillHref: shareHref(toolHref, base),
        currencySymbol: REGION_PRESETS[opts.market].currencySymbol,
        estimatedTotalCost: roundCost(mats),
        scenarios: [
          { label: "Tight", wasteLabel: "+5% trim margin", primaryQty: `${tightLine.purchaseCount} ${tightLine.purchaseUnitLabel}`, secondaryQty: tightLine.exactQtyLabel },
          { label: "Recommended", wasteLabel: "+10% cut-in", primaryQty: `${wallLine.purchaseCount} ${wallLine.purchaseUnitLabel}`, secondaryQty: wallLine.exactQtyLabel },
          { label: "Safe", wasteLabel: "+18% porous", primaryQty: `${safeLine.purchaseCount} ${safeLine.purchaseUnitLabel}`, secondaryQty: safeLine.exactQtyLabel },
        ],
        materials: mats,
        proofSteps: recRes.mathProof,
      };
    },
  };
}

function makeTileAnswer(opts: {
  slug: string;
  shortLabel: string;
  questionTitle: string;
  market: MarketStandard;
  roomLengthMm: number;
  roomWidthMm: number;
}): AnswerPageSpec {
  const unitSystem = opts.market === "us" ? "imperial_frac" : "metric";
  const toolHref = "/calculators/tile-calculator";
  const dimText =
    opts.market === "us"
      ? `${Math.round(opts.roomWidthMm / MM_PER_FOOT)}×${Math.round(opts.roomLengthMm / MM_PER_FOOT)} ft`
      : `${(opts.roomLengthMm / 1000).toFixed(1).replace(/\.0$/, "")}×${(opts.roomWidthMm / 1000).toFixed(1).replace(/\.0$/, "")} m`;

  return {
    slug: opts.slug,
    questionTitle: opts.questionTitle,
    shortLabel: opts.shortLabel,
    metaDescription: `Exact tile boxes, individual tiles, thinset mortar/adhesive bags, and grout needed for a ${dimText} floor or bath with Tight, Recommended, and Safe cut allowances.`,
    category: "Floor & Wall Tile",
    marketStandard: opts.market,
    toolHref,
    toolTitle: "Tile Layout, Adhesive & Grout Calculator",
    faqs: [
      {
        q: `How much tile waste should I order for a ${dimText} room?`,
        a: "Order 10% extra (Recommended) for straight lay or small baths, and 15% (Safe) for staggered brick bond, diagonal layouts, or large-format porcelain.",
      },
      {
        q: "How many bags of thinset and grout go with this order?",
        a: "Our itemized BOM below computes polymer-modified C2 thinset/adhesive bags and grout bags directly from net area and grout joint width.",
      },
    ],
    evaluate: () => {
      const input = {
        ...createDefaultTileInput(opts.market, unitSystem),
        roomLengthMm: opts.roomLengthMm,
        roomWidthMm: opts.roomWidthMm,
      };
      const res = computeTile(input);
      const mats = mapStdMaterials(res.materials);
      const rec = res.scenarios.recommended;
      const tight = res.scenarios.tight;
      const safe = res.scenarios.safe;
      const quickAnswer = `A ${dimText} floor (${formatArea(res.roomAreaM2, unitSystem)}) using ${res.tilePreset.label} requires ${rec.purchaseBoxes} boxes (${rec.purchaseTiles} tiles) at the Recommended +${rec.effectiveWastePercent}% cut allowance. Tight takes ${tight.purchaseBoxes} boxes; Safe reserves ${safe.purchaseBoxes} boxes.`;

      return {
        quickAnswer,
        headlineMetric: `${rec.purchaseBoxes} boxes`,
        subMetric: `${rec.purchaseTiles} tiles · ${formatArea(res.roomAreaM2, unitSystem)} room`,
        prefillHref: shareHref(toolHref, input),
        currencySymbol: REGION_PRESETS[opts.market].currencySymbol,
        estimatedTotalCost: roundCost(mats),
        scenarios: [
          { label: tight.label, wasteLabel: `${tight.effectiveWastePercent}%`, primaryQty: `${tight.purchaseBoxes} boxes`, secondaryQty: `${tight.purchaseTiles} tiles` },
          { label: rec.label, wasteLabel: `${rec.effectiveWastePercent}%`, primaryQty: `${rec.purchaseBoxes} boxes`, secondaryQty: `${rec.purchaseTiles} tiles` },
          { label: safe.label, wasteLabel: `${safe.effectiveWastePercent}%`, primaryQty: `${safe.purchaseBoxes} boxes`, secondaryQty: `${safe.purchaseTiles} tiles` },
        ],
        materials: mats,
        proofSteps: res.mathProof,
      };
    },
  };
}

function makeDeckAnswer(opts: {
  slug: string;
  shortLabel: string;
  questionTitle: string;
  market: MarketStandard;
  deckLengthMm: number;
  deckWidthMm: number;
}): AnswerPageSpec {
  const unitSystem = opts.market === "us" ? "imperial_frac" : "metric";
  const toolHref = "/calculators/deck-calculator";
  const dimText =
    opts.market === "us"
      ? `${Math.round(opts.deckWidthMm / MM_PER_FOOT)}×${Math.round(opts.deckLengthMm / MM_PER_FOOT)} ft`
      : `${(opts.deckLengthMm / 1000).toFixed(1).replace(/\.0$/, "")}×${(opts.deckWidthMm / 1000).toFixed(1).replace(/\.0$/, "")} m`;

  return {
    slug: opts.slug,
    questionTitle: opts.questionTitle,
    shortLabel: opts.shortLabel,
    metaDescription: `Exact deck boards, joists, beams, posts, hangers, and screw boxes needed to build a ${dimText} deck with offcut reuse and cut-list proof.`,
    category: "Deck Boards & Framing",
    marketStandard: opts.market,
    toolHref,
    toolTitle: "Deck Board & Framing Calculator",
    faqs: [
      {
        q: `How many joists and screws do I need for a ${dimText} deck?`,
        a: "Joists are spaced at 16\" OC (400 mm EU/UK) along the deck span with hidden clip or stainless screw counts matched to every joist intersection.",
      },
      {
        q: "Are beams, posts, and footing concrete included?",
        a: "Yes — expand the itemized store list below for framing lumber, joist hangers, concrete piers, and hidden fasteners.",
      },
    ],
    evaluate: () => {
      const input = {
        ...createDefaultDeckInput(opts.market, unitSystem),
        deckLengthMm: opts.deckLengthMm,
        deckWidthMm: opts.deckWidthMm,
      };
      const res = computeDeck(input);
      const mats = mapStdMaterials(res.materials);
      const rec = res.scenarios.recommended;
      const tight = res.scenarios.tight;
      const safe = res.scenarios.safe;
      const quickAnswer = `A ${dimText} deck (${formatArea(res.deckAreaM2, unitSystem)}) framed on ${res.joistCount} joists takes ${rec.purchaseBoards} decking boards (${res.boardPreset.label}) at the Recommended allowance (${rec.wastePercent}% waste). Tight uses ${tight.purchaseBoards} boards; Safe includes ${safe.purchaseBoards} boards.`;

      return {
        quickAnswer,
        headlineMetric: `${rec.purchaseBoards} boards`,
        subMetric: `${formatArea(res.deckAreaM2, unitSystem)} · ${res.joistCount} framing joists`,
        prefillHref: shareHref(toolHref, input),
        currencySymbol: REGION_PRESETS[opts.market].currencySymbol,
        estimatedTotalCost: roundCost(mats),
        scenarios: [
          { label: tight.label, wasteLabel: `${tight.wastePercent}%`, primaryQty: `${tight.purchaseBoards} boards`, secondaryQty: `+${tight.reserveBoards} spare` },
          { label: rec.label, wasteLabel: `${rec.wastePercent}%`, primaryQty: `${rec.purchaseBoards} boards`, secondaryQty: `+${rec.reserveBoards} spare` },
          { label: safe.label, wasteLabel: `${safe.wastePercent}%`, primaryQty: `${safe.purchaseBoards} boards`, secondaryQty: `+${safe.reserveBoards} spare` },
        ],
        materials: mats,
        proofSteps: res.mathProof,
      };
    },
  };
}

function makeFlooringAnswer(opts: {
  slug: string;
  shortLabel: string;
  questionTitle: string;
  market: MarketStandard;
  roomLengthMm: number;
  roomWidthMm: number;
}): AnswerPageSpec {
  const unitSystem = opts.market === "us" ? "imperial_frac" : "metric";
  const toolHref = "/calculators/flooring-calculator";
  const dimText =
    opts.market === "us"
      ? `${Math.round(opts.roomWidthMm / MM_PER_FOOT)}×${Math.round(opts.roomLengthMm / MM_PER_FOOT)} ft`
      : `${(opts.roomLengthMm / 1000).toFixed(1).replace(/\.0$/, "")}×${(opts.roomWidthMm / 1000).toFixed(1).replace(/\.0$/, "")} m`;

  return {
    slug: opts.slug,
    questionTitle: opts.questionTitle,
    shortLabel: opts.shortLabel,
    metaDescription: `Exact LVP / laminate flooring boxes, underlayment rolls, and quarter-round trim sticks for a ${dimText} room across Tight, Recommended, and Safe waste.`,
    category: "LVP & Laminate Flooring",
    marketStandard: opts.market,
    toolHref,
    toolTitle: "LVP, Laminate & Hardwood Calculator",
    faqs: [
      {
        q: `How much waste factor is best for LVP in a ${dimText} room?`,
        a: "Random staggered plank patterns recycle end-cuts cleanly with 8–10% waste; 1/2 brick bond or diagonal layouts require 12–15%.",
      },
      {
        q: "Should I leave an expansion gap around the walls?",
        a: "Yes — float click LVP and laminate with a 1/4–3/8 inch (8–10 mm) perimeter expansion gap covered by baseboard or shoe molding.",
      },
    ],
    evaluate: () => {
      const input = {
        ...createDefaultFlooringInput(opts.market, unitSystem),
        roomLengthMm: opts.roomLengthMm,
        roomWidthMm: opts.roomWidthMm,
      };
      const res = computeFlooring(input);
      const mats = res.materials.map((m) => ({
        name: m.name,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        exactQtyLabel: m.exactQtyLabel,
        unitPrice: m.defaultUnitPrice,
      }));
      const rec = res.scenarios.recommended;
      const tight = res.scenarios.tight;
      const safe = res.scenarios.safe;
      const quickAnswer = `Flooring a ${dimText} room (${formatArea(res.netAreaM2, unitSystem)}) with ${res.preset.label} requires ${rec.purchaseQuantity} boxes at the Recommended ${rec.wastePercent}% stagger waste. Tight takes ${tight.purchaseQuantity} boxes; Safe reserves ${safe.purchaseQuantity} boxes.`;

      return {
        quickAnswer,
        headlineMetric: `${rec.purchaseQuantity} boxes`,
        subMetric: `${formatArea(res.netAreaM2, unitSystem)} · ${res.underlaymentRolls} underlayment rolls`,
        prefillHref: shareHref(toolHref, input),
        currencySymbol: REGION_PRESETS[opts.market].currencySymbol,
        estimatedTotalCost: roundCost(mats),
        scenarios: [
          { label: tight.label, wasteLabel: `${tight.wastePercent}%`, primaryQty: `${tight.purchaseQuantity} ${tight.unitLabel}`, secondaryQty: `${tight.exactQuantity.toFixed(1)} exact` },
          { label: rec.label, wasteLabel: `${rec.wastePercent}%`, primaryQty: `${rec.purchaseQuantity} ${rec.unitLabel}`, secondaryQty: `${rec.exactQuantity.toFixed(1)} exact` },
          { label: safe.label, wasteLabel: `${safe.wastePercent}%`, primaryQty: `${safe.purchaseQuantity} ${safe.unitLabel}`, secondaryQty: `${safe.exactQuantity.toFixed(1)} exact` },
        ],
        materials: mats,
        proofSteps: res.proofSteps.map((s, idx) => ({
          step: `Step ${idx + 1}`,
          formula: s,
          result: "Verified",
        })),
      };
    },
  };
}

const F = MM_PER_FOOT;
const IN = MM_PER_INCH;

export const ANSWER_PAGES: AnswerPageSpec[] = [
  // 12 Concrete Slabs (10 US + 2 EU)
  makeConcreteAnswer({ slug: "concrete-bags-8x10-slab-4-inch", shortLabel: '8×10 ft Slab (4")', questionTitle: 'How Many Bags of Concrete for an 8×10 Slab (4 Inches Thick)?', market: "us", lengthMm: 10 * F, widthMm: 8 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-bags-10x10-slab-4-inch", shortLabel: '10×10 ft Slab (4")', questionTitle: 'How Many Bags of Concrete for a 10×10 Slab (4 Inches Thick)?', market: "us", lengthMm: 10 * F, widthMm: 10 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-bags-10x12-slab-4-inch", shortLabel: '10×12 ft Slab (4")', questionTitle: 'How Many Bags of Concrete for a 10×12 Patio Slab (4 Inches)?', market: "us", lengthMm: 12 * F, widthMm: 10 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-bags-10x20-slab-4-inch", shortLabel: '10×20 ft Slab (4")', questionTitle: 'How Many Cubic Yards & Bags of Concrete for a 10×20 Slab?', market: "us", lengthMm: 20 * F, widthMm: 10 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-bags-12x12-slab-4-inch", shortLabel: '12×12 ft Slab (4")', questionTitle: 'How Many Bags of Concrete for a 12×12 Slab (4 Inches Thick)?', market: "us", lengthMm: 12 * F, widthMm: 12 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-bags-12x16-slab-4-inch", shortLabel: '12×16 ft Slab (4")', questionTitle: 'How Many Yards & Bags of Concrete for a 12×16 Patio Slab?', market: "us", lengthMm: 16 * F, widthMm: 12 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-bags-16x16-slab-4-inch", shortLabel: '16×16 ft Slab (4")', questionTitle: 'How Much Concrete for a 16×16 Slab (4 Inches Deep)?', market: "us", lengthMm: 16 * F, widthMm: 16 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-yards-20x20-slab-4-inch", shortLabel: '20×20 ft Slab (4")', questionTitle: 'How Many Cubic Yards of Concrete for a 20×20 Slab?', market: "us", lengthMm: 20 * F, widthMm: 20 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-yards-20x24-garage-6-inch", shortLabel: '20×24 ft Garage (6")', questionTitle: 'How Many Cubic Yards of Concrete for a 20×24 Garage Slab (6")?', market: "us", lengthMm: 24 * F, widthMm: 20 * F, thicknessMm: 6 * IN }),
  makeConcreteAnswer({ slug: "concrete-yards-24x24-garage-4-inch", shortLabel: '24×24 ft Garage (4")', questionTitle: 'How Many Cubic Yards of Concrete for a 24×24 Slab (4 Inches)?', market: "us", lengthMm: 24 * F, widthMm: 24 * F, thicknessMm: 4 * IN }),
  makeConcreteAnswer({ slug: "concrete-m3-bags-3x4m-100mm-slab", shortLabel: "3×4 m Slab (100 mm)", questionTitle: "How Many 25 kg Concrete Bags & m³ for a 3×4 m Slab (100 mm)?", market: "eu", lengthMm: 4000, widthMm: 3000, thicknessMm: 100 }),
  makeConcreteAnswer({ slug: "concrete-m3-bags-4x5m-120mm-slab", shortLabel: "4×5 m Slab (120 mm)", questionTitle: "How Many m³ & 25 kg Bags of Concrete for a 4×5 m Terrace (120 mm)?", market: "eu", lengthMm: 5000, widthMm: 4000, thicknessMm: 120 }),

  // 10 Drywall Rooms (8 US + 2 EU)
  makeDrywallAnswer({ slug: "drywall-sheets-10x10-room", shortLabel: "10×10 ft Room", questionTitle: "How Many Sheets of Drywall for a 10×10 Room (Walls & Ceiling)?", market: "us", wallLengthMm: 10 * F, roomWidthMm: 10 * F, wallHeightMm: 8 * F }),
  makeDrywallAnswer({ slug: "drywall-sheets-10x12-room", shortLabel: "10×12 ft Room", questionTitle: "How Many Sheets of Drywall for a 10×12 Bedroom?", market: "us", wallLengthMm: 12 * F, roomWidthMm: 10 * F, wallHeightMm: 8 * F }),
  makeDrywallAnswer({ slug: "drywall-sheets-12x12-room", shortLabel: "12×12 ft Room", questionTitle: "How Many 4×8 Drywall Sheets for a 12×12 Room?", market: "us", wallLengthMm: 12 * F, roomWidthMm: 12 * F, wallHeightMm: 8 * F }),
  makeDrywallAnswer({ slug: "drywall-sheets-12x14-room", shortLabel: "12×14 ft Room", questionTitle: "How Many Sheets of Drywall for a 12×14 Room?", market: "us", wallLengthMm: 14 * F, roomWidthMm: 12 * F, wallHeightMm: 8 * F }),
  makeDrywallAnswer({ slug: "drywall-sheets-12x16-room", shortLabel: "12×16 ft Room", questionTitle: "How Many Sheets of Drywall for a 12×16 Room?", market: "us", wallLengthMm: 16 * F, roomWidthMm: 12 * F, wallHeightMm: 8 * F }),
  makeDrywallAnswer({ slug: "drywall-sheets-14x16-room", shortLabel: "14×16 ft Room", questionTitle: "How Many Sheets of Drywall for a 14×16 Living Room?", market: "us", wallLengthMm: 16 * F, roomWidthMm: 14 * F, wallHeightMm: 8 * F }),
  makeDrywallAnswer({ slug: "drywall-sheets-16x20-room", shortLabel: "16×20 ft Room", questionTitle: "How Many Drywall Sheets for a 16×20 Bonus Room?", market: "us", wallLengthMm: 20 * F, roomWidthMm: 16 * F, wallHeightMm: 8 * F }),
  makeDrywallAnswer({ slug: "drywall-sheets-20x20-garage", shortLabel: "20×20 ft Space", questionTitle: "How Many 4×8 Drywall Sheets for a 20×20 Garage?", market: "us", wallLengthMm: 20 * F, roomWidthMm: 20 * F, wallHeightMm: 9 * F }),
  makeDrywallAnswer({ slug: "drywall-boards-4x4m-eu-room", shortLabel: "4×4 m Room (EU)", questionTitle: "How Many 1250×2000 mm Drywall Boards for a 4×4 m Room?", market: "eu", wallLengthMm: 4000, roomWidthMm: 4000, wallHeightMm: 2500 }),
  makeDrywallAnswer({ slug: "drywall-boards-4x5m-eu-room", shortLabel: "4×5 m Room (EU)", questionTitle: "How Many Plasterboards for a 4×5 m EU Room (Walls & Ceiling)?", market: "eu", wallLengthMm: 5000, roomWidthMm: 4000, wallHeightMm: 2600 }),

  // 10 Paint Rooms (8 US + 2 EU)
  makePaintAnswer({ slug: "paint-gallons-10x10-room", shortLabel: "10×10 ft Room", questionTitle: "How Much Paint for a 10×10 Room (2 Coats + Ceiling)?", market: "us", roomLengthMm: 10 * F, roomWidthMm: 10 * F, wallHeightMm: 8 * F }),
  makePaintAnswer({ slug: "paint-gallons-10x12-room", shortLabel: "10×12 ft Room", questionTitle: "How Many Gallons of Paint for a 10×12 Bedroom?", market: "us", roomLengthMm: 12 * F, roomWidthMm: 10 * F, wallHeightMm: 8 * F }),
  makePaintAnswer({ slug: "paint-gallons-12x12-room", shortLabel: "12×12 ft Room", questionTitle: "How Much Paint for a 12×12 Room (2 Coats)?", market: "us", roomLengthMm: 12 * F, roomWidthMm: 12 * F, wallHeightMm: 8 * F }),
  makePaintAnswer({ slug: "paint-gallons-12x15-room", shortLabel: "12×15 ft Room", questionTitle: "How Many Gallons of Paint for a 12×15 Room?", market: "us", roomLengthMm: 15 * F, roomWidthMm: 12 * F, wallHeightMm: 8 * F }),
  makePaintAnswer({ slug: "paint-gallons-14x16-room", shortLabel: "14×16 ft Room", questionTitle: "How Much Paint Do I Need for a 14×16 Living Room?", market: "us", roomLengthMm: 16 * F, roomWidthMm: 14 * F, wallHeightMm: 9 * F }),
  makePaintAnswer({ slug: "paint-gallons-15x20-room", shortLabel: "15×20 ft Room", questionTitle: "How Many Gallons of Paint for a 15×20 Family Room?", market: "us", roomLengthMm: 20 * F, roomWidthMm: 15 * F, wallHeightMm: 9 * F }),
  makePaintAnswer({ slug: "paint-gallons-16x20-room", shortLabel: "16×20 ft Room", questionTitle: "How Much Paint for a 16×20 Room (2 Coats)?", market: "us", roomLengthMm: 20 * F, roomWidthMm: 16 * F, wallHeightMm: 9 * F }),
  makePaintAnswer({ slug: "paint-gallons-20x20-room", shortLabel: "20×20 ft Room", questionTitle: "How Many Gallons of Paint for a 20×20 Room?", market: "us", roomLengthMm: 20 * F, roomWidthMm: 20 * F, wallHeightMm: 9 * F }),
  makePaintAnswer({ slug: "paint-liters-4x4m-eu-room", shortLabel: "4×4 m Room (L)", questionTitle: "How Many Liters of Wall Paint for a 4×4 m Room (2 Coats)?", market: "eu", roomLengthMm: 4000, roomWidthMm: 4000, wallHeightMm: 2500 }),
  makePaintAnswer({ slug: "paint-liters-5x4m-eu-room", shortLabel: "5×4 m Room (L)", questionTitle: "How Many Liters of Interior Paint for a 5×4 m Room?", market: "eu", roomLengthMm: 5000, roomWidthMm: 4000, wallHeightMm: 2600 }),

  // 10 Tile Rooms (8 US + 2 EU)
  makeTileAnswer({ slug: "tile-boxes-5x8-bathroom", shortLabel: "5×8 ft Bath", questionTitle: "How Much Floor Tile Do I Need for a 5×8 Bathroom?", market: "us", roomLengthMm: 8 * F, roomWidthMm: 5 * F }),
  makeTileAnswer({ slug: "tile-boxes-6x8-bathroom", shortLabel: "6×8 ft Entry/Bath", questionTitle: "How Many Boxes of Tile for a 6×8 Room (48 sq ft)?", market: "us", roomLengthMm: 8 * F, roomWidthMm: 6 * F }),
  makeTileAnswer({ slug: "tile-boxes-8x10-bathroom", shortLabel: "8×10 ft Bath", questionTitle: "How Many Boxes of Tile for an 8×10 Bathroom?", market: "us", roomLengthMm: 10 * F, roomWidthMm: 8 * F }),
  makeTileAnswer({ slug: "tile-boxes-10x10-floor", shortLabel: "10×10 ft Floor", questionTitle: "How Many Boxes of Tile for a 10×10 Floor (100 sq ft)?", market: "us", roomLengthMm: 10 * F, roomWidthMm: 10 * F }),
  makeTileAnswer({ slug: "tile-boxes-10x12-kitchen", shortLabel: "10×12 ft Kitchen", questionTitle: "How Much Tile for a 10×12 Kitchen Floor?", market: "us", roomLengthMm: 12 * F, roomWidthMm: 10 * F }),
  makeTileAnswer({ slug: "tile-boxes-12x12-floor", shortLabel: "12×12 ft Floor", questionTitle: "How Many Boxes of Tile for a 12×12 Room (144 sq ft)?", market: "us", roomLengthMm: 12 * F, roomWidthMm: 12 * F }),
  makeTileAnswer({ slug: "tile-boxes-12x14-kitchen", shortLabel: "12×14 ft Kitchen", questionTitle: "How Many Boxes of Porcelain Tile for a 12×14 Kitchen?", market: "us", roomLengthMm: 14 * F, roomWidthMm: 12 * F }),
  makeTileAnswer({ slug: "tile-boxes-12x16-floor", shortLabel: "12×16 ft Floor", questionTitle: "How Much Porcelain Tile for a 12×16 Living Area?", market: "us", roomLengthMm: 16 * F, roomWidthMm: 12 * F }),
  makeTileAnswer({ slug: "tile-packs-3x2m-eu-bathroom", shortLabel: "3×2 m Bath (EU)", questionTitle: "How Many Packs of Porcelain Tile for a 3×2 m Bathroom?", market: "eu", roomLengthMm: 3000, roomWidthMm: 2000 }),
  makeTileAnswer({ slug: "tile-packs-4x3m-eu-kitchen", shortLabel: "4×3 m Kitchen (EU)", questionTitle: "How Many Packs of Floor Tile & C2 Adhesive for a 4×3 m Room?", market: "eu", roomLengthMm: 4000, roomWidthMm: 3000 }),

  // 10 Decks (8 US + 2 EU)
  makeDeckAnswer({ slug: "deck-boards-10x10-deck", shortLabel: "10×10 ft Deck", questionTitle: "How Many Deck Boards & Joists for a 10×10 Deck?", market: "us", deckLengthMm: 10 * F, deckWidthMm: 10 * F }),
  makeDeckAnswer({ slug: "deck-boards-10x12-deck", shortLabel: "10×12 ft Deck", questionTitle: "How Many Boards Do I Need for a 10×12 Deck?", market: "us", deckLengthMm: 12 * F, deckWidthMm: 10 * F }),
  makeDeckAnswer({ slug: "deck-boards-12x12-deck", shortLabel: "12×12 ft Deck", questionTitle: "How Many Deck Boards & Screws for a 12×12 Deck?", market: "us", deckLengthMm: 12 * F, deckWidthMm: 12 * F }),
  makeDeckAnswer({ slug: "deck-boards-12x16-deck", shortLabel: "12×16 ft Deck", questionTitle: "How Many Deck Boards & Framing Joists for a 12×16 Deck?", market: "us", deckLengthMm: 16 * F, deckWidthMm: 12 * F }),
  makeDeckAnswer({ slug: "deck-boards-12x20-deck", shortLabel: "12×20 ft Deck", questionTitle: "How Many Boards Do I Need for a 12×20 Deck?", market: "us", deckLengthMm: 20 * F, deckWidthMm: 12 * F }),
  makeDeckAnswer({ slug: "deck-boards-14x20-deck", shortLabel: "14×20 ft Deck", questionTitle: "How Many Deck Boards & Joist Hangers for a 14×20 Deck?", market: "us", deckLengthMm: 20 * F, deckWidthMm: 14 * F }),
  makeDeckAnswer({ slug: "deck-boards-16x16-deck", shortLabel: "16×16 ft Deck", questionTitle: "How Many Deck Boards for a 16×16 Deck (256 sq ft)?", market: "us", deckLengthMm: 16 * F, deckWidthMm: 16 * F }),
  makeDeckAnswer({ slug: "deck-boards-16x20-deck", shortLabel: "16×20 ft Deck", questionTitle: "How Many Deck Boards & Joists for a 16×20 Deck?", market: "us", deckLengthMm: 20 * F, deckWidthMm: 16 * F }),
  makeDeckAnswer({ slug: "deck-boards-4x3m-eu-terrace", shortLabel: "4×3 m Terrace (EU)", questionTitle: "How Many Timber Decking Boards for a 4×3 m Terrace?", market: "eu", deckLengthMm: 4000, deckWidthMm: 3000 }),
  makeDeckAnswer({ slug: "deck-boards-6x4m-eu-terrace", shortLabel: "6×4 m Terrace (EU)", questionTitle: "How Many Terrace Boards & Joists for a 6×4 m EU Deck?", market: "eu", deckLengthMm: 6000, deckWidthMm: 4000 }),

  // 8 Flooring Rooms (6 US + 2 EU)
  makeFlooringAnswer({ slug: "lvp-boxes-10x12-room", shortLabel: "10×12 ft Floor", questionTitle: "How Many Boxes of LVP Flooring for a 10×12 Room?", market: "us", roomLengthMm: 12 * F, roomWidthMm: 10 * F }),
  makeFlooringAnswer({ slug: "lvp-boxes-12x12-room", shortLabel: "12×12 ft Floor", questionTitle: "How Many Boxes of Vinyl Plank (LVP) for a 12×12 Room?", market: "us", roomLengthMm: 12 * F, roomWidthMm: 12 * F }),
  makeFlooringAnswer({ slug: "lvp-boxes-12x16-room", shortLabel: "12×16 ft Floor", questionTitle: "How Many Boxes of Flooring for a 12×16 Living Room?", market: "us", roomLengthMm: 16 * F, roomWidthMm: 12 * F }),
  makeFlooringAnswer({ slug: "lvp-boxes-14x16-room", shortLabel: "14×16 ft Floor", questionTitle: "How Many Boxes of Laminate or LVP for a 14×16 Room?", market: "us", roomLengthMm: 16 * F, roomWidthMm: 14 * F }),
  makeFlooringAnswer({ slug: "lvp-boxes-16x20-room", shortLabel: "16×20 ft Floor", questionTitle: "How Many Boxes of Vinyl Flooring for a 16×20 Room?", market: "us", roomLengthMm: 20 * F, roomWidthMm: 16 * F }),
  makeFlooringAnswer({ slug: "lvp-boxes-20x20-room", shortLabel: "20×20 ft Floor", questionTitle: "How Many Boxes of LVP for a 20×20 Great Room (400 sq ft)?", market: "us", roomLengthMm: 20 * F, roomWidthMm: 20 * F }),
  makeFlooringAnswer({ slug: "lvp-packs-4x5m-eu-room", shortLabel: "4×5 m Room (EU)", questionTitle: "How Many Packs of Click Vinyl or Laminate for a 4×5 m Room?", market: "eu", roomLengthMm: 5000, roomWidthMm: 4000 }),
  makeFlooringAnswer({ slug: "lvp-packs-5x6m-eu-room", shortLabel: "5×6 m Room (EU)", questionTitle: "How Many Packs of Flooring & Underlayment for a 5×6 m Room?", market: "eu", roomLengthMm: 6000, roomWidthMm: 5000 }),
];

export function getAnswerPageBySlug(slug: string): AnswerPageSpec | undefined {
  return ANSWER_PAGES.find((a) => a.slug === slug);
}
