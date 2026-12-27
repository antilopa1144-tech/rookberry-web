import type { MarketStandard } from "../types/region";
import type { ContainerOption } from "../engine/packaging";
import { GAL_US_IN_LITERS, MM_PER_FOOT, MM_PER_INCH, QT_US_IN_LITERS, SQFT_PER_M2 } from "../units/dimension";

export interface LinearStockPreset {
  id: string;
  market: MarketStandard;
  category: "framing" | "decking" | "trim" | "metal";
  label: string;
  actualDimensionsLabel: string;
  lengthMm: number;
  kerfMm: number;
  reusableOffcutMm: number;
}

export const LINEAR_STOCK_PRESETS: Record<MarketStandard, LinearStockPreset[]> = {
  us: [
    {
      id: "us-2x4-8",
      market: "us",
      category: "framing",
      label: "2x4 Stud — 8' (96\")",
      actualDimensionsLabel: "1-1/2\" × 3-1/2\"",
      lengthMm: 8 * MM_PER_FOOT,
      kerfMm: 3.175, // 1/8" circular saw blade
      reusableOffcutMm: 12 * MM_PER_INCH,
    },
    {
      id: "us-2x4-10",
      market: "us",
      category: "framing",
      label: "2x4 Framing — 10' (120\")",
      actualDimensionsLabel: "1-1/2\" × 3-1/2\"",
      lengthMm: 10 * MM_PER_FOOT,
      kerfMm: 3.175,
      reusableOffcutMm: 12 * MM_PER_INCH,
    },
    {
      id: "us-2x6-12",
      market: "us",
      category: "framing",
      label: "2x6 Joist — 12' (144\")",
      actualDimensionsLabel: "1-1/2\" × 5-1/2\"",
      lengthMm: 12 * MM_PER_FOOT,
      kerfMm: 3.175,
      reusableOffcutMm: 14 * MM_PER_INCH,
    },
    {
      id: "us-deck-16",
      market: "us",
      category: "decking",
      label: "5/4x6 Deck Board — 16' (192\")",
      actualDimensionsLabel: "1\" × 5-1/2\"",
      lengthMm: 16 * MM_PER_FOOT,
      kerfMm: 3.175,
      reusableOffcutMm: 16 * MM_PER_INCH,
    },
    {
      id: "us-trim-12",
      market: "us",
      category: "trim",
      label: "Baseboard / Trim — 12' (144\")",
      actualDimensionsLabel: "9/16\" × 3-1/4\"",
      lengthMm: 12 * MM_PER_FOOT,
      kerfMm: 2.4, // fine finish miter blade
      reusableOffcutMm: 10 * MM_PER_INCH,
    },
    {
      id: "us-ply-rip-8",
      market: "us",
      category: "trim",
      label: "1x4 Finish Pine — 8' (96\")",
      actualDimensionsLabel: "3/4\" × 3-1/2\"",
      lengthMm: 8 * MM_PER_FOOT,
      kerfMm: 3.175,
      reusableOffcutMm: 10 * MM_PER_INCH,
    },
  ],
  uk: [
    {
      id: "uk-cls-2400",
      market: "uk",
      category: "framing",
      label: "CLS Timber (38×63mm) — 2.4 m",
      actualDimensionsLabel: "38 × 63 mm",
      lengthMm: 2400,
      kerfMm: 3,
      reusableOffcutMm: 300,
    },
    {
      id: "uk-cls-3000",
      market: "uk",
      category: "framing",
      label: "CLS Timber (38×89mm) — 3.0 m",
      actualDimensionsLabel: "38 × 89 mm",
      lengthMm: 3000,
      kerfMm: 3,
      reusableOffcutMm: 300,
    },
    {
      id: "uk-c24-4800",
      market: "uk",
      category: "framing",
      label: "C24 Joist (47×150mm) — 4.8 m",
      actualDimensionsLabel: "47 × 150 mm",
      lengthMm: 4800,
      kerfMm: 3.2,
      reusableOffcutMm: 400,
    },
    {
      id: "uk-deck-3600",
      market: "uk",
      category: "decking",
      label: "Decking Board — 3.6 m",
      actualDimensionsLabel: "28 × 145 mm",
      lengthMm: 3600,
      kerfMm: 3,
      reusableOffcutMm: 400,
    },
    {
      id: "uk-skirting-4200",
      market: "uk",
      category: "trim",
      label: "MDF Skirting Board — 4.2 m",
      actualDimensionsLabel: "18 × 119 mm",
      lengthMm: 4200,
      kerfMm: 2.5,
      reusableOffcutMm: 300,
    },
  ],
  eu: [
    {
      id: "eu-batten-2500",
      market: "eu",
      category: "framing",
      label: "Timber Batten (40×60mm) — 2.5 m",
      actualDimensionsLabel: "40 × 60 mm",
      lengthMm: 2500,
      kerfMm: 3,
      reusableOffcutMm: 300,
    },
    {
      id: "eu-cw-3000",
      market: "eu",
      category: "metal",
      label: "CW/UW Metal Stud Profile — 3.0 m",
      actualDimensionsLabel: "50 × 50 mm",
      lengthMm: 3000,
      kerfMm: 1.5,
      reusableOffcutMm: 300,
    },
    {
      id: "eu-kvh-4000",
      market: "eu",
      category: "framing",
      label: "KVH Timber Beam — 4.0 m",
      actualDimensionsLabel: "60 × 120 mm",
      lengthMm: 4000,
      kerfMm: 3.2,
      reusableOffcutMm: 400,
    },
    {
      id: "eu-deck-4000",
      market: "eu",
      category: "decking",
      label: "Terrace Deck Board — 4.0 m",
      actualDimensionsLabel: "26 × 140 mm",
      lengthMm: 4000,
      kerfMm: 3,
      reusableOffcutMm: 400,
    },
    {
      id: "eu-skirting-2500",
      market: "eu",
      category: "trim",
      label: "Skirting / Trim — 2.5 m",
      actualDimensionsLabel: "16 × 80 mm",
      lengthMm: 2500,
      kerfMm: 2.5,
      reusableOffcutMm: 250,
    },
  ],
};

