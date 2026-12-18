import type { UnitSystem } from "../types/region";
import { parseDimensionToMm } from "../units/dimension";

export type EdgeBandingPreset = "none" | "two_long" | "all_four";

export interface WorkshopPartInput {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  edgeBanding?: EdgeBandingPreset;
}

export interface WorkshopSheetQuoteInput {
  sheetsCount: number;
  sheetUnitPrice: number;
  parts: WorkshopPartInput[];
  /** Price per linear meter of edge banding */
  edgeBandingRatePerM: number;
  setupFee: number;
  minimumOrder: number;
  markupPercent?: number;
  taxPercent?: number;
}

export interface WorkshopSheetQuoteResult {
  sheetsCount: number;
  sheetUnitPrice: number;
  sheetsCost: number;
  edgeBandingMeters: number;
  edgeBandingCost: number;
  setupFee: number;
  rawSubtotal: number;
  minimumOrder: number;
  minimumApplied: boolean;
  preTaxSubtotal: number;
  markupAmount: number;
  taxAmount: number;
  grandTotal: number;
}

export interface ParsedCutListRow {
  label: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  edgeBanding: EdgeBandingPreset;
}

export interface CutListParseError {
  lineNumber: number;
  rawLine: string;
  reason: string;
}

export interface CutListParseResult {
  rows: ParsedCutListRow[];
  errors: CutListParseError[];
}

