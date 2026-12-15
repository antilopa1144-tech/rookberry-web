export interface ToolCatalogEntry {
  id: string;
  href: string;
  category: "planners" | "structural" | "interior" | "exterior";
  title: string;
  shortDesc: string;
  badge: string;
  keywords: string[];
}

export const TOOL_CATALOG: ToolCatalogEntry[] = [
  {
    id: "ai-takeoff",
    href: "/tools/ai-takeoff",
    category: "planners",
    title: "AI Project Takeoff Brief",
    shortDesc: "Describe your remodel in plain English to generate a multi-trade BOM and pre-filled tool links.",
    badge: "AI + Instant",
    keywords: ["ai", "takeoff", "assistant", "estimator", "brief", "multi-trade", "project", "bom", "remodel"],
  },
  {
    id: "room-3d",
    href: "/planners/room-3d",
    category: "planners",
    title: "3D Room & Bathroom Planner",
    shortDesc: "Orbit your room in 3D, cut doors and windows, and calculate tile, LVP, paint, and trim.",
    badge: "Three.js 3D",
    keywords: ["3d", "room", "bathroom", "planner", "lvp", "hardwood", "baseboard", "skirting"],
  },
  {
    id: "cut-list",
    href: "/tools/cut-list-optimizer",
    category: "planners",
    title: "Linear Cut List Optimizer",
    shortDesc: "1D bin-packing for lumber, trim, and profiles with kerf deduction and reusable offcuts.",
    badge: "1D Cut Map",
    keywords: ["cut", "list", "lumber", "kerf", "2x4", "baseboard", "skirting", "molding", "linear"],
  },
  {
    id: "board-foot",
    href: "/calculators/board-foot-calculator",
    category: "planners",
    title: "Board Foot Calculator",
    shortDesc: "Tally mixed lumber sizes, compare waste allowances and price a whole-board order.",
    badge: "Lumber Cost",
    keywords: ["board feet", "board foot", "bf", "lumber", "timber", "wood", "hardwood", "volume"],
  },
  {
    id: "sheet-cut",
    href: "/tools/sheet-cut-optimizer",
    category: "planners",
    title: "2D Plywood & Sheet Cut Optimizer",
    shortDesc: "2D guillotine panel nesting for 4×8 plywood, OSB, MDF, and birch sheets with grain lock and kerf.",
    badge: "2D Sheet Map",
    keywords: ["plywood", "sheet", "panel", "osb", "mdf", "cut list", "2d", "cabinet", "4x8", "woodworking", "nesting"],
  },
  {
    id: "drywall",
    href: "/calculators/drywall-calculator",
    category: "interior",
    title: "Drywall & Plasterboard Studio",
    shortDesc: "2D sheet elevation, horizontal vs. vertical comparison, studs, screws, mud, tape, and primer.",
    badge: "2D Sheet Layout",
    keywords: ["drywall", "sheetrock", "plasterboard", "gyprock", "gypsum", "mud", "joint compound", "4x8", "studs"],
  },
  {
    id: "framing",
    href: "/calculators/wall-framing-calculator",
    category: "structural",
    title: "Wall Framing & Board Feet",
    shortDesc: "2D stud elevation with king/jack/cripples, headers, plates, OSB sheathing, and board feet.",
    badge: "2D Framing",
    keywords: ["framing", "stud", "2x4", "2x6", "board feet", "header", "king stud", "osb", "sheathing", "16 oc"],
  },
  {
    id: "concrete",
    href: "/calculators/concrete-calculator",
    category: "structural",
    title: "Concrete Slab, Piers & Bags",
    shortDesc: "Ready-mix yd³/m³ and 40/60/80 lb or 25 kg bags for slabs, footings, Sonotubes, and steps.",
    badge: "Ready-Mix & Bags",
    keywords: ["concrete", "cement", "quikrete", "sakrete", "sonotube", "slab", "footing", "rebar", "cubic yard"],
  },
  {
    id: "deck",
    href: "/calculators/deck-calculator",
    category: "exterior",
    title: "Deck Board & Framing Studio",
    shortDesc: "2D deck plan with joist overlay, offcut reuse across courses, hangers, piers, and fasteners.",
    badge: "2D Deck + Joists",
    keywords: ["deck", "decking", "composite", "trex", "joist", "hanger", "terrace", "5/4x6"],
  },
  {
    id: "tile",
    href: "/calculators/tile-calculator",
    category: "interior",
    title: "Tile & Flooring Layout Studio",
    shortDesc: "Straight, 1/2 brick, 1/3 plank, and 45° diagonal layouts with sliver checks, thinset, and grout.",
    badge: "2D + 3D Tilt",
    keywords: ["tile", "porcelain", "ceramic", "subway", "grout", "thinset", "adhesive", "flooring", "diagonal"],
  },
  {
    id: "stairs",
    href: "/calculators/stair-stringer-calculator",
    category: "structural",
    title: "Stair Stringer Blueprint Studio",
    shortDesc: "Notched stringer blueprint with US IRC / UK Part K / EU DIN 18065 code checks and throat depth.",
    badge: "Code Check",
    keywords: ["stair", "stringer", "riser", "tread", "irc", "part k", "steps", "2x12", "throat"],
  },
  {
    id: "roofing",
    href: "/calculators/roofing-calculator",
    category: "exterior",
    title: "Roofing Pitch & Squares",
    shortDesc: "Sloped roof area, US squares, shingle bundles, standing seam metal, underlayment, and ridge cap.",
    badge: "Pitch Profile",
    keywords: ["roof", "roofing", "shingles", "squares", "pitch", "gable", "hip", "underlayment", "metal"],
  },
  {
    id: "landscape",
    href: "/calculators/mulch-gravel-calculator",
    category: "exterior",
    title: "Mulch, Gravel & Topsoil",
    shortDesc: "Multi-bed rectangular & tree-ring volume calculator with tons weight, bag counts, and weed fabric.",
    badge: "Bulk & Bags",
    keywords: ["mulch", "gravel", "topsoil", "dirt", "stone", "sand", "compost", "cubic yard", "landscape"],
  },
  {
    id: "paint",
    href: "/calculators/paint-calculator",
    category: "interior",
    title: "Paint & Primer Studio",
    shortDesc: "Optimal qt/gal/5-gal or litre container mixes for walls, ceilings, accent walls, and texture.",
    badge: "Smart Tins",
    keywords: ["paint", "primer", "gallon", "quart", "coats", "wall", "ceiling", "roller", "emulsion"],
  },
  {
    id: "fence",
    href: "/calculators/fence-calculator",
    category: "exterior",
    title: "Fence Post, Picket & Concrete",
    shortDesc: "Multi-run privacy, spaced picket, shadowbox, and post-and-rail fences with gate hardware.",
    badge: "2D Fence Elevation",
    keywords: ["fence", "picket", "privacy", "shadowbox", "post", "concrete", "gate", "4x4"],
  },
  {
    id: "lighting",
    href: "/tools/lighting-layout-calculator",
    category: "planners",
    title: "Recessed Lighting Layout",
    shortDesc: "Photometric lux/foot-candle sizing, beam overlap circles, and exact X/Y ceiling coordinates.",
    badge: "Ceiling RCP",
    keywords: ["lighting", "recessed", "downlight", "can light", "wafer", "lux", "lumens", "ceiling", "romex"],
  },
  {
    id: "wire-gauge",
    href: "/calculators/wire-gauge-calculator",
    category: "structural",
    title: "Wire Gauge & Voltage Drop",
    shortDesc: "NEC AWG & IEC mm² conductor sizing for 120V/240V/230V/400V circuits with breaker and coil counts.",
    badge: "NEC / IEC",
    keywords: ["wire", "gauge", "awg", "voltage drop", "ampacity", "breaker", "nec", "iec", "copper", "ev charger"],
  },
  {
    id: "insulation",
    href: "/calculators/insulation-calculator",
    category: "interior",
    title: "Insulation R-Value & Batts",
    shortDesc: "R-value to RSI/U-value conversion, cavity framing deduction, batts, blown cellulose, and vapor barrier.",
    badge: "R-Value / U",
    keywords: ["insulation", "r-value", "u-value", "batts", "blown", "cellulose", "fiberglass", "mineral wool", "attic", "vapor barrier"],
  },
  {
    id: "paver-patio",
    href: "/calculators/paver-patio-calculator",
    category: "exterior",
    title: "Paver Patio, Base & Edging",
    shortDesc: "Running-bond & 45° herringbone brick counts, compacted gravel base, bedding & polymeric sand.",
    badge: "2D Paver Bond",
    keywords: ["paver", "patio", "herringbone", "brick", "hardscape", "polymeric sand", "gravel base", "block paving"],
  },
  {
    id: "hvac",
    href: "/calculators/hvac-btu-calculator",
    category: "interior",
    title: "HVAC BTU & Mini-Split Sizing",
    shortDesc: "Room thermal cooling load (BTU/h, Tons & kW) with climate, ceiling, solar, and breaker sizing.",
    badge: "BTU / kW",
    keywords: ["hvac", "btu", "mini-split", "air conditioner", "heat pump", "tonnage", "kw", "cooling load"],
  },
  {
    id: "siding",
    href: "/calculators/siding-calculator",
    category: "exterior",
    title: "Siding, Cladding & Trim Studio",
    shortDesc: "2D facade & gable takeoff for vinyl squares, fiber cement planks, timber cladding, wrap, and trim.",
    badge: "Facade + Gables",
    keywords: ["siding", "cladding", "vinyl", "hardieplank", "fiber cement", "housewrap", "gable", "j-channel", "facade"],
  },
  {
    id: "baseboard-trim",
    href: "/calculators/baseboard-trim-calculator",
    category: "interior",
    title: "Baseboard, Crown & Trim Studio",
    shortDesc: "Rectangular & L-shaped perimeter trim calculator with corner miters, casing, caulk, and 1D cut list.",
    badge: "Trim + Cut List",
    keywords: ["baseboard", "skirting", "crown", "molding", "trim", "casing", "miter", "coving", "sockelleiste"],
  },
];

