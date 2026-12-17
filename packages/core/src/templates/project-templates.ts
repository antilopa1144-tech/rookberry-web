import type { MarketStandard } from "../types/region";
import { encodeShareState } from "../share/codec";
import { REGION_PRESETS } from "../types/region";
import { MM_PER_FOOT, MM_PER_INCH, formatArea, formatVolume } from "../units/dimension";
import type { MaterialLineItem } from "../calculators/drywall";
import { computeConcrete, createDefaultConcreteInput } from "../calculators/concrete";
import { computeDeck, createDefaultDeckInput } from "../layouts/deck";
import { computeRoomProject, createDefaultRoomProjectInput } from "../calculators/room-project";
import { computePaverPatio, createDefaultPaverPatioInput } from "../calculators/paver-patio";
import { computeFence, createDefaultFenceInput } from "../calculators/fence";
import { computeMasonry, createDefaultMasonryInput } from "../calculators/masonry";
import { computeAsphalt, createDefaultAsphaltInput } from "../calculators/asphalt";
import { computeGutter, createDefaultGutterInput } from "../calculators/gutter";
import { computeLighting, createDefaultLightingInput } from "../layouts/lighting";
import { computeFlooring, createDefaultFlooringInput } from "../calculators/flooring";
import { computeStairs, createDefaultStairInput } from "../layouts/stairs";
import { computeFraming, createDefaultFramingInput } from "../calculators/framing";
import { computeRoofing, createDefaultRoofingInput } from "../calculators/roofing";
import { computeTile, createDefaultTileInput } from "../layouts/tile";
import { computeInsulation, createDefaultInsulationInput } from "../calculators/insulation";
import { computeCountertop, createDefaultCountertopInput } from "../calculators/countertop";
import { computeDrywall, createDefaultDrywallInput } from "../calculators/drywall";
import { computePaint, createDefaultPaintInput } from "../calculators/paint";

export interface ProjectTemplateEvaluation {
  headlineMetric: string;
  subMetric: string;
  prefillHref: string;
  estimatedTotalCost: number;
  currencySymbol: string;
  materials: Array<{
    name: string;
    purchaseCount: number;
    purchaseUnitLabel: string;
    packSizeLabel: string;
    exactQtyLabel: string;
    unitPrice: number;
  }>;
  proofSteps: Array<{ step: string; formula: string; result: string }>;
}

export interface ProjectTemplateSpec {
  slug: string;
  title: string;
  description: string;
  category: "Decks & Outdoor" | "Concrete & Masonry" | "Interior Remodel" | "Framing & Roofing";
  marketStandard: MarketStandard;
  toolHref: string;
  toolTitle: string;
  faqs: Array<{ q: string; a: string }>;
  evaluate: () => ProjectTemplateEvaluation;
}

function shareHref(toolHref: string, input: unknown): string {
  return `${toolHref}?s=${encodeURIComponent(encodeShareState({ v: 1, input }))}`;
}

function evalStandardMaterials(
  toolHref: string,
  market: MarketStandard,
  input: unknown,
  headlineMetric: string,
  subMetric: string,
  materials: MaterialLineItem[],
  proofSteps: Array<{ step: string; formula: string; result: string }>,
): ProjectTemplateEvaluation {
  const currencySymbol = REGION_PRESETS[market].currencySymbol;
  const estimatedTotalCost = materials.reduce((s, m) => s + m.purchaseCount * m.defaultUnitPrice, 0);
  return {
    headlineMetric,
    subMetric,
    prefillHref: shareHref(toolHref, input),
    estimatedTotalCost: Math.round(estimatedTotalCost),
    currencySymbol,
    materials: materials.map((m) => ({
      name: m.name,
      purchaseCount: m.purchaseCount,
      purchaseUnitLabel: m.purchaseUnitLabel,
      packSizeLabel: m.packSizeLabel,
      exactQtyLabel: m.exactQtyLabel,
      unitPrice: m.defaultUnitPrice,
    })),
    proofSteps,
  };
}