function roundMoney(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function clampNonNeg(v: number): number {
  if (!Number.isFinite(v) || v < 0) return 0;
  return v;
}

/**
 * Computes linear meters of edge banding for a single panel according to its preset.
 */
export function computePartEdgeBandingMm(
  widthMm: number,
  heightMm: number,
  preset: EdgeBandingPreset = "none",
): number {
  if (preset === "none") return 0;
  const longSide = Math.max(widthMm, heightMm);
  if (preset === "two_long") return 2 * longSide;
  return 2 * (widthMm + heightMm);
}

/**
 * Pure SI Workshop Sheet-Cut Pricing Engine (ROADMAP W2.4 benchmark):
 * Separates sheet cost, linear edge banding, setup fee, minimum order threshold,
 * optional markup, and tax.
 */
export function computeWorkshopSheetQuote(
  raw: WorkshopSheetQuoteInput,
): WorkshopSheetQuoteResult {
  const sheetsCount = Math.max(0, Math.round(clampNonNeg(raw.sheetsCount)));
  const sheetUnitPrice = clampNonNeg(raw.sheetUnitPrice);
  const edgeBandingRatePerM = clampNonNeg(raw.edgeBandingRatePerM);
  const setupFee = clampNonNeg(raw.setupFee);
  const minimumOrder = clampNonNeg(raw.minimumOrder);
  const markupPercent = clampNonNeg(raw.markupPercent ?? 0);
  const taxPercent = clampNonNeg(raw.taxPercent ?? 0);

  let totalEdgeMm = 0;
  for (const part of raw.parts) {
    const qty = Math.max(0, Math.round(clampNonNeg(part.quantity)));
    if (qty === 0) continue;
    totalEdgeMm +=
      computePartEdgeBandingMm(
        clampNonNeg(part.widthMm),
        clampNonNeg(part.heightMm),
        part.edgeBanding ?? "none",
      ) * qty;
  }

  const edgeBandingMeters = round2(totalEdgeMm / 1000);
  const sheetsCost = roundMoney(sheetsCount * sheetUnitPrice);
  const edgeBandingCost = roundMoney((totalEdgeMm / 1000) * edgeBandingRatePerM);
  const rawSubtotal = roundMoney(sheetsCost + edgeBandingCost + setupFee);
  const markupAmount = roundMoney(rawSubtotal * (markupPercent / 100));
  const markedUpSubtotal = roundMoney(rawSubtotal + markupAmount);
  const minimumApplied = minimumOrder > 0 && markedUpSubtotal < minimumOrder && sheetsCount > 0;
  const preTaxSubtotal = minimumApplied ? roundMoney(minimumOrder) : markedUpSubtotal;
  const taxAmount = roundMoney(preTaxSubtotal * (taxPercent / 100));
  const grandTotal = roundMoney(preTaxSubtotal + taxAmount);

  return {
    sheetsCount,
    sheetUnitPrice,
    sheetsCost,
    edgeBandingMeters,
    edgeBandingCost,
    setupFee: roundMoney(setupFee),
    rawSubtotal,
    minimumOrder: roundMoney(minimumOrder),
    minimumApplied,
    preTaxSubtotal,
    markupAmount,
    taxAmount,
    grandTotal,
  };
}

export interface WorkshopQuoteDiff {
  sheetsDelta: number;
  edgeBandingMetersDelta: number;
  grandTotalDelta: number;
  minimumAppliedChanged: boolean;
  hasChanges: boolean;
}

/**
 * Computes transparent revision deltas ("Was -> Now") between a saved revision
 * quote snapshot and the live updated workshop quote (ROADMAP W2.3).
 */
export function computeWorkshopQuoteDiff(
  prev: Pick<WorkshopSheetQuoteResult, "sheetsCount" | "edgeBandingMeters" | "grandTotal" | "minimumApplied">,
  next: Pick<WorkshopSheetQuoteResult, "sheetsCount" | "edgeBandingMeters" | "grandTotal" | "minimumApplied">,
): WorkshopQuoteDiff {
  const sheetsDelta = next.sheetsCount - prev.sheetsCount;
  const edgeBandingMetersDelta = round2(next.edgeBandingMeters - prev.edgeBandingMeters);
  const grandTotalDelta = roundMoney(next.grandTotal - prev.grandTotal);
  const minimumAppliedChanged = prev.minimumApplied !== next.minimumApplied;
  const hasChanges =
    sheetsDelta !== 0 ||
    Math.abs(edgeBandingMetersDelta) >= 0.01 ||
    Math.abs(grandTotalDelta) >= 0.01 ||
    minimumAppliedChanged;

  return {
    sheetsDelta,
    edgeBandingMetersDelta,
    grandTotalDelta,
    minimumAppliedChanged,
    hasChanges,
  };
}

function parseEdgeToken(token: string | undefined): EdgeBandingPreset {
  if (!token) return "none";
  const t = token.trim().toLowerCase();
  if (
    t === "4" ||
    t === "all" ||
    t === "all_four" ||
    t === "all 4" ||
    t === "4 sides" ||
    t === "all 4 sides" ||
    t === "yes"
  ) {
    return "all_four";
  }
  if (
    t === "2" ||
    t === "2l" ||
    t === "two_long" ||
    t === "long" ||
    t === "2 long" ||
    t === "2 long edges" ||
    t === "2 sides"
  ) {
    return "two_long";
  }
  return "none";
}

function splitTableLine(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((c) => c.trim());
  if (line.includes(";")) return line.split(";").map((c) => c.trim());
  return line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
}

/**
 * Parses pasted Excel/Google Sheets TSV or CSV cut lists.
 * Accepted column layouts:
 *  - 4+ cols: Label, Width, Height, Qty [, EdgeBanding]
 *  - 3 cols:  Width, Height, Qty (auto-labels Panel #N)
 *  - 2 cols:  Width, Height (Qty = 1)
 */
export function parseCutListTable(
  rawText: string,
  unitSystem: UnitSystem,
): CutListParseResult {
  const rows: ParsedCutListRow[] = [];
  const errors: CutListParseError[] = [];
  const defaultBareUnit = unitSystem === "metric" ? "mm" : "in";
  const lines = rawText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const cols = splitTableLine(trimmed);

    // Skip common header rows
    if (
      i === 0 &&
      cols.some((c) => /^(label|part|name|width|length|height|qty|quantity|edge)$/i.test(c))
    ) {
      continue;
    }

    let label = "";
    let wToken = "";
    let hToken = "";
    let qToken = "1";
    let edgeToken: string | undefined;

    if (cols.length >= 4) {
      label = cols[0] || `Panel ${rows.length + 1}`;
      wToken = cols[1] ?? "";
      hToken = cols[2] ?? "";
      qToken = cols[3] ?? "1";
      edgeToken = cols[4];
    } else if (cols.length === 3) {
      // Check if col 0 is numeric dimension (Width, Height, Qty) vs (Label, Width, Height)
      const firstIsDim = Boolean(
        parseDimensionToMm(cols[0] ?? "", { unitSystem, defaultBareUnit, minMm: 10, maxMm: 6000 }),
      );
      if (firstIsDim) {
        label = `Panel ${rows.length + 1}`;
        wToken = cols[0] ?? "";
        hToken = cols[1] ?? "";
        qToken = cols[2] ?? "1";
      } else {
        label = cols[0] || `Panel ${rows.length + 1}`;
        wToken = cols[1] ?? "";
        hToken = cols[2] ?? "";
        qToken = "1";
      }
    } else if (cols.length === 2) {
      label = `Panel ${rows.length + 1}`;
      wToken = cols[0] ?? "";
      hToken = cols[1] ?? "";
      qToken = "1";
    } else {
      errors.push({
        lineNumber: i + 1,
        rawLine,
        reason: "Expected at least Width and Height columns (tab, comma, or semicolon separated).",
      });
      continue;
    }

    const wParsed = parseDimensionToMm(wToken, {
      unitSystem,
      defaultBareUnit,
      minMm: 10,
      maxMm: 6000,
    });
    const hParsed = parseDimensionToMm(hToken, {
      unitSystem,
      defaultBareUnit,
      minMm: 10,
      maxMm: 6000,
    });
    const qty = Number(qToken);

    if (!wParsed) {
      errors.push({ lineNumber: i + 1, rawLine, reason: `Invalid width "${wToken}".` });
      continue;
    }
    if (!hParsed) {
      errors.push({ lineNumber: i + 1, rawLine, reason: `Invalid height "${hToken}".` });
      continue;
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
      errors.push({
        lineNumber: i + 1,
        rawLine,
        reason: `Quantity "${qToken}" must be a whole number (1–500).`,
      });
      continue;
    }

    rows.push({
      label: label.slice(0, 48),
      widthMm: wParsed.mm,
      heightMm: hParsed.mm,
      quantity: qty,
      edgeBanding: parseEdgeToken(edgeToken),
    });
  }

  return { rows, errors };
}