export interface DrywallSheetPreset {
  id: string;
  label: string;
  shortLabel: string;
  widthMm: number;
  lengthMm: number;
  thicknessLabel: string;
}

export interface DrywallMarketStandard {
  market: MarketStandard;
  sheets: DrywallSheetPreset[];
  defaultSheetId: string;
  studSpacings: Array<{ valueMm: number; label: string }>;
  defaultStudSpacingMm: number;
  studLengths: Array<{ valueMm: number; label: string }>;
  defaultStudLengthMm: number;
  defaultOrientation: "horizontal" | "vertical";
  screwsPerM2: number;
  screwBoxOptions: Array<{ count: number; label: string }>;
  tapeRollM: number;
  tapeRollLabel: string;
  tapeMPerM2: number;
  compoundType: "liquid_bucket" | "dry_bag";
  compoundPacks: Array<{ coverageM2: number; sizeLabel: string; unitPrice: number }>;
  primerCoverageM2PerL: number;
  primerContainers: ContainerOption[];
  cornerBeadLengthMm: number;
  cornerBeadLabel: string;
  defaultPrices: {
    sheet: number;
    stud: number;
    track: number;
    screwBox: number;
    tapeRoll: number;
    compoundPack: number;
    primerContainer: number;
  };
}

export const DRYWALL_STANDARDS: Record<MarketStandard, DrywallMarketStandard> = {
  us: {
    market: "us",
    sheets: [
      {
        id: "us-4x8",
        label: "4' × 8' Standard (1/2\")",
        shortLabel: "4×8 ft",
        widthMm: 4 * MM_PER_FOOT,
        lengthMm: 8 * MM_PER_FOOT,
        thicknessLabel: "1/2\"",
      },
      {
        id: "us-4x10",
        label: "4' × 10' Sheet (1/2\")",
        shortLabel: "4×10 ft",
        widthMm: 4 * MM_PER_FOOT,
        lengthMm: 10 * MM_PER_FOOT,
        thicknessLabel: "1/2\"",
      },
      {
        id: "us-4x12",
        label: "4' × 12' Long Sheet (1/2\")",
        shortLabel: "4×12 ft",
        widthMm: 4 * MM_PER_FOOT,
        lengthMm: 12 * MM_PER_FOOT,
        thicknessLabel: "1/2\"",
      },
    ],
    defaultSheetId: "us-4x8",
    studSpacings: [
      { valueMm: 16 * MM_PER_INCH, label: "16\" OC (Standard)" },
      { valueMm: 24 * MM_PER_INCH, label: "24\" OC (Wide)" },
    ],
    defaultStudSpacingMm: 16 * MM_PER_INCH,
    studLengths: [
      { valueMm: 8 * MM_PER_FOOT, label: "8' Lumber (96\")" },
      { valueMm: 10 * MM_PER_FOOT, label: "10' Lumber (120\")" },
    ],
    defaultStudLengthMm: 8 * MM_PER_FOOT,
    defaultOrientation: "horizontal",
    screwsPerM2: SQFT_PER_M2, // Budget one screw per sq ft, or 32 per full 4×8 ft sheet.
    screwBoxOptions: [
      { count: 150, label: "1 lb Box (150 pcs)" },
      { count: 750, label: "5 lb Box (750 pcs)" },
    ],
    tapeRollM: 76.2, // 250 ft
    tapeRollLabel: "250 ft Roll",
    tapeMPerM2: 1.15, // ~0.35 ft per sq ft of board seams
    compoundType: "liquid_bucket",
    compoundPacks: [
      { coverageM2: 41.8, sizeLabel: "4.5 gal Pail", unitPrice: 0 },
      { coverageM2: 9.3, sizeLabel: "1 gal Tub", unitPrice: 0 },
    ],
    primerCoverageM2PerL: 8.6, // ~350 sq ft / gal
    primerContainers: [
      { size: QT_US_IN_LITERS, label: "1 qt" },
      { size: GAL_US_IN_LITERS, label: "1 gal" },
      { size: 5 * GAL_US_IN_LITERS, label: "5 gal" },
    ],
    cornerBeadLengthMm: 8 * MM_PER_FOOT,
    cornerBeadLabel: "8' Metal Corner Bead",
    defaultPrices: {
      sheet: 0,
      stud: 0,
      track: 0,
      screwBox: 0,
      tapeRoll: 0,
      compoundPack: 0,
      primerContainer: 0,
    },
  },
  uk: {
    market: "uk",
    sheets: [
      {
        id: "uk-1200x2400",
        label: "1200 × 2400 mm (12.5mm)",
        shortLabel: "1200×2400",
        widthMm: 1200,
        lengthMm: 2400,
        thicknessLabel: "12.5 mm",
      },
      {
        id: "uk-900x1800",
        label: "900 × 1800 mm Handy Board",
        shortLabel: "900×1800",
        widthMm: 900,
        lengthMm: 1800,
        thicknessLabel: "12.5 mm",
      },
      {
        id: "uk-1200x2700",
        label: "1200 × 2700 mm Tall Board",
        shortLabel: "1200×2700",
        widthMm: 1200,
        lengthMm: 2700,
        thicknessLabel: "12.5 mm",
      },
    ],
    defaultSheetId: "uk-1200x2400",
    studSpacings: [
      { valueMm: 600, label: "600 mm centres" },
      { valueMm: 400, label: "400 mm centres" },
    ],
    defaultStudSpacingMm: 600,
    studLengths: [
      { valueMm: 2400, label: "2.4 m CLS / Stud" },
      { valueMm: 3000, label: "3.0 m CLS / Stud" },
    ],
    defaultStudLengthMm: 2400,
    defaultOrientation: "vertical",
    screwsPerM2: 30,
    screwBoxOptions: [
      { count: 200, label: "Box of 200" },
      { count: 1000, label: "Trade Box of 1000" },
    ],
    tapeRollM: 90,
    tapeRollLabel: "90 m Scrim Roll",
    tapeMPerM2: 1.1,
    compoundType: "dry_bag",
    compoundPacks: [
      { coverageM2: 22, sizeLabel: "12.5 kg Bag", unitPrice: 0 },
      { coverageM2: 44, sizeLabel: "25 kg Bag", unitPrice: 0 },
    ],
    primerCoverageM2PerL: 8.5,
    primerContainers: [
      { size: 2.5, label: "2.5 L" },
      { size: 5, label: "5 L" },
      { size: 10, label: "10 L" },
    ],
    cornerBeadLengthMm: 2400,
    cornerBeadLabel: "2.4 m Angle Bead",
    defaultPrices: {
      sheet: 0,
      stud: 0,
      track: 0,
      screwBox: 0,
      tapeRoll: 0,
      compoundPack: 0,
      primerContainer: 0,
    },
  },
  eu: {
    market: "eu",
    sheets: [
      {
        id: "eu-1250x2000",
        label: "1250 × 2000 mm (12.5mm)",
        shortLabel: "1250×2000",
        widthMm: 1250,
        lengthMm: 2000,
        thicknessLabel: "12.5 mm",
      },
      {
        id: "eu-1200x2500",
        label: "1200 × 2500 mm (12.5mm)",
        shortLabel: "1200×2500",
        widthMm: 1200,
        lengthMm: 2500,
        thicknessLabel: "12.5 mm",
      },
      {
        id: "eu-1200x2600",
        label: "1200 × 2600 mm (12.5mm)",
        shortLabel: "1200×2600",
        widthMm: 1200,
        lengthMm: 2600,
        thicknessLabel: "12.5 mm",
      },
    ],
    defaultSheetId: "eu-1250x2000",
    studSpacings: [
      { valueMm: 625, label: "625 mm (DIN / 1250 board)" },
      { valueMm: 600, label: "600 mm (1200 board)" },
    ],
    defaultStudSpacingMm: 625,
    studLengths: [
      { valueMm: 3000, label: "3.0 m CW/UW Profile" },
      { valueMm: 2600, label: "2.6 m CW Profile" },
    ],
    defaultStudLengthMm: 3000,
    defaultOrientation: "vertical",
    screwsPerM2: 30,
    screwBoxOptions: [
      { count: 200, label: "Box of 200" },
      { count: 1000, label: "Box of 1000" },
    ],
    tapeRollM: 90,
    tapeRollLabel: "90 m Joint Tape",
    tapeMPerM2: 1.1,
    compoundType: "dry_bag",
    compoundPacks: [
      { coverageM2: 10, sizeLabel: "5 kg Bag", unitPrice: 0 },
      { coverageM2: 45, sizeLabel: "25 kg Bag", unitPrice: 0 },
    ],
    primerCoverageM2PerL: 8.5,
    primerContainers: [
      { size: 1, label: "1 L" },
      { size: 5, label: "5 L" },
      { size: 10, label: "10 L" },
    ],
    cornerBeadLengthMm: 2500,
    cornerBeadLabel: "2.5 m Corner Profile",
    defaultPrices: {
      sheet: 0,
      stud: 0,
      track: 0,
      screwBox: 0,
      tapeRoll: 0,
      compoundPack: 0,
      primerContainer: 0,
    },
  },
};