export type HubLocale = "de" | "es" | "pl";

export interface LocalizedHubContent {
  lang: HubLocale;
  nativeName: string;
  path: string;
  metaTitle: string;
  metaDescription: string;
  heroTitle: string;
  heroSubtitle: string;
  metricBadge: string;
  openToolCta: string;
  toolsHeading: string;
  toolSummaries: Record<string, { title: string; desc: string }>;
  faqHeading: string;
  faqs: Array<{ q: string; a: string }>;
}

export const HUB_TRANSLATIONS: Record<HubLocale, LocalizedHubContent> = {
  de: {
    lang: "de",
    nativeName: "Deutsch",
    path: "/de",
    metaTitle: "Bau- & Zuschnitt-Kalkulatoren (Metrisch DIN / EU)",
    metaDescription:
      "Visuelle Baukalkulatoren für Deutschland & Europa: 1D-Zuschnittoptimierer, Trockenbau (1250×2000), Beton, Terrasse, Fliesen, Treppen, Dach, Zaun und 3D-Raumplaner.",
    heroTitle: "Visuelle Baukalkulatoren & Schnittpläne für Europa (Metrisch)",
    heroSubtitle:
      "Berechne exakte Mengen, optimiere Verschnitt mit Sägeblattbreite (mm) und erstelle komplette Einkaufslisten für OBI, Hornbach oder Bauhaus — ohne Anmeldung, inkl. A4-PDF-Export. Hinweis: Die Rechner-Oberfläche startet auf Englisch mit voreingestellten EU-Metrik-Standards (mm / EUR / A4).",
    metricBadge: "EU-Metrik Standard · DIN & mm · A4 PDF",
    openToolCta: "Studio öffnen",
    toolsHeading: "Alle 22 interaktiven Bau-Studios (EU-Metrik voreingestellt)",
    toolSummaries: {
      "ai-takeoff": { title: "KI-Projektkalkulator (AI Takeoff)", desc: "Projektbeschreibung eingeben und sofort komplette Stücklisten über mehrere Gewerke erhalten." },
      "board-foot": { title: "Schnittholz-Volumen & Board-Foot-Rechner", desc: "Holzvolumen aus gemischten Brettmaßen (mm oder Zoll), Verschnittzuschlag und Gesamtpreis berechnen." },
      "room-3d": { title: "3D-Raum- & Badplaner", desc: "Raum in 3D drehen, Türen/Fenster setzen und Fliesen, Vinyl, Farbe sowie Sockelleisten berechnen." },
      "cut-list": { title: "1D-Zuschnittoptimierer", desc: "Latten, KVH-Balken, Profile und Sockelleisten verlustarm auf Standardlängen aufteilen." },
      "sheet-cut": { title: "2D-Plattenzuschnitt (Sperrholz / OSB / MDF)", desc: "2D-Zuschnittplan für 2500×1250 & 2440×1220 Platten mit Sägeblattbreite und Maserrichtung." },
      drywall: { title: "Trockenbau & Gipskarton", desc: "1250×2000 / 1200×2500 mm Platten, CW/UW-Profile (625/600 mm), Spachtelmasse und Schrauben." },
      framing: { title: "Holzständerwand-Planer", desc: "Ständerwerk im 600-mm-Raster inkl. Tür-/Fensterstürzen, Schwellen und OSB-Beplankung." },
      concrete: { title: "Beton, Streifenfundament & Säcke", desc: "Transportbeton (m³) oder 25/40-kg-Säcke für Bodenplatten, Punktfundamente und Treppen." },
      deck: { title: "Terrassendielen & Unterkonstruktion", desc: "2D-Verlegeplan mit Resteverwertung, Balkenabstand (400/300 mm) und Befestigung." },
      tile: { title: "Fliesen-Verlegeplaner", desc: "Gerade, Halbverband, 1/3-Versatz oder 45° diagonal inkl. Fliesenkleber und Fugenmörtel." },
      stairs: { title: "Treppenwangen-Rechner (DIN 18065)", desc: "Steigung, Auftritt, Restquerschnitt der Wange und normgerechte Prüfung." },
      roofing: { title: "Dachneigung & Dacheindeckung", desc: "Dachfläche über Neigungsfaktor, Ziegel, Stehfalzblech, Unterspannbahn und First." },
      landscape: { title: "Rindenmulch, Schotter & Mutterboden", desc: "Mehrere Beete & Baumscheiben in m³, Tonnengewicht und 50-L-Säcken berechnen." },
      paint: { title: "Wandfarbe & Grundierung", desc: "Exakte Gebindekombination (1 L / 2,5 L / 5 L / 10 L) für Wände und Decken." },
      fence: { title: "Zaunbau-Kalkulator", desc: "Pfosten, Einschlag-/Betonfundamente (20 kg), Riegel, Latten und Torbeschläge." },
      lighting: { title: "Einbaustrahler-Lichtplanung", desc: "Lux-Berechnung, Abstrahlkegel und exakte X/Y-Deckenkoordinaten." },
      "wire-gauge": { title: "Kabelquerschnitt & Spannungsfall", desc: "IEC-Leitungsquerschnitt (mm²), Sicherungswert und Spannungsabfall für 230V/400V." },
      insulation: { title: "Dämmung, WLG & U-Wert", desc: "Mineralwolle, Einblasdämmung, Dampfbremse und präzise U-Wert/R-Wert-Umrechnung." },
      "paver-patio": { title: "Pflasterfläche & Unterbau", desc: "Pflastersteine im Fischgrät- oder Läuferverband inkl. Schottertragschicht, Splitt und Quarzsand." },
      hvac: { title: "Klimaanlage & Wärmepumpe (kW / BTU)", desc: "Kühllastberechnung nach Raumgröße, Klima, Fenstern und Ausrichtung inkl. Absicherung." },
      siding: { title: "Fassadenverkleidung & Stülpschalung", desc: "Fassade + Giebel inkl. Holz-/Faserzementschalung, Fassadenbahn, Starter und Eckprofilen." },
      "baseboard-trim": { title: "Sockelleisten, Stuck & Zuschnittplan", desc: "Umfang inkl. Türabzug, L-Raum-Gehrungen, Acryl und optimierter 1D-Zuschnittliste." },
    },
    faqHeading: "Häufige Fragen (Deutschland & EU)",
    faqs: [
      {
        q: "Sind die Standardmaße auf Deutschland und Europa abgestimmt?",
        a: "Ja. Jeder Link unten öffnet das Studio direkt mit ?region=eu — inklusive 1250×2000 mm Gipskarton, 625/600 mm Ständerabstand, 25-kg-Säcken und A4-PDF-Export.",
      },
      {
        q: "Werden meine Materiallisten gespeichert?",
        a: "Alle Projekte lassen sich lokal in der Projekt-Stückliste (IndexedDB im Browser) speichern und als CSV oder A4-PDF herunterladen.",
      },
    ],
  },
  es: {
    lang: "es",
    nativeName: "Español",
    path: "/es",
    metaTitle: "Calculadoras Visuales de Construcción y Despiece (Métrico)",
    metaDescription:
      "Calculadoras de obra y bricolaje en sistema métrico: optimizador de cortes, pladur, hormigón, tarima exterior, azulejos, escaleras, tejados, pintura y planificador 3D.",
    heroTitle: "Calculadoras visuales de obra y planos de corte (Sistema Métrico)",
    heroSubtitle:
      "Calcula materiales exactos con margen de desperdicio, optimiza cortes en milímetros y exporta tu lista de compra para Leroy Merlin, Bricomart u Obramat en PDF A4. Nota: la interfaz de los estudios se abre en inglés con medidas métricas europeas (mm / EUR / A4).",
    metricBadge: "Estándar Métrico EU · mm / m² / m³ · PDF A4",
    openToolCta: "Abrir estudio",
    toolsHeading: "Los 22 estudios interactivos (preconfigurados en métrico)",
    toolSummaries: {
      "ai-takeoff": { title: "Presupuesto IA por Descripción", desc: "Describe tu reforma y obtén al instante mediciones combinadas y enlaces preconfigurados." },
      "board-foot": { title: "Volumen de Madera y Pies Tablares", desc: "Calcula volumen de madera de varias escuadrías, tablas de reserva y coste total." },
      "room-3d": { title: "Planificador 3D de Habitaciones y Baños", desc: "Visualiza en 3D, añade puertas/ventanas y calcula suelo, pintura o alicatado." },
      "cut-list": { title: "Optimizador de Corte Lineal", desc: "Optimiza listones, perfiles y rodapiés descontando el grosor de disco." },
      "sheet-cut": { title: "Optimizador 2D de Tableros (MDF / OSB)", desc: "Despiece 2D para tableros 2500×1250 y 2440×1220 mm con veta bloqueada y ancho de corte." },
      drywall: { title: "Calculadora de Pladur / Tabiquería", desc: "Placas estándar, perfiles cada 600 mm, tornillos, pasta de juntas y cinta." },
      framing: { title: "Estructura de Madera / Entramado", desc: "Montantes, dinteles de puertas/ventanas y tableros OSB estructurales." },
      concrete: { title: "Hormigón en m³ y Sacos de 25 kg", desc: "Soleras, zapatas, pilares circulares y escalones de hormigón con grava y ferralla." },
      deck: { title: "Tarima Exterior y Rastrelado", desc: "Plano 2D de colocación con aprovechamiento de retales, rastreles y tornillería." },
      tile: { title: "Replanteo de Azulejos y Suelos", desc: "Colocación recta, trabada, 1/3 o diagonal 45° con cálculo de cemento cola y lechada." },
      stairs: { title: "Replanteo de Escaleras y Zancas", desc: "Cálculo de huella, contrahuella, ángulo y garganta mínima de zanca." },
      roofing: { title: "Cubiertas, Pendiente y Tejas", desc: "Superficie inclinada real, tejas o panel sándwich, lámina impermeable y cumbrera." },
      landscape: { title: "Grava, Mantillo y Tierra Vegetal", desc: "Múltiples zonas rectangulares o circulares en m³, toneladas y sacos." },
      paint: { title: "Pintura Plástica e Imprimación", desc: "Combinación exacta de botes (1 L / 2,5 L / 5 L / 10 L) según manos y textura." },
      fence: { title: "Calculadora de Vallado y Postes", desc: "Postes, sacos de hormigón, travesaños, lamas y herrajes de puerta." },
      lighting: { title: "Distribución de Focos Empotrados", desc: "Cálculo por lux recomendados y coordenadas exactas X/Y en el techo." },
      "wire-gauge": { title: "Sección de Cable y Caída de Tensión", desc: "Cálculo de cable IEC (mm²), magnetotérmico y caída de tensión en 230V/400V." },
      insulation: { title: "Aislamiento Térmico y Valor U", desc: "Lana mineral, celulosa insuflada, barrera de vapor y cálculo de placas/rollos." },
      "paver-patio": { title: "Adoquines, Base de Grava y Arena", desc: "Cálculo de adoquín en espiga 45° o soga, sub-base compactada y arena polimérica." },
      hvac: { title: "Climatización y Split (kW / Frigorías)", desc: "Carga térmica por clima, altura, ventanas y orientación con equipo recomendado." },
      siding: { title: "Revestimiento de Fachadas y Lamas", desc: "Cálculo de lamas de madera o fibrocemento con piñones, lámina impermeable y remates." },
      "baseboard-trim": { title: "Rodapiés, Molduras y Despiece 1D", desc: "Perímetro recto o en L con descuento de puertas, ingletes y lista optimizada de cortes." },
    },
    faqHeading: "Preguntas frecuentes",
    faqs: [
      {
        q: "¿Los cálculos usan medidas métricas europeas automáticamente?",
        a: "Sí, todos los enlaces abren cada herramienta en modo métrico europeo (?region=eu) con espesores en mm, sacos de 25 kg y exportación en formato A4.",
      },
    ],
  },
  pl: {
    lang: "pl",
    nativeName: "Polski",
    path: "/pl",
    metaTitle: "Wizualne Kalkulatory Budowlane i Rozkroju (System Metryczny)",
    metaDescription:
      "Darmowe kalkulatory budowlane z wizualizacją 2D i 3D: rozkrój liniowy, płyty GK, beton i zbrojenie, tarasy, płytki, schody, dachy, farby i ogrodzenia.",
    heroTitle: "Wizualne kalkulatory budowlane i plany rozkroju (System Metryczny)",
    heroSubtitle:
      "Policz dokładne ilości materiałów z zapasem, zoptymalizuj cięcie w milimetrach i wygeneruj listę zakupów do Castorama, Leroy Merlin lub Obi w PDF A4. Uwaga: interfejs kalkulatorów otwiera się po angielsku z europejskimi ustawieniami metrycznymi (mm / EUR / A4).",
    metricBadge: "Standard Metryczny EU · mm / m² / m³ · PDF A4",
    openToolCta: "Otwórz narzędzie",
    toolsHeading: "Wszystkie 22 interaktywne kalkulatory (tryb metryczny)",
    toolSummaries: {
      "ai-takeoff": { title: "Asystent Kosztorysu AI", desc: "Opisz remont własnymi słowami i wygeneruj zbiorczą listę materiałów jednym kliknięciem." },
      "board-foot": { title: "Objętość Tarcicy i Board Feet", desc: "Oblicz objętość drewna z różnych wymiarów desek, zapas całych sztuk i szacunkowy koszt." },
      "room-3d": { title: "Planer Pokoju i Łazienki 3D", desc: "Model 3D z drzwiami i oknami oraz wyceną podłóg, płytek, farby i listew." },
      "cut-list": { title: "Optymalizator Rozkroju Liniowego", desc: "Rozkład cięć desek, profili i listew z uwzględnieniem rzazu piły i odpadów." },
      "sheet-cut": { title: "Optymalizator Rozkroju Płyt 2D (Sklejka / OSB)", desc: "Plan cięcia 2D dla płyt 2500×1250 i 2440×1220 mm z kierunkiem słojów i rzazem." },
      drywall: { title: "Kalkulator Płyt G-K i Stelaży", desc: "Płyty 1200×2500 / 1250×2000, profile CW/UW, wkręty, gładź i taśma." },
      framing: { title: "Ściana Szkieletowa (Słupki i Nadproża)", desc: "Rozstaw słupków, nadproża okienne i drzwiowe oraz poszycie OSB." },
      concrete: { title: "Beton (m³ i Worki 25 kg)", desc: "Płyty, ławy fundamentowe, słupy szalunkowe i schody z podsypką i zbrojeniem." },
      deck: { title: "Taras Drewniany i Kompozytowy", desc: "Plan 2D desek z ponownym użyciem ścinków, legarami i wkrętami." },
      tile: { title: "Układanie Płytek i Fugowanie", desc: "Układ prosty, cegiełka 1/2, przesunięcie 1/3 i karo 45° + klej i fuga." },
      stairs: { title: "Kalkulator Schodów i Policzków", desc: "Wysokość stopni, głębokość, kąt nachylenia oraz sprawdzenie wygody 2h+s." },
      roofing: { title: "Dach — Powierzchnia, Kąt i Pokrycie", desc: "Powierzchnia połaci z kąta nachylenia, dachówka, blacha, membrana i gąsiory." },
      landscape: { title: "Kruszywo, Kora i Ziemia Ogrodowa", desc: "Objętość rabat i okręgów w m³, tonaż oraz liczba worków i agrowłókniny." },
      paint: { title: "Farba i Grunt (Dobór Puszki)", desc: "Optymalny dobór opakowań 1 L / 2,5 L / 5 L / 10 L dla ścian i sufitów." },
      fence: { title: "Kalkulator Ogrodzenia i Słupków", desc: "Słupki, beton w workach, poprzeczki, sztachety i osprzęt furtki." },
      lighting: { title: "Rozmieszczenie Oświetlenia Sufitowego", desc: "Dobór liczby opraw pod natężenie (lx) oraz dokładne współrzędne X/Y." },
      "wire-gauge": { title: "Przekrój Przewodu i Spadek Napięcia", desc: "Dobór przekroju żył (mm²), zabezpieczenia i spadku napięcia 230V/400V." },
      insulation: { title: "Izolacja Termiczna i Współczynnik U", desc: "Wełna mineralna, celuloza wdmuchiwana, folia paroizolacyjna i zapotrzebowanie." },
      "paver-patio": { title: "Kostka Brukowa i Podbudowa", desc: "Jodełka 45° i cegiełka z podbudową z tłucznia, podsypką i piaskiem polimerowym." },
      hvac: { title: "Klimatyzacja i Pompa Ciepła (kW / BTU)", desc: "Dobór mocy chłodniczej względem metrażu, nasłonecznienia, klimatu i okien." },
      siding: { title: "Elewacja, Szalówka i Obróbki", desc: "Obliczenie deski elewacyjnej lub włóknocementu ze szczytami, membraną i narożnikami." },
      "baseboard-trim": { title: "Listwy Przypodłogowe i Sztukateria", desc: "Obwód prosty lub w kształcie L z odjęciem drzwi, kątami 45° i listą cięć 1D." },
    },
    faqHeading: "Często zadawane pytania",
    faqs: [
      {
        q: "Czy narzędzia są dostosowane do polskich i europejskich wymiarów?",
        a: "Tak — każdy odnośnik uruchamia kalkulator z parametrem ?region=eu (worki 25 kg, rozstaw 600 mm, milimetry i eksport PDF w formacie A4).",
      },
    ],
  },
};