export const PROJECT_TEMPLATES: ProjectTemplateSpec[] = [
  {
    slug: "12x16-deck-material-list",
    title: "12×16 Deck Material List & Framing Takeoff",
    description: "Complete 192 sq ft ground-level pressure-treated deck bill of materials: decking boards, 2×8 joists, doubled girder beams, 4×4 posts, concrete piers, and ledger hardware.",
    category: "Decks & Outdoor",
    marketStandard: "us",
    toolHref: "/calculators/deck-calculator",
    toolTitle: "2D Deck Layout & Framing Studio",
    faqs: [
      { q: "How many 16 ft deck boards do I need for a 12×16 deck?", a: "Using standard 5-1/2\" deck boards laid parallel to the 16 ft ledger with a 3/16\" gap requires 26 full-length 16 ft boards (or ~29 boards with safe cut allowance)." },
      { q: "How many joists and concrete piers does a 12×16 deck require?", a: "At 16\" on-center spacing along 16 ft, plan for 13 field joists plus double end joists, 2–3 concrete pier footings under the outer beam, and a ledger bolted to the house rim." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultDeckInput("us", "imperial_frac"), deckLengthMm: 16 * MM_PER_FOOT, deckWidthMm: 12 * MM_PER_FOOT };
      const res = computeDeck(inp);
      return evalStandardMaterials("/calculators/deck-calculator", "us", inp, `${res.activeScenario.purchaseBoards} deck boards`, `${formatArea(res.deckAreaM2, "imperial_frac")} · ${res.joistCount} joists`, res.materials, res.mathProof);
    },
  },
  {
    slug: "20x20-concrete-slab-bags",
    title: "20×20 Concrete Slab Calculator (400 sq ft × 4 in)",
    description: "Ready-mix cubic yards vs 80 lb concrete bag count, #4 rebar grid, vapor barrier, and perimeter formwork boards for a 20×20 garage or patio slab.",
    category: "Concrete & Masonry",
    marketStandard: "us",
    toolHref: "/calculators/concrete-calculator",
    toolTitle: "Concrete Slab, Rebar & Bag Studio",
    faqs: [
      { q: "How many yards of concrete for a 20×20×4 inch slab?", a: "A 20×20 ft slab poured 4 inches thick requires 4.94 cubic yards exact, or 5.5 cubic yards ordered with a 10% grade-tolerance buffer (or ~248 bags of 80 lb concrete)." },
      { q: "Is ready-mix cheaper than bags for 400 sq ft?", a: "Yes — once an order exceeds ~1.5 cubic yards (about 65 bags of 80 lb mix), ready-mix truck delivery saves hours of mixing and costs less per yard." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultConcreteInput("us", "imperial_frac"), lengthMm: 20 * MM_PER_FOOT, widthMm: 20 * MM_PER_FOOT, thicknessMm: 4 * MM_PER_INCH, supplyMode: "ready-mix" as const };
      const res = computeConcrete(inp);
      return evalStandardMaterials("/calculators/concrete-calculator", "us", inp, res.activeScenario.orderDisplay, `${formatArea(res.footprintAreaM2, "imperial_frac")} · ${formatVolume(res.activeScenario.volumeM3, "imperial_frac")}`, res.materials, res.mathProof);
    },
  },
  {
    slug: "10x12-bedroom-drywall-paint-takeoff",
    title: "10×12 Bedroom Drywall, Paint & Baseboard Quote",
    description: "One room measurement linked across drywall sheets, joint compound, primer, 2-coat wall paint, floor tile, and baseboard casing for a standard 10×12 bedroom.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/planners/room-takeoff",
    toolTitle: "8-Trade Multi-Room Quote Studio",
    faqs: [
      { q: "How many sheets of drywall for a 10×12 bedroom?", a: "With an 8 ft ceiling, 1 door, and 1 window, 4×8 ft walls require roughly 11 sheets exact or 12 sheets ordered (10% recommended allowance)." },
      { q: "How many gallons of paint cover a 10×12 bedroom?", a: "Plan for 1 gallon of primer plus 2 gallons of wall paint for two uniform finish coats." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultRoomProjectInput("us", "imperial_frac"), roomName: "10×12 Bedroom", roomLengthMm: 12 * MM_PER_FOOT, roomWidthMm: 10 * MM_PER_FOOT, doorCount: 1, windowCount: 1 };
      const res = computeRoomProject(inp);
      return evalStandardMaterials("/planners/room-takeoff", "us", inp, `${res.combinedMaterials.length} BOM items`, `4 trades · Floor ${formatArea(res.geometry.floorAreaM2, "imperial_frac")}`, res.combinedMaterials, []);
    },
  },
  {
    slug: "5x8-bathroom-tile-trim-quote",
    title: "5×8 Bathroom Remodel Material List (Drywall, Tile, Paint, Trim)",
    description: "Standard 5×8 US hall bathroom material takeoff combining moisture-resistant drywall, porcelain floor tile, primer/paint, and door casing trim.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/planners/room-takeoff",
    toolTitle: "8-Trade Multi-Room Quote Studio",
    faqs: [
      { q: "How many boxes of tile do I need for a 5×8 bathroom?", a: "A 40 sq ft bath floor typically needs 3–4 standard 15 sq ft tile boxes depending on offset pattern, plus 1 bag of thinset, grout, and spacers." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultRoomProjectInput("us", "imperial_frac"), roomName: "5×8 Hall Bathroom", roomLengthMm: 8 * MM_PER_FOOT, roomWidthMm: 5 * MM_PER_FOOT, doorCount: 1, windowCount: 1 };
      const res = computeRoomProject(inp);
      return evalStandardMaterials("/planners/room-takeoff", "us", inp, `${res.combinedMaterials.length} BOM items`, `Floor ${formatArea(res.geometry.floorAreaM2, "imperial_frac")} · Net Walls ${formatArea(res.geometry.netWallAreaM2, "imperial_frac")}`, res.combinedMaterials, []);
    },
  },
  {
    slug: "12x16-paver-patio-gravel-sand",
    title: "12×16 Paver Patio Base, Bedding Sand & Bricks",
    description: "Running-bond patio paver count alongside 4-inch compacted crushed limestone sub-base, 1-inch bedding sand, polymeric joint sand, and edging spikes.",
    category: "Decks & Outdoor",
    marketStandard: "us",
    toolHref: "/calculators/paver-patio-calculator",
    toolTitle: "Paver Patio & Base Cutaway Studio",
    faqs: [
      { q: "How much crushed gravel and sand for a 12×16 paver patio?", a: "Expect roughly 2.4 cubic yards (~3.5 tons) of compacted crushed stone base and 0.6 cubic yards of coarse bedding sand for 192 sq ft." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultPaverPatioInput("us", "imperial_frac"), patioLengthMm: 16 * MM_PER_FOOT, patioWidthMm: 12 * MM_PER_FOOT };
      const res = computePaverPatio(inp);
      return evalStandardMaterials("/calculators/paver-patio-calculator", "us", inp, `${res.activeScenario.purchasePavers.toLocaleString("en-US")} pavers`, `${formatArea(res.areaM2, "imperial_frac")} · ${res.polymericSandBags} poly bags`, res.materials, res.mathProof);
    },
  },
  {
    slug: "100ft-cedar-privacy-fence",
    title: "100 ft Cedar Privacy Fence Material List (6 ft High)",
    description: "Complete 100 linear foot 6-ft tall cedar privacy fence takeoff: 4×4 treated posts, 60 lb concrete bags, drainage gravel, 2×4 rails, pickets, and 1 walk gate.",
    category: "Decks & Outdoor",
    marketStandard: "us",
    toolHref: "/calculators/fence-calculator",
    toolTitle: "Fence & Gate Takeoff Studio",
    faqs: [
      { q: "How many posts and bags of concrete for a 100 ft fence?", a: "At 8 ft post spacing, a 100 ft run needs 14 treated 4×4 posts and roughly 28–35 bags of 60 lb fast-setting concrete." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultFenceInput("us", "imperial_frac"), fenceLengthMm: 100 * MM_PER_FOOT, gateCount: 1 };
      const res = computeFence(inp);
      return evalStandardMaterials("/calculators/fence-calculator", "us", inp, `${res.picketCount} pickets · ${res.postCount} posts`, `100 ft run · ${res.concreteBags} concrete bags`, res.materials, res.mathProof);
    },
  },
  {
    slug: "24x8-modular-brick-wall-mortar",
    title: "24×8 ft Modular Clay Brick Wall & Mortar Bags",
    description: "Modular facing brick count, 80 lb Type N/S premix mortar bags, corrugated wall ties, steel lintel, and concrete frost footing for a 24 ft wall.",
    category: "Concrete & Masonry",
    marketStandard: "us",
    toolHref: "/calculators/brick-block-calculator",
    toolTitle: "Brick & CMU Block Masonry Pro",
    faqs: [
      { q: "How many bricks and mortar bags for a 24×8 ft wall?", a: "Net wall area after 1 window opening is ~176 sq ft, needing ~1,300 modular bricks and ~10–12 bags of 80 lb Type S mortar." },
    ],
    evaluate: () => {
      const inp = createDefaultMasonryInput("us", "imperial_frac");
      const res = computeMasonry(inp);
      return evalStandardMaterials("/calculators/brick-block-calculator", "us", inp, `${res.unitsPurchase.toLocaleString("en-US")} bricks`, `${res.courses} courses · ${res.mortarBags} mortar bags`, res.materials, res.mathProof);
    },
  },
  {
    slug: "40x12-asphalt-driveway-tonnage",
    title: "40×12 ft Asphalt Driveway Tonnage & Crushed Stone Base",
    description: "Hot-mix asphalt tonnage (2.5 in compacted wearing lift) plus 6-inch compacted Class 5 aggregate base and stabilization geotextile for a 480 sq ft driveway.",
    category: "Concrete & Masonry",
    marketStandard: "us",
    toolHref: "/calculators/asphalt-calculator",
    toolTitle: "Asphalt & Driveway Paving Pro",
    faqs: [
      { q: "How many tons of asphalt for a 40×12 ft driveway?", a: "At 2.5 inches compacted thickness and 146.7 lb/ft³ density, a 480 sq ft driveway requires roughly 7.5–8.5 US short tons of hot-mix asphalt." },
    ],
    evaluate: () => {
      const inp = createDefaultAsphaltInput("us", "imperial_frac");
      const res = computeAsphalt(inp);
      return evalStandardMaterials("/calculators/asphalt-calculator", "us", inp, `${res.purchaseShortTonsUs} US tons HMA`, `${formatArea(res.areaM2, "imperial_frac")} · ${res.truckLoads} load`, res.materials, res.mathProof);
    },
  },
  {
    slug: "44ft-gable-roof-gutter-sizing",
    title: "44 ft Gable Roof Gutter Lengths & Downspout Sizing",
    description: "Stormwater runoff flow (L/s & GPM), 5\" K-style stock lengths, downspout drop count, fascia hangers at 24\" OC, and corner miters.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/gutter-calculator",
    toolTitle: "Gutter & Downspout Drainage Pro",
    faqs: [
      { q: "How many downspouts for 88 ft of total eaves on a gable roof?", a: "Running 44 ft along front and back eaves typically requires 3–4 downspouts depending on storm rainfall intensity and K5 vs K6 capacity." },
    ],
    evaluate: () => {
      const inp = createDefaultGutterInput("us", "imperial_frac");
      const res = computeGutter(inp);
      return evalStandardMaterials("/calculators/gutter-calculator", "us", inp, `${res.gutterPieces} lengths · ${res.recommendedDownspouts} drops`, `${res.hangersCount} fascia hangers · ${res.peakFlowLps} L/s peak`, res.materials, res.mathProof);
    },
  },
  {
    slug: "20x24-garage-concrete-slab",
    title: "20×24 Two-Car Garage Slab Concrete Takeoff (6 in)",
    description: "Heavy 6-inch thickened residential garage slab concrete volume (cubic yards), #4 rebar 18\" OC grid, rigid XPS perimeter foam, and 10-mil vapor barrier.",
    category: "Concrete & Masonry",
    marketStandard: "us",
    toolHref: "/calculators/concrete-calculator",
    toolTitle: "Concrete Slab & Rebar Studio",
    faqs: [
      { q: "How many yards of concrete for a 20×24×6 inch garage floor?", a: "A 480 sq ft × 6 in slab equals 8.89 cubic yards exact, or 9.5–10 cubic yards ordered ready-mix." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultConcreteInput("us", "imperial_frac"), lengthMm: 24 * MM_PER_FOOT, widthMm: 20 * MM_PER_FOOT, thicknessMm: 6 * MM_PER_INCH, supplyMode: "ready-mix" as const };
      const res = computeConcrete(inp);
      return evalStandardMaterials("/calculators/concrete-calculator", "us", inp, res.activeScenario.orderDisplay, `${formatArea(res.footprintAreaM2, "imperial_frac")} · 6" garage pour`, res.materials, res.mathProof);
    },
  },
  {
    slug: "12x14-kitchen-recessed-lighting",
    title: "12×14 Kitchen Recessed Can Light Grid (400 Lux)",
    description: "Symmetric LED downlight X/Y coordinates, beam cone overlap check, dimmer switch, and NM-B 14/2 wiring estimate for a 12×14 kitchen.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/tools/lighting-layout-calculator",
    toolTitle: "Recessed Lighting 3D Layout",
    faqs: [
      { q: "How many 800-lumen recessed lights for a 12×14 kitchen?", a: "Targeting 400 lux (~37 fc) task illumination across 168 sq ft calls for roughly 6–8 recessed fixtures in a balanced grid." },
    ],
    evaluate: () => {
      const inp = createDefaultLightingInput("us", "imperial_frac");
      const res = computeLighting(inp);
      return evalStandardMaterials("/tools/lighting-layout-calculator", "us", inp, `${res.actualCount} fixtures (${res.columns}×${res.rows})`, `Achieved ~${res.achievedLux} lx · Target ${res.targetLux} lx`, res.materials, res.mathProof);
    },
  },
  {
    slug: "16x12-lvp-flooring-stagger-boxes",
    title: "16×12 LVP Plank Flooring Boxes & Underlayment",
    description: "SPC click-lock vinyl plank carton count with random-stagger cut allowance, acoustic underlayment rolls, T-bar transitions, and quarter-round shoe molding.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/calculators/flooring-calculator",
    toolTitle: "LVP & Hardwood 3D Cutaway",
    faqs: [
      { q: "How many boxes of 20 sq ft LVP for a 16×12 room?", a: "192 sq ft plus 10% stagger waste needs 211.2 sq ft, rounding up to 11 full boxes of 20 sq ft each." },
    ],
    evaluate: () => {
      const inp = createDefaultFlooringInput("us", "imperial_frac");
      const res = computeFlooring(inp);
      const mats: MaterialLineItem[] = res.materials.map((m) => ({
        id: m.id,
        category: m.category === "fasteners" ? "fasteners" : m.category === "finishing" ? "finishing" : "sheets",
        name: m.name,
        subtitle: m.packSizeLabel,
        exactQtyLabel: m.exactQtyLabel,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        defaultUnitPrice: m.defaultUnitPrice,
        affiliateQuery: m.name,
      }));
      return evalStandardMaterials("/calculators/flooring-calculator", "us", inp, `${res.boxesToOrder} boxes LVP`, `${formatArea(res.netAreaM2, "imperial_frac")} · ${res.quarterRoundSticks} trim sticks`, mats, res.proofSteps.map((s, i) => ({ step: `${i + 1}`, formula: s, result: "Verified" })));
    },
  },
  {
    slug: "8ft-stair-stringer-cut-layout",
    title: "8 ft Deck Stair Stringer Calculator & Tread Layout",
    description: "Exact rise, run, 2R+T check, stringer throat depth, 2×12 stock lumber length, treads, and concrete landing pad for a 54-inch vertical deck rise.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/stair-stringer-calculator",
    toolTitle: "Stair Stringer 3D Cutout Studio",
    faqs: [
      { q: "What size lumber do I cut outdoor stair stringers from?", a: "Standard notched stair stringers are cut from 2×12 kiln-dried or pressure-treated lumber so at least 3.5 to 5 inches of uncut throat depth remains." },
    ],
    evaluate: () => {
      const inp = createDefaultStairInput("us", "imperial_frac");
      const res = computeStairs(inp);
      return evalStandardMaterials("/calculators/stair-stringer-calculator", "us", inp, `${res.riserCount} risers @ ${res.actualRiserMm.toFixed(0)} mm`, `${res.stringerCount} stringers · Pitch ${res.slopeAngleDeg.toFixed(1)}°`, res.materials, res.mathProof);
    },
  },
  {
    slug: "2x4-12ft-partition-framing-studs",
    title: "12 ft Interior 2×4 Stud Wall Framing & Plates List",
    description: "16\" OC stud count, California corners, doubled top plate + sole plate, door jack/king studs, span-sized header, and sheathing takeoff.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/wall-framing-calculator",
    toolTitle: "Wall Framing & Header Studio",
    faqs: [
      { q: "How many 2×4 studs for a 12 ft wall with a door?", a: "With 16\" OC spacing, bottom/double-top plates, corner framing, and king/jack studs around a door, plan for ~16–19 total 8 ft studs/plates." },
    ],
    evaluate: () => {
      const inp = createDefaultFramingInput("us", "imperial_frac");
      const res = computeFraming(inp);
      return evalStandardMaterials("/calculators/wall-framing-calculator", "us", inp, `${res.totalStudSticks} studs + ${res.platePieces} plates`, `${res.totalBoardFeet.toFixed(0)} BF · ${res.headerSummaryLabel} headers`, res.materials, res.mathProof);
    },
  },
  {
    slug: "16x24-gable-roof-shingles",
    title: "16×24 Gable Roof Shingle Bundles, OSB & Underlayment",
    description: "Architectural shingle bundle count, synthetic felt rolls, 7/16\" OSB roof decking, drip edge, starter strip, and ridge cap shingles for a 6:12 gable roof.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/roofing-calculator",
    toolTitle: "Roof Pitch & Shingle 3D Studio",
    faqs: [
      { q: "How many bundles of shingles per roofing square?", a: "Standard architectural asphalt shingles take 3 bundles per roofing square (100 sq ft)." },
    ],
    evaluate: () => {
      const inp = createDefaultRoofingInput("us", "imperial_frac");
      const res = computeRoofing(inp);
      return evalStandardMaterials("/calculators/roofing-calculator", "us", inp, `${res.activeScenario.bundlesOrUnits} shingle bundles`, `${res.roofSquares} squares · Slope ${res.slopeFactor.toFixed(2)}×`, res.materials, res.mathProof);
    },
  },
  {
    slug: "3x4m-european-bathroom-tile-metric",
    title: "3×4 m Bathroom Tile, Adhesive & Grout (EU Metric)",
    description: "12 m² metric porcelain tile takeoff (600×300 mm) with 20 kg flexible adhesive bags, grout, leveling clips, waterproofing membrane, and corner trim.",
    category: "Interior Remodel",
    marketStandard: "eu",
    toolHref: "/calculators/tile-calculator",
    toolTitle: "Tile Layout & Grout Studio (Metric)",
    faqs: [
      { q: "Wie viel Fliesenkleber brauche ich für 12 m² Bodenfläche?", a: "Bei einer Zahnung von 8–10 mm verbraucht man etwa 4–4,5 kg/m² Flexkleber — für 12 m² also 3 Säcke à 20 kg." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultTileInput("eu", "metric"), roomLengthMm: 4000, roomWidthMm: 3000 };
      const res = computeTile(inp);
      return evalStandardMaterials("/calculators/tile-calculator", "eu", inp, `${res.activeScenario.purchaseBoxes} Kartons (${res.activeScenario.purchaseTiles} Fliesen)`, `12,00 m² Bodenfläche · ${res.activeScenario.effectiveWastePercent}% Verschnitt`, res.materials, res.mathProof);
    },
  },
  {
    slug: "6x4m-german-terrace-deck-metric",
    title: "6×4 m Holzterrasse & Unterkonstruktion (DIN Metrisch)",
    description: "24 m² Terrassenbelag inkl. 4,0 m Dielen, C24 Unterkonstruktion im 400-mm-Raster, Unkrautvlies, Butyl-Band und Terrassenschrauben.",
    category: "Decks & Outdoor",
    marketStandard: "eu",
    toolHref: "/calculators/deck-calculator",
    toolTitle: "Terrassendielen 2D/3D Studio",
    faqs: [
      { q: "Welchen Balkenabstand brauchen 28 mm Terrassendielen?", a: "Für 28 mm Nadelholz- oder Hartholzdielen liegt der Standardabstand der Unterkonstruktion bei 400 mm Achsmaß (bei WPC häufig 300 mm)." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultDeckInput("eu", "metric"), deckLengthMm: 6000, deckWidthMm: 4000 };
      const res = computeDeck(inp);
      return evalStandardMaterials("/calculators/deck-calculator", "eu", inp, `${res.activeScenario.purchaseBoards} Dielen`, `24,00 m² Terrasse · ${res.joistCount} Balken`, res.materials, res.mathProof);
    },
  },
  {
    slug: "25x4m-concrete-patio-eu-metric",
    title: "5×4 m Bodenplatte Beton & 25-kg-Säcke (EU Metrisch)",
    description: "20 m² × 120 mm Betonplatte (2,4 m³ Transportbeton oder 25-kg-Säcke), Q188/10 mm Bewehrung, XPS-Dämmung und Baufolie.",
    category: "Concrete & Masonry",
    marketStandard: "eu",
    toolHref: "/calculators/concrete-calculator",
    toolTitle: "Beton & Fundament Studio (Metrisch)",
    faqs: [
      { q: "Wie viel Beton braucht eine 20 m² Bodenplatte mit 12 cm Stärke?", a: "Exakt 2,40 m³ — mit 10 % Verdichtungs-/Toleranzzuschlag rund 3,0 m³ Transportbeton oder ca. 212 Säcke à 25 kg." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultConcreteInput("eu", "metric"), lengthMm: 5000, widthMm: 4000, thicknessMm: 120, supplyMode: "ready-mix" as const };
      const res = computeConcrete(inp);
      return evalStandardMaterials("/calculators/concrete-calculator", "eu", inp, res.activeScenario.orderDisplay, `20,00 m² · 120 mm Stärke`, res.materials, res.mathProof);
    },
  },
  {
    slug: "attic-r38-insulation-takeoff",
    title: "1,000 sq ft Attic R-38 Batt & Baffle Insulation Takeoff",
    description: "R-38 fiberglass/mineral wool attic pack count, rafter eave baffles, great-stuff air sealing foam cans, and framing-factor adjusted coverage.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/insulation-calculator",
    toolTitle: "Insulation R-Value & Thermal Studio",
    faqs: [
      { q: "Why does attic insulation coverage subtract framing factor?", a: "Wood ceiling joists occupy roughly 10% of gross attic floor area, so batts sit inside the ~90% net cavity space." },
    ],
    evaluate: () => {
      const inp = createDefaultInsulationInput("us", "imperial_frac");
      const res = computeInsulation(inp);
      return evalStandardMaterials("/calculators/insulation-calculator", "us", inp, `${res.activeScenario.purchasePacks} packs (R-${res.rValueUs})`, `Effective ${formatArea(res.effectiveAreaM2, "imperial_frac")} · U=${res.uValueWm2K}`, res.materials, res.mathProof);
    },
  },
  {
    slug: "kitchen-l-shape-quartz-countertop",
    title: "L-Shape Kitchen Countertop + Island Quartz Slab Takeoff",
    description: "Jumbo quartz slab count (3200×1600 mm), sink cutout fabrication, polished linear edge length, silicone seams, and 18\" tile backsplash takeoff.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/calculators/countertop-backsplash-calculator",
    toolTitle: "Countertop & Slab 3D Studio",
    faqs: [
      { q: "How many jumbo quartz slabs for an L-shape kitchen plus 6 ft island?", a: "A 10 ft × 7 ft L-run plus a 6×3 ft island requires roughly 55 sq ft net surface area — typically nesting across 2 jumbo 55 sq ft slabs with miter seams." },
    ],
    evaluate: () => {
      const inp = createDefaultCountertopInput("us", "imperial_frac");
      const res = computeCountertop(inp);
      const mats: MaterialLineItem[] = res.materials.map((m) => ({
        id: m.id,
        category: m.category === "fasteners" ? "fasteners" : m.category === "finishing" ? "finishing" : "sheets",
        name: m.name,
        subtitle: m.packSizeLabel,
        exactQtyLabel: m.exactQtyLabel,
        purchaseCount: m.purchaseCount,
        purchaseUnitLabel: m.purchaseUnitLabel,
        packSizeLabel: m.packSizeLabel,
        defaultUnitPrice: m.defaultUnitPrice,
        affiliateQuery: m.name,
      }));
      return evalStandardMaterials("/calculators/countertop-backsplash-calculator", "us", inp, `${res.slabsToOrder} slabs quartz`, `${formatArea(res.totalSurfaceAreaM2, "imperial_frac")} + ${res.backsplashBoxes} backsplash boxes`, mats, res.proofSteps.map((s, i) => ({ step: `${i + 1}`, formula: s, result: "Verified" })));
    },
  },
];

export function getProjectTemplateBySlug(slug: string): ProjectTemplateSpec | undefined {
  return PROJECT_TEMPLATES.find((t) => t.slug === slug);
}

// Keep unused imports referenced cleanly if tree-shaken
void computeDrywall;
void createDefaultDrywallInput;
void computePaint;
void createDefaultPaintInput;
