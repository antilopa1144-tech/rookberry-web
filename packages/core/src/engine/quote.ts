import type { MarketStandard } from "../types/region";

export const DEFAULT_QUOTE_TAX: Record<
  MarketStandard,
  { label: string; ratePercent: number; taxLabor: boolean }
> = {
  us: { label: "Sales Tax", ratePercent: 8.25, taxLabor: false },
  uk: { label: "VAT", ratePercent: 20, taxLabor: true },
  eu: { label: "VAT / MwSt", ratePercent: 19, taxLabor: true },
};

export interface QuoteLineInput {
  id: string;
  name: string;
  quantity: number;
  unitLabel: string;
  baseUnitPrice: number;
  room?: string;
}

export interface QuoteInput {
  items: QuoteLineInput[];
  markupPercent: number;
  laborHours: number;
  laborRate: number;
  laborFlatFee: number;
  taxPercent: number;
  taxLabor: boolean;
}

export interface QuoteLineOutput extends QuoteLineInput {
  room: string;
  clientUnitPrice: number;
  baseLineTotal: number;
  clientLineTotal: number;
}

export interface QuoteRoomGroup {
  room: string;
  itemCount: number;
  baseSubtotal: number;
  clientSubtotal: number;
  lines: QuoteLineOutput[];
}

export interface QuoteResult {
  input: QuoteInput;
  lines: QuoteLineOutput[];
  roomGroups: QuoteRoomGroup[];
  hasMultipleRooms: boolean;
  rawMaterialCost: number;
  clientMaterialTotal: number;
  materialMarkupAmount: number;
  laborTotal: number;
  preTaxSubtotal: number;
  taxableBase: number;
  taxAmount: number;
  grandTotal: number;
  grossProfit: number;
  grossMarginPercent: number;
  marginBasis: "empty" | "materials_only" | "unverified_labor";
  knownGrossMarginPercent: number | null;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round(v: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((v + Number.EPSILON) * f) / f;
}

export function computeProjectQuote(raw: QuoteInput): QuoteResult {
  const markupPercent = clamp(raw.markupPercent, 0, 200);
  const laborHours = clamp(raw.laborHours, 0, 5000);
  const laborRate = clamp(raw.laborRate, 0, 1000);
  const laborFlatFee = clamp(raw.laborFlatFee, 0, 1_000_000);
  const taxPercent = clamp(raw.taxPercent, 0, 50);
  const taxLabor = Boolean(raw.taxLabor);

  const markupFactor = 1 + markupPercent / 100;

  const lines: QuoteLineOutput[] = raw.items.map((item) => {
    const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
    const baseUnitPrice = Math.max(0, Number.isFinite(item.baseUnitPrice) ? item.baseUnitPrice : 0);
    const clientUnitPrice = round(baseUnitPrice * markupFactor, 2);
    const baseLineTotal = round(qty * baseUnitPrice, 2);
    const clientLineTotal = round(qty * clientUnitPrice, 2);

    return {
      ...item,
      room: item.room?.trim() || "General",
      quantity: qty,
      baseUnitPrice,
      clientUnitPrice,
      baseLineTotal,
      clientLineTotal,
    };
  });

  const groupMap = new Map<string, QuoteRoomGroup>();
  for (const line of lines) {
    let grp = groupMap.get(line.room);
    if (!grp) {
      grp = {
        room: line.room,
        itemCount: 0,
        baseSubtotal: 0,
        clientSubtotal: 0,
        lines: [],
      };
      groupMap.set(line.room, grp);
    }
    grp.lines.push(line);
    grp.itemCount += 1;
    grp.baseSubtotal = round(grp.baseSubtotal + line.baseLineTotal, 2);
    grp.clientSubtotal = round(grp.clientSubtotal + line.clientLineTotal, 2);
  }
  const roomGroups = Array.from(groupMap.values());
  const hasMultipleRooms =
    roomGroups.length > 1 || (roomGroups.length === 1 && roomGroups[0]!.room !== "General");

  const rawMaterialCost = round(lines.reduce((s, l) => s + l.baseLineTotal, 0), 2);
  const clientMaterialTotal = round(lines.reduce((s, l) => s + l.clientLineTotal, 0), 2);
  const materialMarkupAmount = round(Math.max(0, clientMaterialTotal - rawMaterialCost), 2);
  const laborTotal = round(laborHours * laborRate + laborFlatFee, 2);
  const preTaxSubtotal = round(clientMaterialTotal + laborTotal, 2);
  const taxableBase = round(taxLabor ? preTaxSubtotal : clientMaterialTotal, 2);
  const taxAmount = round(taxableBase * (taxPercent / 100), 2);
  const grandTotal = round(preTaxSubtotal + taxAmount, 2);
  const grossProfit = round(preTaxSubtotal - rawMaterialCost, 2);
  const grossMarginPercent =
    preTaxSubtotal > 0 ? round((grossProfit / preTaxSubtotal) * 100, 1) : 0;
  const marginBasis: QuoteResult["marginBasis"] =
    preTaxSubtotal <= 0
      ? "empty"
      : laborTotal > 0
        ? "unverified_labor"
        : "materials_only";
  const knownGrossMarginPercent =
    marginBasis === "materials_only" ? grossMarginPercent : null;

  return {
    input: {
      items: lines,
      markupPercent,
      laborHours,
      laborRate,
      laborFlatFee,
      taxPercent,
      taxLabor,
    },
    lines,
    roomGroups,
    hasMultipleRooms,
    rawMaterialCost,
    clientMaterialTotal,
    materialMarkupAmount,
    laborTotal,
    preTaxSubtotal,
    taxableBase,
    taxAmount,
    grandTotal,
    grossProfit,
    grossMarginPercent,
    marginBasis,
    knownGrossMarginPercent,
  };
}
