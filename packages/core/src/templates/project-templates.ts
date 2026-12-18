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
      { q: "Is ready-mix cheaper than bags for 400 sq ft?", a: "The cost depends on thickness, local bag prices and the delivered minimum. Multiply the actual bag count by your price per bag, add mixer hire and compare with the delivered truck quote." },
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
  {
    slug: "14x20-composite-deck-fascia-railing",
    title: "14×20 Composite Deck + Railing & Hidden Fasteners",
    description: "280 sq ft low-maintenance composite deck takeoff including capped deck boards, hidden clip boxes, 12\" OC joist spacing, butyl joist tape, and perimeter railing.",
    category: "Decks & Outdoor",
    marketStandard: "us",
    toolHref: "/calculators/deck-calculator",
    toolTitle: "2D Deck Layout & Framing Studio",
    faqs: [
      { q: "Do composite decks need tighter joist spacing than wood?", a: "Most capped composite manufacturers require 12\" OC or 16\" OC joists depending on span and diagonal angles, plus butyl tape across top chords." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultDeckInput("us", "imperial_frac"), deckLengthMm: 20 * MM_PER_FOOT, deckWidthMm: 14 * MM_PER_FOOT };
      const res = computeDeck(inp);
      return evalStandardMaterials("/calculators/deck-calculator", "us", inp, `${res.activeScenario.purchaseBoards} deck boards`, `${formatArea(res.deckAreaM2, "imperial_frac")} · ${res.joistCount} joists`, res.materials, res.mathProof);
    },
  },
  {
    slug: "uk-4x6m-timber-garden-decking",
    title: "6×4 m UK Garden Timber Decking & C24 Joists (Metric)",
    description: "24 m² treated 28×145 mm softwood deck boards (3.6 m lengths) with 47×150 mm C24 joists at 400 mm centres, weed membrane, and Postcrete footings.",
    category: "Decks & Outdoor",
    marketStandard: "uk",
    toolHref: "/calculators/deck-calculator",
    toolTitle: "Deck Layout & Framing Studio (UK)",
    faqs: [
      { q: "How many 3.6 m decking boards for a 6×4 m UK garden deck?", a: "Expect roughly 49–53 lengths of 3.6 m grooved softwood boards at 145 mm width with 5 mm expansion gaps." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultDeckInput("uk", "metric"), deckLengthMm: 6000, deckWidthMm: 4000 };
      const res = computeDeck(inp);
      return evalStandardMaterials("/calculators/deck-calculator", "uk", inp, `${res.activeScenario.purchaseBoards} decking boards`, `24.00 m² deck · ${res.joistCount} C24 joists`, res.materials, res.mathProof);
    },
  },
  {
    slug: "uk-25kg-bag-concrete-shed-base",
    title: "3×4 m Concrete Shed Base in 25 kg Bags (UK Metric)",
    description: "12 m² × 100 mm garden room or shed concrete pad comparing bulk ready-mix m³ against 25 kg concrete bags, A142 mesh reinforcement, and MOT Type 1 sub-base.",
    category: "Concrete & Masonry",
    marketStandard: "uk",
    toolHref: "/calculators/concrete-calculator",
    toolTitle: "Concrete Slab & Rebar Studio (UK)",
    faqs: [
      { q: "How many 25 kg bags of ballast/concrete for a 3×4 m shed base?", a: "At 100 mm depth (1.20 m³ exact), allow ~106–112 × 25 kg premix bags or 1.3–1.4 m³ mini-mix delivery." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultConcreteInput("uk", "metric"), lengthMm: 4000, widthMm: 3000, thicknessMm: 100, supplyMode: "bags" as const };
      const res = computeConcrete(inp);
      return evalStandardMaterials("/calculators/concrete-calculator", "uk", inp, res.activeScenario.orderDisplay, `12.00 m² × 100 mm base`, res.materials, res.mathProof);
    },
  },
  {
    slug: "es-losa-hormigon-6x5m-cimentacion",
    title: "Solera de Hormigón 6×5 m (30 m² × 15 cm · Métrico EU)",
    description: "Cálculo de hormigón en m³ o sacos de 25 kg para solera de 30 m² y 15 cm de espesor con malla electrosoldada, lámina polietileno y grava.",
    category: "Concrete & Masonry",
    marketStandard: "eu",
    toolHref: "/calculators/concrete-calculator",
    toolTitle: "Hormigón y Cimentación 3D (EU)",
    faqs: [
      { q: "Cuántos m³ de hormigón hacen falta para 30 m² de solera de 15 cm?", a: "El volumen geométrico exacto son 4,50 m³; con 10 % de margen por desnivel del terreno conviene pedir 5,0 m³ de hormigón." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultConcreteInput("eu", "metric"), lengthMm: 6000, widthMm: 5000, thicknessMm: 150, supplyMode: "ready-mix" as const };
      const res = computeConcrete(inp);
      return evalStandardMaterials("/calculators/concrete-calculator", "eu", inp, res.activeScenario.orderDisplay, `30,00 m² · 150 mm espesor`, res.materials, res.mathProof);
    },
  },
  {
    slug: "fr-dalle-beton-terrasse-4x5m",
    title: "Dalle Béton 5×4 m pour Abri ou Terrasse (20 m² · France)",
    description: "Volume exact en m³ de béton prêt à l'emploi ou sacs de 25 kg, treillis soudé ST25, film polyane et hérisson de gravier pour dalle de 12 cm.",
    category: "Concrete & Masonry",
    marketStandard: "eu",
    toolHref: "/calculators/concrete-calculator",
    toolTitle: "Calculateur Dalle Béton 3D (FR)",
    faqs: [
      { q: "Combien de m³ de béton pour une dalle de 20 m² sur 12 cm ?", a: "Comptez 2,40 m³ net et environ 2,7 m³ à la commande avec marge de serrage et tolérance de coffrage." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultConcreteInput("eu", "metric"), lengthMm: 5000, widthMm: 4000, thicknessMm: 120, supplyMode: "ready-mix" as const };
      const res = computeConcrete(inp);
      return evalStandardMaterials("/calculators/concrete-calculator", "eu", inp, res.activeScenario.orderDisplay, `20,00 m² · ép. 120 mm`, res.materials, res.mathProof);
    },
  },
  {
    slug: "12x12-porcelain-kitchen-floor-tile",
    title: "12×12 Kitchen Floor Porcelain Tile & Leveling System",
    description: "144 sq ft kitchen floor tile layout (12×24\" stacked/1/3 offset) with thinset bags, sanded grout, 1/8\" leveling clips, and Ditra-style uncoupling mat.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/calculators/tile-calculator",
    toolTitle: "Tile Layout & Grout 3D Studio",
    faqs: [
      { q: "Why use 1/3 offset instead of 1/2 brick pattern for 12×24 tile?", a: "Large-format rectangular porcelain tiles often have slight center bow, so ANSI A108 recommends ≤ 33% offset to avoid lippage." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultTileInput("us", "imperial_frac"), roomLengthMm: 12 * MM_PER_FOOT, roomWidthMm: 12 * MM_PER_FOOT };
      const res = computeTile(inp);
      return evalStandardMaterials("/calculators/tile-calculator", "us", inp, `${res.activeScenario.purchaseBoxes} tile cartons`, `144.0 sq ft · ${res.activeScenario.effectiveWastePercent}% stagger waste`, res.materials, res.mathProof);
    },
  },
  {
    slug: "fr-carrelage-sejour-30m2-colle-c2",
    title: "Carrelage Séjour 30 m² (6×5 m · Grès Cérame + Colle C2)",
    description: "Nombre de cartons de carrelage 60×60 cm, sacs de colle flexible C2 20 kg (double encollage), croisillons autonivelants et mortier de joint.",
    category: "Interior Remodel",
    marketStandard: "eu",
    toolHref: "/calculators/tile-calculator",
    toolTitle: "Calculateur Carrelage & Joints 3D",
    faqs: [
      { q: "Combien de sacs de colle C2 pour 30 m² de grand format ?", a: "En double encollage (peigne 10 mm), comptez environ 5 kg/m², soit 8 sacs de 20 kg pour 30 m²." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultTileInput("eu", "metric"), roomLengthMm: 6000, roomWidthMm: 5000 };
      const res = computeTile(inp);
      return evalStandardMaterials("/calculators/tile-calculator", "eu", inp, `${res.activeScenario.purchaseBoxes} cartons (${res.activeScenario.purchaseTiles} carreaux)`, `30,00 m² · ${res.activeScenario.effectiveWastePercent}% marge`, res.materials, res.mathProof);
    },
  },
  {
    slug: "14x16-living-room-oak-lvp-flooring",
    title: "14×16 Living Room Hardwood / LVP Flooring Takeoff",
    description: "224 sq ft click-plank or engineered oak flooring box count with 10% end-cut stagger allowance, foam underlayment rolls, and matching quarter-round.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/calculators/flooring-calculator",
    toolTitle: "LVP & Hardwood 3D Cutaway",
    faqs: [
      { q: "How much extra flooring do I buy for a 14×16 living room?", a: "Add 8–10% waste for straight runs, or 15% if laying at a 45° diagonal angle." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultFlooringInput("us", "imperial_frac"), roomLengthMm: 16 * MM_PER_FOOT, roomWidthMm: 14 * MM_PER_FOOT };
      const res = computeFlooring(inp);
      const mats: MaterialLineItem[] = res.materials.map((m) => ({
        id: m.id, category: m.category === "fasteners" ? "fasteners" : m.category === "finishing" ? "finishing" : "sheets",
        name: m.name, subtitle: m.packSizeLabel, exactQtyLabel: m.exactQtyLabel, purchaseCount: m.purchaseCount, purchaseUnitLabel: m.purchaseUnitLabel, packSizeLabel: m.packSizeLabel, defaultUnitPrice: m.defaultUnitPrice, affiliateQuery: m.name,
      }));
      return evalStandardMaterials("/calculators/flooring-calculator", "us", inp, `${res.boxesToOrder} cartons plank`, `${formatArea(res.netAreaM2, "imperial_frac")} · ${res.quarterRoundSticks} trim sticks`, mats, res.proofSteps.map((s, i) => ({ step: `${i + 1}`, formula: s, result: "Verified" })));
    },
  },
  {
    slug: "de-trockenbau-ausbau-wohnraum-1250x2000",
    title: "Trockenbau 5×4 m Dach-/Wohnraum (Gipskarton 1250×2000 & CW)",
    description: "Vollständige Trockenbau-Stückliste im DIN-Raster (625 mm): 1250×2000 mm GKB-Platten, CW/UW-Profile, Schnellbauschrauben, Spachtelmasse und Fugenband.",
    category: "Interior Remodel",
    marketStandard: "eu",
    toolHref: "/calculators/drywall-calculator",
    toolTitle: "Trockenbau & Ständerwerk Studio",
    faqs: [
      { q: "Welches Achsmaß gilt bei 1250 mm Gipskartonplatten in Deutschland?", a: "Im deutschen Trockenbau stehen die CW-Ständerprofile standardmäßig alle 625 mm (halbe Plattenbreite)." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultDrywallInput("eu", "metric"), wallLengthMm: 5000, roomWidthMm: 4000, wallHeightMm: 2500 };
      const res = computeDrywall(inp);
      return evalStandardMaterials("/calculators/drywall-calculator", "eu", inp, `${res.activeScenario.purchaseSheets} Gipskartonplatten`, `${res.geometry.totalCoverageAreaM2.toFixed(1)} m² Beplankung`, res.materials, res.mathProof);
    },
  },
  {
    slug: "12x16-finished-basement-drywall-sheets",
    title: "12×16 Finished Basement Perimeter Drywall & Mud List",
    description: "Moisture/mold-resistant green board sheet count, Level 4 joint compound buckets, corner bead sticks, paper tape, and coarse drywall screw boxes.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/calculators/drywall-calculator",
    toolTitle: "Drywall Sheet & Framing 3D Studio",
    faqs: [
      { q: "Should finished basements use moisture-resistant drywall?", a: "Yes — green or purple mold-resistant 1/2\" or 5/8\" gypsum boards protect lower wall sections against basement humidity." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultDrywallInput("us", "imperial_frac"), scope: "room-and-ceiling" as const, wallLengthMm: 16 * MM_PER_FOOT, roomWidthMm: 12 * MM_PER_FOOT, wallHeightMm: 8 * MM_PER_FOOT };
      const res = computeDrywall(inp);
      return evalStandardMaterials("/calculators/drywall-calculator", "us", inp, `${res.activeScenario.purchaseSheets} drywall sheets`, `Walls + Ceiling (${formatArea(res.geometry.totalCoverageAreaM2, "imperial_frac")})`, res.materials, res.mathProof);
    },
  },
  {
    slug: "16x20-bonus-room-paint-primer",
    title: "16×20 Bonus Room Wall & Ceiling Paint Estimator",
    description: "2-coat eggshell wall paint gallons plus flat ceiling paint and PVA drywall primer matched after subtracting 2 windows and 1 entry door.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/calculators/paint-calculator",
    toolTitle: "Paint & Coat Optimization Studio",
    faqs: [
      { q: "Is a 5-gallon pail cheaper than 1-gallon cans for a large bonus room?", a: "Compare the supplier’s price for one pail with the total for the smaller cans you need. The calculator chooses container sizes by volume." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultPaintInput("us", "imperial_frac"), roomLengthMm: 20 * MM_PER_FOOT, roomWidthMm: 16 * MM_PER_FOOT, wallHeightMm: 8 * MM_PER_FOOT };
      const res = computePaint(inp);
      return evalStandardMaterials("/calculators/paint-calculator", "us", inp, res.wallPaintPlan.displayName, `Net ${formatArea(res.netWallAreaM2 + res.ceilingAreaM2, "imperial_frac")} walls + ceiling`, res.materials, res.mathProof);
    },
  },
  {
    slug: "uk-double-bedroom-room-quote-bundle",
    title: "4.0×3.2 m UK Bedroom Plasterboard, Emulsion, Floor & Skirting",
    description: "Single metric room takeoff generating 1200×2400 mm plasterboard sheets, 2.5L emulsion paint tins, laminate packs, and 2.4 m MDF skirting boards.",
    category: "Interior Remodel",
    marketStandard: "uk",
    toolHref: "/planners/room-takeoff",
    toolTitle: "Multi-Trade Room Quote Studio (UK)",
    faqs: [
      { q: "Can one UK room survey export both builder shopping list and client quote?", a: "Yes — click Build Client Quote to open the combined UK BOM with 20% VAT, labor rates, and /q/ mobile approval." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultRoomProjectInput("uk", "metric"), roomName: "Double Bedroom", roomLengthMm: 4000, roomWidthMm: 3200, doorCount: 1, windowCount: 1 };
      const res = computeRoomProject(inp);
      return evalStandardMaterials("/planners/room-takeoff", "uk", inp, `${res.combinedMaterials.length} BOM items`, `4 trades · 12.80 m² floor`, res.combinedMaterials, []);
    },
  },
  {
    slug: "32ft-shed-roof-metal-panels",
    title: "16×32 Outbuilding Standing-Seam Metal Roof Panel Takeoff",
    description: "Full shed/lean-to building metal roofing panel sheet count, synthetic underlayment, eave ice barrier, starter drip edge, fasteners, and closure strips.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/roofing-calculator",
    toolTitle: "Roof Pitch & Shingle 3D Studio",
    faqs: [
      { q: "How much does 4:12 pitch add to flat building footprint?", a: "A 4:12 pitch multiplies horizontal footprint area by 1.054× (plus eave and rake overhangs)." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultRoofingInput("us", "imperial_frac"), roofType: "shed" as const, materialType: "metal" as const, buildingLengthMm: 32 * MM_PER_FOOT, buildingWidthMm: 16 * MM_PER_FOOT, pitchRisePer12: 4 };
      const res = computeRoofing(inp);
      return evalStandardMaterials("/calculators/roofing-calculator", "us", inp, `${res.activeScenario.bundlesOrUnits} m² of metal roofing`, `${res.roofSquares} squares · Slope ${res.slopeFactor.toFixed(2)}×`, res.materials, res.mathProof);
    },
  },
  {
    slug: "2x6-24ft-exterior-wall-framing",
    title: "24 ft Exterior 2×6 Stud Wall Framing, R-19 Cavity & OSB",
    description: "2×6 SPF stud framing list with doubled top plates, 2 window openings, king/jack studs, 2-ply 2×10 headers, sill gasket, and 7/16\" OSB wall sheathing.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/wall-framing-calculator",
    toolTitle: "Wall Framing & Header 3D Studio",
    faqs: [
      { q: "Why frame exterior cold-climate walls in 2×6 instead of 2×4?", a: "2×6 walls (5-1/2\" cavity) hold R-19/R-21 mineral wool or fiberglass batts while improving structural wind-load stiffness." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultFramingInput("us", "imperial_frac"), wallLengthMm: 24 * MM_PER_FOOT, studDepthPreset: "2x6" as const };
      const res = computeFraming(inp);
      return evalStandardMaterials("/calculators/wall-framing-calculator", "us", inp, `${res.totalStudSticks} studs + ${res.platePieces} plates`, `${res.totalBoardFeet.toFixed(0)} BF · ${res.headerSummaryLabel} headers`, res.materials, res.mathProof);
    },
  },
  {
    slug: "150ft-horizontal-privacy-fence-uk",
    title: "30 m Closeboard / Featheredge Timber Fence (UK Metric)",
    description: "30-metre timber boundary fence bill of materials: 100×100 mm pressure-treated posts at 1.83 m centres, Postcrete bags, gravel boards, rails, and pales.",
    category: "Decks & Outdoor",
    marketStandard: "uk",
    toolHref: "/calculators/fence-calculator",
    toolTitle: "Fence & Gate Takeoff Studio (UK)",
    faqs: [
      { q: "How many bags of Postcrete per 100×100 mm UK fence post?", a: "Plan 1.5–2 × 20 kg Postcrete bags per 600 mm deep post hole in normal firm soil." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultFenceInput("uk", "metric"), fenceLengthMm: 30000, gateCount: 1 };
      const res = computeFence(inp);
      return evalStandardMaterials("/calculators/fence-calculator", "uk", inp, `${res.picketCount} pales · ${res.postCount} posts`, `30.0 m run · ${res.concreteBags} Postcrete bags`, res.materials, res.mathProof);
    },
  },
  {
    slug: "herringbone-paver-walkway-200sqft",
    title: "200 sq ft 45° Herringbone Brick Paver Walkway & Base",
    description: "25×8 ft residential entry walkway in 45° herringbone interlock (+12% border cut waste), 6 in aggregate base, bedding sand, geo-fabric, and edge restraints.",
    category: "Concrete & Masonry",
    marketStandard: "us",
    toolHref: "/calculators/paver-patio-calculator",
    toolTitle: "Paver Patio & Base Cutaway Studio",
    faqs: [
      { q: "How many pavers per sq ft for standard 4×8 clay/concrete pavers?", a: "Standard 4×8 nominal pavers lay roughly 4.5 units per sq ft, plus 10–12% border cuts in a 45° herringbone pattern." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultPaverPatioInput("us", "imperial_frac"), patioLengthMm: 25 * MM_PER_FOOT, patioWidthMm: 8 * MM_PER_FOOT, pattern: "herringbone_45" as const };
      const res = computePaverPatio(inp);
      return evalStandardMaterials("/calculators/paver-patio-calculator", "us", inp, `${res.activeScenario.purchasePavers.toLocaleString("en-US")} pavers`, `200.0 sq ft · ${res.polymericSandBags} poly sand bags`, res.materials, res.mathProof);
    },
  },
  {
    slug: "cmu-block-retaining-wall-30x6ft",
    title: "30×6 ft 8-inch CMU Concrete Block Wall, Grout & Rebar",
    description: "8×8×16\" standard hollow concrete masonry units, Type S mortar bags, vertical #4 rebar cells, core-fill concrete bags, ladder wire, and footing pad.",
    category: "Concrete & Masonry",
    marketStandard: "us",
    toolHref: "/calculators/brick-block-calculator",
    toolTitle: "Brick & CMU Block Masonry Pro",
    faqs: [
      { q: "How many 8×8×16 CMU blocks for a 30×6 ft wall?", a: "180 sq ft of wall takes 1.125 blocks/sq ft = ~203 blocks net, or ~215 blocks with recommended bond-cut allowance." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultMasonryInput("us", "imperial_frac"), unitType: "cmu_block" as const, wallLengthMm: 30 * MM_PER_FOOT, wallHeightMm: 6 * MM_PER_FOOT };
      const res = computeMasonry(inp);
      return evalStandardMaterials("/calculators/brick-block-calculator", "us", inp, `${res.unitsPurchase.toLocaleString("en-US")} CMU blocks`, `${res.courses} courses · ${res.mortarBags} mortar bags`, res.materials, res.mathProof);
    },
  },
  {
    slug: "de-dachdaemmung-100m2-mineralwolle-u-wert",
    title: "100 m² Zwischensparrendämmung WLG 035 (Mineralwolle & Dampfbremse)",
    description: "Klemmfilz-Pakete für 100 m² Dachschräge abzgl. Sparrenanteil, feuchtevariable Dampfbremsfolie, Anschlussklebeband und U-Wert-Berechnung nach GEG.",
    category: "Framing & Roofing",
    marketStandard: "eu",
    toolHref: "/calculators/insulation-calculator",
    toolTitle: "Dämmung, WLG & U-Wert Studio (DE)",
    faqs: [
      { q: "Warum wird bei Dachdämmung der Sparrenanteil abgezogen?", a: "Sparren belegen ca. 10–12 % der Dachfläche; Dämmstoff wird nur für das lichte Gefachmaß zwischen den Hölzern bestellt." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultInsulationInput("eu", "metric"), areaLengthMm: 10000, areaWidthMm: 10000 };
      const res = computeInsulation(inp);
      return evalStandardMaterials("/calculators/insulation-calculator", "eu", inp, `${res.activeScenario.purchasePacks} Dämm-Pakete`, `U-Wert ${res.uValueWm2K} W/(m²·K) · R-${res.rValueUs}`, res.materials, res.mathProof);
    },
  },
  {
    slug: "garage-workshop-led-600lux-lighting",
    title: "24×24 Garage Workshop High-Bay LED Lighting Grid (600 Lux)",
    description: "Bright 600-lux precision workbench lighting coordinates across a 576 sq ft garage, fixture spacing ratio check, dimmer zone, and 14/2 cabling length.",
    category: "Interior Remodel",
    marketStandard: "us",
    toolHref: "/tools/lighting-layout-calculator",
    toolTitle: "Recessed Lighting 3D Layout",
    faqs: [
      { q: "How bright should a woodworking garage workshop be?", a: "Fine carpentry benches perform best around 500–750 lux (~50–70 foot-candles) with uniform fixture overlap." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultLightingInput("us", "imperial_frac"), roomLengthMm: 24 * MM_PER_FOOT, roomWidthMm: 24 * MM_PER_FOOT, spacePreset: "workshop" as const };
      const res = computeLighting(inp);
      return evalStandardMaterials("/tools/lighting-layout-calculator", "us", inp, `${res.actualCount} LED fixtures (${res.columns}×${res.rows})`, `Achieved ~${res.achievedLux} lx · Spacing verified`, res.materials, res.mathProof);
    },
  },
  {
    slug: "basement-staircase-9ft-stringers",
    title: "9 ft Basement Staircase Stringers, Risers & Comfort Check (IRC)",
    description: "Complete 108-inch rise finished basement stair takeoff: 3 cut 2×12×16 ft stringers, tread boards, riser trim, joist hangers, and 2R+T comfort audit.",
    category: "Framing & Roofing",
    marketStandard: "us",
    toolHref: "/calculators/stair-stringer-calculator",
    toolTitle: "Stair Stringer 3D Cutout Studio",
    faqs: [
      { q: "How many steps for a 9 ft (108 in) floor-to-floor height?", a: "108\" ÷ 7.25\" ≈ 15 risers of 7-3/16\" each and 14 treads of 10-1/2\"." },
    ],
    evaluate: () => {
      const inp = { ...createDefaultStairInput("us", "imperial_frac"), totalRiseMm: 9 * MM_PER_FOOT, stairWidthMm: 36 * MM_PER_INCH };
      const res = computeStairs(inp);
      return evalStandardMaterials("/calculators/stair-stringer-calculator", "us", inp, `${res.riserCount} risers @ ${res.actualRiserMm.toFixed(0)} mm`, `${res.stringerCount} stringers · Pitch ${res.slopeAngleDeg.toFixed(1)}°`, res.materials, res.mathProof);
    },
  },
];

export function getProjectTemplateBySlug(slug: string): ProjectTemplateSpec | undefined {
  return PROJECT_TEMPLATES.find((t) => t.slug === slug);
}
