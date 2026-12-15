import { describe, expect, it } from "vitest";
import { computeProjectQuote, DEFAULT_QUOTE_TAX } from "../src/engine/quote";

describe("computeProjectQuote", () => {
  it("applies US sales tax only to materials when taxLabor is false", () => {
    const res = computeProjectQuote({
      items: [{ id: "1", name: "Drywall Sheet", quantity: 10, unitLabel: "sheets", baseUnitPrice: 15 }],
      markupPercent: 0,
      laborHours: 5,
      laborRate: 100,
      laborFlatFee: 0,
      taxPercent: DEFAULT_QUOTE_TAX.us.ratePercent,
      taxLabor: DEFAULT_QUOTE_TAX.us.taxLabor,
    });

    expect(res.rawMaterialCost).toBe(150);
    expect(res.laborTotal).toBe(500);
    expect(res.taxableBase).toBe(150);
    expect(res.taxAmount).toBe(12.38);
    expect(res.grandTotal).toBe(662.38);
  });

  it("applies UK/EU VAT to both materials and labor when taxLabor is true", () => {
    const res = computeProjectQuote({
      items: [{ id: "1", name: "Plasterboard", quantity: 10, unitLabel: "sheets", baseUnitPrice: 10 }],
      markupPercent: 0,
      laborHours: 4,
      laborRate: 50,
      laborFlatFee: 100,
      taxPercent: DEFAULT_QUOTE_TAX.uk.ratePercent,
      taxLabor: DEFAULT_QUOTE_TAX.uk.taxLabor,
    });

    expect(res.clientMaterialTotal).toBe(100);
    expect(res.laborTotal).toBe(300);
    expect(res.preTaxSubtotal).toBe(400);
    expect(res.taxableBase).toBe(400);
    expect(res.taxAmount).toBe(80);
    expect(res.grandTotal).toBe(480);
  });

  it("applies material markup and calculates gross profit and margin %", () => {
    const res = computeProjectQuote({
      items: [{ id: "1", name: "2x4 Stud", quantity: 20, unitLabel: "boards", baseUnitPrice: 5 }],
      markupPercent: 20,
      laborHours: 2,
      laborRate: 90,
      laborFlatFee: 0,
      taxPercent: 0,
      taxLabor: false,
    });

    expect(res.rawMaterialCost).toBe(100);
    expect(res.lines[0]!.clientUnitPrice).toBe(6);
    expect(res.clientMaterialTotal).toBe(120);
    expect(res.materialMarkupAmount).toBe(20);
    expect(res.preTaxSubtotal).toBe(300);
    expect(res.grossProfit).toBe(200);
    expect(res.grossMarginPercent).toBe(66.7);
  });

  it("clamps negative inputs safely and handles empty items", () => {
    const res = computeProjectQuote({
      items: [],
      markupPercent: -50,
      laborHours: -4,
      laborRate: -10,
      laborFlatFee: -100,
      taxPercent: -5,
      taxLabor: true,
    });

    expect(res.rawMaterialCost).toBe(0);
    expect(res.laborTotal).toBe(0);
    expect(res.taxAmount).toBe(0);
    expect(res.grandTotal).toBe(0);
    expect(res.grossMarginPercent).toBe(0);
    expect(res.marginBasis).toBe("empty");
    expect(res.knownGrossMarginPercent).toBeNull();
  });

  it("marks marginBasis as unverified_labor when labor is billed without labor cost", () => {
    const res = computeProjectQuote({
      items: [],
      markupPercent: 15,
      laborHours: 10,
      laborRate: 85,
      laborFlatFee: 0,
      taxPercent: 0,
      taxLabor: false,
    });

    expect(res.laborTotal).toBe(850);
    expect(res.marginBasis).toBe("unverified_labor");
    expect(res.knownGrossMarginPercent).toBeNull();
  });

  it("groups multi-room quote lines with exact per-room subtotals matching project totals", () => {
    const res = computeProjectQuote({
      items: [
        { id: "1", name: "Drywall 4x8", quantity: 10, unitLabel: "sheets", baseUnitPrice: 15, room: "Kitchen" },
        { id: "2", name: "Tile Box", quantity: 8, unitLabel: "boxes", baseUnitPrice: 40, room: "Master Bath" },
        { id: "3", name: "Primer Gal", quantity: 2, unitLabel: "gal", baseUnitPrice: 30, room: "Kitchen" },
      ],
      markupPercent: 10,
      laborHours: 0,
      laborRate: 0,
      laborFlatFee: 0,
      taxPercent: 0,
      taxLabor: false,
    });

    expect(res.hasMultipleRooms).toBe(true);
    expect(res.roomGroups).toHaveLength(2);
    expect(res.roomGroups[0]!.room).toBe("Kitchen");
    expect(res.roomGroups[0]!.baseSubtotal).toBe(210);
    expect(res.roomGroups[0]!.clientSubtotal).toBe(231);
    expect(res.roomGroups[1]!.room).toBe("Master Bath");
    expect(res.roomGroups[1]!.baseSubtotal).toBe(320);
    expect(res.roomGroups[1]!.clientSubtotal).toBe(352);
    expect(res.roomGroups[0]!.clientSubtotal + res.roomGroups[1]!.clientSubtotal).toBe(
      res.clientMaterialTotal,
    );
  });
});
