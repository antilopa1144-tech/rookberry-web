import type { MarketStandard } from "../types/region";

export interface StarterAssemblyLine {
  sourceTool: string;
  room: string;
  name: string;
  category: string;
  quantity: number;
  unitLabel: string;
  packSummary?: string;
}

export interface StarterAssembly {
  id: string;
  name: string;
  description: string;
  items: StarterAssemblyLine[];
}

export function getStarterAssemblies(market: MarketStandard): StarterAssembly[] {
  if (market === "uk") {
    return [
      {
        id: "starter-uk-bathroom",
        name: "Bathroom Tile & Moisture Kit",
        description: "9 m² bathroom floor/wall porcelain + C2 adhesive + grout + moisture board",
        items: [
          { sourceTool: "tile", room: "Bathroom", name: "Porcelain Floor & Wall Tile (1.44 m² box)", category: "Tile", quantity: 8, unitLabel: "boxes", packSummary: "11.52 m² incl. 12% cuts" },
          { sourceTool: "tile", room: "Bathroom", name: "Flexible C2 Tile Adhesive (20 kg bag)", category: "Tile Adhesive", quantity: 3, unitLabel: "bags" },
          { sourceTool: "tile", room: "Bathroom", name: "Cementitious Grout (5 kg bag)", category: "Grout", quantity: 2, unitLabel: "bags" },
          { sourceTool: "drywall", room: "Bathroom", name: "Moisture-Resistant Plasterboard 1200×2400×12.5 mm", category: "Drywall", quantity: 6, unitLabel: "boards" },
          { sourceTool: "paint", room: "Bathroom", name: "Bathroom Anti-Condensation Paint (5 L tub)", category: "Paint", quantity: 1, unitLabel: "tub" },
        ],
      },
      {
        id: "starter-uk-repaint",
        name: "Bedroom Repaint & Skirting Kit",
        description: "4×3.6 m room matte emulsion, undercoat, and MDF skirting boards",
        items: [
          { sourceTool: "paint", room: "Bedroom", name: "Matte Vinyl Emulsion Wall Paint (5 L tub)", category: "Paint", quantity: 2, unitLabel: "tubs", packSummary: "2 coats + cutting in" },
          { sourceTool: "paint", room: "Bedroom", name: "Plaster Sealer & Primer (5 L tub)", category: "Primer", quantity: 1, unitLabel: "tub" },
          { sourceTool: "baseboard", room: "Bedroom", name: "Primed MDF Skirting 119×18 mm (2.4 m length)", category: "Trim", quantity: 7, unitLabel: "lengths", packSummary: "16.8 m incl. mitre cuts" },
          { sourceTool: "baseboard", room: "Bedroom", name: "Decorator's Caulk Tube (380 ml)", category: "Sundries", quantity: 3, unitLabel: "tubes" },
        ],
      },
      {
        id: "starter-uk-patio",
        name: "20 m² Concrete Patio Slab Kit",
        description: "100 mm C25 concrete slab, A142 mesh, Type 1 MOT sub-base & shuttering",
        items: [
          { sourceTool: "concrete", room: "Patio", name: "Ready-Mix C25 Concrete Volume", category: "Concrete", quantity: 2.2, unitLabel: "m³", packSummary: "2.0 m³ net + 10% waste" },
          { sourceTool: "concrete", room: "Patio", name: "A142 Steel Reinforcing Mesh Sheet (2.4×1.2 m)", category: "Steel Mesh", quantity: 8, unitLabel: "sheets" },
          { sourceTool: "concrete", room: "Patio", name: "MOT Type 1 Crushed Hardcore Sub-Base", category: "Aggregate", quantity: 4, unitLabel: "bulk bags" },
          { sourceTool: "framing", room: "Patio", name: "C24 Formwork Timber 47×100 mm (3.6 m)", category: "Timber", quantity: 6, unitLabel: "lengths" },
        ],
      },
      {
        id: "starter-uk-partition",
        name: "4 m Stud Partition Wall Kit",
        description: "C16 CLS studs at 400 mm centres, 12.5 mm board, tape & jointing",
        items: [
          { sourceTool: "framing", room: "Partition", name: "CLS Studwork Timber 38×89 mm (2.4 m)", category: "Timber", quantity: 14, unitLabel: "lengths" },
          { sourceTool: "drywall", room: "Partition", name: "Tapered-Edge Plasterboard 1200×2400×12.5 mm", category: "Drywall", quantity: 8, unitLabel: "boards" },
          { sourceTool: "drywall", room: "Partition", name: "Readymix Joint Compound (15 kg tub)", category: "Compound", quantity: 1, unitLabel: "tub" },
          { sourceTool: "drywall", room: "Partition", name: "Coarse Drywall Screws 38 mm (1000 box)", category: "Fasteners", quantity: 1, unitLabel: "box" },
        ],
      },
    ];
  }

  if (market === "eu") {
    return [
      {
        id: "starter-eu-bathroom",
        name: "Bathroom Tile & Moisture Kit",
        description: "9 m² Feinsteinzeug tile, C2TE adhesive, grout & GKBI green board",
        items: [
          { sourceTool: "tile", room: "Bathroom", name: "Feinsteinzeug Porcelain Tile (1.44 m² Pack)", category: "Tile", quantity: 8, unitLabel: "packs", packSummary: "11.52 m² incl. cuts" },
          { sourceTool: "tile", room: "Bathroom", name: "C2TE Flex Tile Adhesive (25 kg sack)", category: "Tile Adhesive", quantity: 3, unitLabel: "sacks" },
          { sourceTool: "tile", room: "Bathroom", name: "Flexible Mineral Grout (5 kg bag)", category: "Grout", quantity: 2, unitLabel: "bags" },
          { sourceTool: "drywall", room: "Bathroom", name: "GKBI Impregnated Board 1250×2000×12.5 mm", category: "Drywall", quantity: 8, unitLabel: "boards" },
          { sourceTool: "paint", room: "Bathroom", name: "Silicate Bath & Kitchen Wall Paint (5 L)", category: "Paint", quantity: 1, unitLabel: "bucket" },
        ],
      },
      {
        id: "starter-eu-repaint",
        name: "Bedroom Repaint & Baseboard Kit",
        description: "15 m² room dispersion paint, deep primer & 2.5 m skirting profiles",
        items: [
          { sourceTool: "paint", room: "Bedroom", name: "Interior Dispersion Paint Class 1 (10 L bucket)", category: "Paint", quantity: 1, unitLabel: "bucket", packSummary: "2 coats coverage" },
          { sourceTool: "paint", room: "Bedroom", name: "Deep Penetrating Acrylic Primer (5 L)", category: "Primer", quantity: 1, unitLabel: "can" },
          { sourceTool: "baseboard", room: "Bedroom", name: "White MDF Skirting Profile 80×16 mm (2.5 m)", category: "Trim", quantity: 7, unitLabel: "bars", packSummary: "17.5 m incl. waste" },
          { sourceTool: "baseboard", room: "Bedroom", name: "Acrylic Gap Sealant Cartridge (310 ml)", category: "Sundries", quantity: 3, unitLabel: "tubes" },
        ],
      },
      {
        id: "starter-eu-patio",
        name: "20 m² Concrete Patio Slab Kit",
        description: "120 mm C25/30 slab, Q188A rebar mat, crushed gravel base & formwork",
        items: [
          { sourceTool: "concrete", room: "Terrace", name: "Ready-Mix C25/30 Concrete", category: "Concrete", quantity: 2.6, unitLabel: "m³", packSummary: "2.4 m³ + 8% tolerance" },
          { sourceTool: "concrete", room: "Terrace", name: "Q188A Steel Rebar Mesh Mat (2.15×5.0 m)", category: "Steel Mesh", quantity: 3, unitLabel: "mats" },
          { sourceTool: "concrete", room: "Terrace", name: "Crushed Gravel Frost Base 0/32 (1000 kg)", category: "Aggregate", quantity: 4, unitLabel: "big bags" },
          { sourceTool: "framing", room: "Terrace", name: "Formwork Spruce Plank 40×140 mm (4.0 m)", category: "Timber", quantity: 5, unitLabel: "planks" },
        ],
      },
      {
        id: "starter-eu-partition",
        name: "4 m CW/UW Partition Wall Kit",
        description: "CW50/UW50 metal profiles at 625 mm centres, GKB 12.5 mm & filler",
        items: [
          { sourceTool: "framing", room: "Partition", name: "CW50 Steel Stud Profile (2.6 m)", category: "Metal Studs", quantity: 9, unitLabel: "bars" },
          { sourceTool: "framing", room: "Partition", name: "UW50 Track Profile (4.0 m)", category: "Metal Track", quantity: 2, unitLabel: "bars" },
          { sourceTool: "drywall", room: "Partition", name: "GKB Drywall Sheet 1250×2000×12.5 mm", category: "Drywall", quantity: 9, unitLabel: "boards" },
          { sourceTool: "drywall", room: "Partition", name: "Gypsum Joint Filler Compound (25 kg)", category: "Compound", quantity: 1, unitLabel: "sack" },
        ],
      },
    ];
  }

  return [
    {
      id: "starter-us-bathroom",
      name: "Bathroom Remodel Kit (8×10 ft)",
      description: "Porcelain floor/wall tile, thinset, grout, moisture-resistant drywall & primer",
      items: [
        { sourceTool: "tile", room: "Bathroom", name: "Porcelain Tile Carton (15 sq ft box)", category: "Tile", quantity: 7, unitLabel: "boxes", packSummary: "105 sq ft incl. 12% cuts" },
        { sourceTool: "tile", room: "Bathroom", name: "Polymer-Modified Thinset Mortar (50 lb bag)", category: "Thinset", quantity: 3, unitLabel: "bags" },
        { sourceTool: "tile", room: "Bathroom", name: "Sanded / High-Performance Grout (25 lb bag)", category: "Grout", quantity: 2, unitLabel: "bags" },
        { sourceTool: "drywall", room: "Bathroom", name: "Moisture-Resistant Greenboard 4×8 ft (1/2\")", category: "Drywall", quantity: 6, unitLabel: "sheets" },
        { sourceTool: "paint", room: "Bathroom", name: "Bath & Kitchen Satin Interior Paint (1 gal)", category: "Paint", quantity: 2, unitLabel: "gallons" },
      ],
    },
    {
      id: "starter-us-repaint",
      name: "Bedroom Repaint & Baseboard Kit",
      description: "12×12 ft room 2-coat paint, PVA primer, 8 ft MDF baseboard & caulk",
      items: [
        { sourceTool: "paint", room: "Bedroom", name: "Eggshell Interior Wall Paint (1 gal can)", category: "Paint", quantity: 2, unitLabel: "gallons", packSummary: "2 coats + trim cut-in" },
        { sourceTool: "paint", room: "Bedroom", name: "Drywall Primer & Sealer (1 gal can)", category: "Primer", quantity: 1, unitLabel: "gallon" },
        { sourceTool: "baseboard", room: "Bedroom", name: "Primed MDF Baseboard 3-1/4\" (8 ft stick)", category: "Trim", quantity: 7, unitLabel: "pieces", packSummary: "56 ft incl. mitre allowance" },
        { sourceTool: "baseboard", room: "Bedroom", name: "Painter's Siliconized Acrylic Caulk (10 oz)", category: "Sundries", quantity: 3, unitLabel: "tubes" },
      ],
    },
    {
      id: "starter-us-patio",
      name: "200 sq ft Concrete Patio Slab Kit",
      description: "4-inch 4,000 PSI concrete, remesh sheets, gravel base & 2×6 form boards",
      items: [
        { sourceTool: "concrete", room: "Patio", name: "Ready-Mix 4,000 PSI Concrete Volume", category: "Concrete", quantity: 2.75, unitLabel: "cu yd", packSummary: "2.47 cu yd net + 10% waste" },
        { sourceTool: "concrete", room: "Patio", name: "6×6 W1.4 Welded Wire Remesh Sheet (42×84\")", category: "Steel Mesh", quantity: 9, unitLabel: "sheets" },
        { sourceTool: "concrete", room: "Patio", name: "3/4\" Crushed Gravel Sub-Base (ton)", category: "Aggregate", quantity: 3, unitLabel: "tons" },
        { sourceTool: "framing", room: "Patio", name: "SPF 2×6 Form Board (12 ft)", category: "Lumber", quantity: 6, unitLabel: "boards" },
      ],
    },
    {
      id: "starter-us-partition",
      name: "13 ft Interior Partition Wall Kit",
      description: "2×4 studs at 16\" OC, 1/2\" gypsum 4×8 sheets, compound, tape & screws",
      items: [
        { sourceTool: "framing", room: "Partition", name: "KD SPF 2×4×8 ft Wall Stud", category: "Lumber", quantity: 14, unitLabel: "studs" },
        { sourceTool: "drywall", room: "Partition", name: "Standard Gypsum Board 4×8 ft (1/2\")", category: "Drywall", quantity: 8, unitLabel: "sheets" },
        { sourceTool: "drywall", room: "Partition", name: "All-Purpose Joint Compound (4.5 gal bucket)", category: "Compound", quantity: 1, unitLabel: "bucket" },
        { sourceTool: "drywall", room: "Partition", name: "Coarse Drywall Screws 1-1/4\" (5 lb box)", category: "Fasteners", quantity: 1, unitLabel: "box" },
      ],
    },
  ];
}
