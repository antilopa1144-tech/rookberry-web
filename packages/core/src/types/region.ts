export type Locale = "en-US" | "en-GB" | "de" | "es" | "pl" | "fr";

export type UnitSystem = "imperial_frac" | "imperial_dec" | "metric";

export type MarketStandard = "us" | "uk" | "eu";

export type PaperFormat = "letter" | "a4";

export type CurrencyCode = "USD" | "GBP" | "EUR";

export interface RegionConfig {
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  locale: Locale;
  paperFormat: PaperFormat;
  currency: CurrencyCode;
  currencySymbol: string;
  label: string;
  shortLabel: string;
}

export const REGION_PRESETS: Record<MarketStandard, RegionConfig> = {
  us: {
    marketStandard: "us",
    unitSystem: "imperial_frac",
    locale: "en-US",
    paperFormat: "letter",
    currency: "USD",
    currencySymbol: "$",
    label: "United States (ft/in)",
    shortLabel: "US · ft/in",
  },
  uk: {
    marketStandard: "uk",
    unitSystem: "metric",
    locale: "en-GB",
    paperFormat: "a4",
    currency: "GBP",
    currencySymbol: "£",
    label: "United Kingdom (Metric / Hybrid)",
    shortLabel: "UK · Metric",
  },
  eu: {
    marketStandard: "eu",
    unitSystem: "metric",
    locale: "en-GB",
    paperFormat: "a4",
    currency: "EUR",
    currencySymbol: "€",
    label: "Europe (Metric)",
    shortLabel: "EU · Metric",
  },
};

export interface RegionalTerminology {
  drywall: string;
  drywallLower: string;
  sheetUnit: string;
  sheetUnitPlural: string;
  stud: string;
  framingSystem: string;
  trackLabel: string;
  studLabel: string;
  jointCompound: string;
  tape: string;
  primer: string;
  lumber: string;
  baseboard: string;
  oCenter: string;
  liquidUnit: string;
}

const TERMINOLOGY: Record<MarketStandard, RegionalTerminology> = {
  us: {
    drywall: "Drywall",
    drywallLower: "drywall",
    sheetUnit: "sheet",
    sheetUnitPlural: "sheets",
    stud: "Wood Stud (2x4)",
    framingSystem: "Wood Stud Framing",
    trackLabel: "Top & Bottom Plates",
    studLabel: "Wall Studs",
    jointCompound: "Joint Compound (Mud)",
    tape: "Drywall Joint Tape",
    primer: "Drywall Primer / Sealer",
    lumber: "Lumber",
    baseboard: "Baseboard",
    oCenter: "OC",
    liquidUnit: "gal",
  },
  uk: {
    drywall: "Plasterboard",
    drywallLower: "plasterboard",
    sheetUnit: "board",
    sheetUnitPlural: "boards",
    stud: "Timber / Metal Stud",
    framingSystem: "Stud Partition",
    trackLabel: "Head & Sole Tracks",
    studLabel: "Vertical Studs",
    jointCompound: "Jointing Compound",
    tape: "Scrim Tape",
    primer: "Plasterboard Sealer",
    lumber: "Timber",
    baseboard: "Skirting Board",
    oCenter: "centres",
    liquidUnit: "L",
  },
  eu: {
    drywall: "Gypsum Board",
    drywallLower: "gypsum board",
    sheetUnit: "sheet",
    sheetUnitPlural: "sheets",
    stud: "Metal Stud Profile (CW)",
    framingSystem: "Metal Stud Frame",
    trackLabel: "UW Perimeter Track",
    studLabel: "CW Vertical Studs",
    jointCompound: "Joint Filler",
    tape: "Joint Tape",
    primer: "Deep Primer",
    lumber: "Timber",
    baseboard: "Skirting Board",
    oCenter: "spacing",
    liquidUnit: "L",
  },
};

export function getTerminology(market: MarketStandard): RegionalTerminology {
  return TERMINOLOGY[market];
}

export function detectDefaultRegionFromEnv(
  timeZone?: string,
  languages?: readonly string[],
): MarketStandard {
  const tz = (timeZone ?? "").toLowerCase();
  if (tz.startsWith("america/")) return "us";
  if (tz === "europe/london" || tz === "europe/belfast" || tz === "europe/dublin") return "uk";
  if (tz.startsWith("europe/")) return "eu";

  const primaryLang = (languages?.[0] ?? "").toLowerCase();
  if (primaryLang === "en-gb") return "uk";
  if (primaryLang.startsWith("de") || primaryLang.startsWith("es") || primaryLang.startsWith("pl") || primaryLang.startsWith("fr")) {
    return "eu";
  }
  return "us";
}
