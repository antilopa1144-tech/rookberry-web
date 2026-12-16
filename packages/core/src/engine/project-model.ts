import type { MarketStandard } from "../types/region";

/**
 * Converts a decimal monetary amount to integer minor units (cents / pence).
 */
export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

/**
 * Converts integer minor units back to decimal currency units.
 */
export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

export function formatMinorMoney(minor: number, currencySymbol: string): string {
  const value = fromMinorUnits(minor);
  const sign = value < 0 ? "-" : "";
  return `${sign}${currencySymbol}${Math.abs(value).toFixed(2)}`;
}

export interface ProjectOpening {
  id: string;
  kind: "door" | "window" | "archway";
  widthMm: number;
  heightMm: number;
  count: number;
}

export interface ProjectZone {
  id: string;
  name: string;
  shape: "rect" | "l-shape";
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  cutoutLengthMm?: number;
  cutoutWidthMm?: number;
  openings: ProjectOpening[];
}

export interface TakeoffLineSnapshot {
  id: string;
  room: string;
  name: string;
  category: string;
  sourceTool: string;
  quantity: number;
  unitLabel: string;
  baseUnitPriceMinor: number;
  clientUnitPriceMinor: number;
  clientLineTotalMinor: number;
  formulaNote?: string;
  scenarioLabel?: string;
}

export interface QuoteRevisionSnapshot {
  id: string;
  projectId: string;
  revNumber: number;
  quoteNumber: string;
  createdAtIso: string;
  marketStandard: MarketStandard;
  currencyCode: string;
  status: "draft" | "ready";
  hasUnpricedItems: boolean;
  grandTotalMinor: number;
  lines: TakeoffLineSnapshot[];
}

export interface QuoteRevisionLineChange {
  key: string;
  room: string;
  name: string;
  prevQty: number;
  nextQty: number;
  prevTotalMinor: number;
  nextTotalMinor: number;
}

export interface QuoteRevisionDiff {
  added: TakeoffLineSnapshot[];
  removed: TakeoffLineSnapshot[];
  changed: QuoteRevisionLineChange[];
  grandTotalDeltaMinor: number;
}

export function createQuoteRevisionSnapshot(params: {
  id: string;
  projectId: string;
  revNumber: number;
  quoteNumber: string;
  marketStandard: MarketStandard;
  currencyCode: string;
  createdAtIso?: string;
  grandTotal: number;
  lines: Array<{
    id?: string;
    room?: string;
    name: string;
    category?: string;
    sourceTool?: string;
    quantity: number;
    unitLabel: string;
    baseUnitPrice?: number;
    clientUnitPrice: number;
    clientLineTotal: number;
  }>;
}): QuoteRevisionSnapshot {
  const lines: TakeoffLineSnapshot[] = params.lines.map((l, idx) => {
    const baseMinor = toMinorUnits(l.baseUnitPrice ?? l.clientUnitPrice);
    const clientUnitMinor = toMinorUnits(l.clientUnitPrice);
    return {
      id: l.id ?? `line-${idx}`,
      room: l.room?.trim() || "General",
      name: l.name,
      category: l.category ?? "material",
      sourceTool: l.sourceTool ?? "custom",
      quantity: l.quantity,
      unitLabel: l.unitLabel,
      baseUnitPriceMinor: baseMinor,
      clientUnitPriceMinor: clientUnitMinor,
      clientLineTotalMinor: toMinorUnits(l.clientLineTotal),
    };
  });

  const hasUnpricedItems = lines.some((l) => l.clientUnitPriceMinor <= 0 && l.quantity > 0);
  return {
    id: params.id,
    projectId: params.projectId,
    revNumber: params.revNumber,
    quoteNumber: params.quoteNumber,
    createdAtIso: params.createdAtIso ?? new Date().toISOString(),
    marketStandard: params.marketStandard,
    currencyCode: params.currencyCode,
    status: hasUnpricedItems ? "draft" : "ready",
    hasUnpricedItems,
    grandTotalMinor: toMinorUnits(params.grandTotal),
    lines,
  };
}

function lineKey(l: TakeoffLineSnapshot): string {
  return `${l.room.trim().toLowerCase()}::${l.name.trim().toLowerCase()}`;
}

export function diffQuoteRevisions(
  previous: QuoteRevisionSnapshot,
  current: QuoteRevisionSnapshot,
): QuoteRevisionDiff {
  const prevMap = new Map<string, TakeoffLineSnapshot>();
  for (const l of previous.lines) {
    prevMap.set(lineKey(l), l);
  }
  const currMap = new Map<string, TakeoffLineSnapshot>();
  for (const l of current.lines) {
    currMap.set(lineKey(l), l);
  }

  const added: TakeoffLineSnapshot[] = [];
  const removed: TakeoffLineSnapshot[] = [];
  const changed: QuoteRevisionLineChange[] = [];

  for (const [key, curr] of currMap.entries()) {
    const prev = prevMap.get(key);
    if (!prev) {
      added.push(curr);
    } else if (
      prev.quantity !== curr.quantity ||
      prev.clientLineTotalMinor !== curr.clientLineTotalMinor
    ) {
      changed.push({
        key,
        room: curr.room,
        name: curr.name,
        prevQty: prev.quantity,
        nextQty: curr.quantity,
        prevTotalMinor: prev.clientLineTotalMinor,
        nextTotalMinor: curr.clientLineTotalMinor,
      });
    }
  }

  for (const [key, prev] of prevMap.entries()) {
    if (!currMap.has(key)) {
      removed.push(prev);
    }
  }

  return {
    added,
    removed,
    changed,
    grandTotalDeltaMinor: current.grandTotalMinor - previous.grandTotalMinor,
  };
}
