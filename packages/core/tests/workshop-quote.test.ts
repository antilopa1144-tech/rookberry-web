import { describe, expect, it } from "vitest";
import {
  computePartEdgeBandingMm,
  computeWorkshopQuoteDiff,
  computeWorkshopSheetQuote,
  parseCutListTable,
} from "../src/layouts/workshop-quote";

describe("workshop-quote (W2.4 & G01)", () => {
  it("computes edge banding lengths per preset", () => {
    expect(computePartEdgeBandingMm(500, 800, "none")).toBe(0);
    expect(computePartEdgeBandingMm(500, 800, "two_long")).toBe(1600);
    expect(computePartEdgeBandingMm(500, 800, "all_four")).toBe(2600);
  });

  it("matches the W2.4 benchmark for sheet cost, edge banding, setup fee, and minimum order", () => {
    const basePart = {
      id: "p1",
      label: "Door",
      widthMm: 500,
      heightMm: 500,
      edgeBanding: "all_four" as const,
    };

    const fourPcs = computeWorkshopSheetQuote({
      sheetsCount: 1,
      sheetUnitPrice: 60,
      parts: [{ ...basePart, quantity: 4 }],
      edgeBandingRatePerM: 2,
      setupFee: 10,
      minimumOrder: 80,
    });
    expect(fourPcs.edgeBandingMeters).toBe(8);
    expect(fourPcs.edgeBandingCost).toBe(16);
    expect(fourPcs.minimumApplied).toBe(false);
    expect(fourPcs.grandTotal).toBe(86);

    const threePcs = computeWorkshopSheetQuote({
      sheetsCount: 1,
      sheetUnitPrice: 60,
      parts: [{ ...basePart, quantity: 3 }],
      edgeBandingRatePerM: 2,
      setupFee: 10,
      minimumOrder: 80,
    });
    expect(threePcs.edgeBandingMeters).toBe(6);
    expect(threePcs.minimumApplied).toBe(false);
    expect(threePcs.grandTotal).toBe(82);

    const twoPcs = computeWorkshopSheetQuote({
      sheetsCount: 1,
      sheetUnitPrice: 60,
      parts: [{ ...basePart, quantity: 2 }],
      edgeBandingRatePerM: 2,
      setupFee: 10,
      minimumOrder: 80,
    });
    expect(twoPcs.edgeBandingMeters).toBe(4);
    expect(twoPcs.rawSubtotal).toBe(78);
    expect(twoPcs.minimumApplied).toBe(true);
    expect(twoPcs.grandTotal).toBe(80);
  });

  it("parses Excel TSV and CSV cut lists with headers, mixed US fractions, metric, and errors", () => {
    const tsv = [
      "Label\tWidth\tHeight\tQty\tEdge",
      'Side Panel\t23-1/2"\t30"\t2\t2 long',
      'Shelf\t34"\t11-1/4"\t3\t4 sides',
      "Bad Row\tnotadim\t20\t2",
    ].join("\n");

    const parsedUs = parseCutListTable(tsv, "imperial_frac");
    expect(parsedUs.rows).toHaveLength(2);
    expect(parsedUs.errors).toHaveLength(1);
    expect(parsedUs.rows[0]!.label).toBe("Side Panel");
    expect(parsedUs.rows[0]!.widthMm).toBeCloseTo(23.5 * 25.4, 2);
    expect(parsedUs.rows[0]!.heightMm).toBeCloseTo(30 * 25.4, 2);
    expect(parsedUs.rows[0]!.quantity).toBe(2);
    expect(parsedUs.rows[0]!.edgeBanding).toBe("two_long");
    expect(parsedUs.rows[1]!.edgeBanding).toBe("all_four");

    const metricCsv = "580, 720, 4\n400; 600; 2";
    const parsedEu = parseCutListTable(metricCsv, "metric");
    expect(parsedEu.errors).toHaveLength(0);
    expect(parsedEu.rows).toHaveLength(2);
    expect(parsedEu.rows[0]!.widthMm).toBe(580);
    expect(parsedEu.rows[1]!.quantity).toBe(2);
  });

  it("computes exact revision deltas between saved and edited workshop quotes (W2.3)", () => {
    const rev1 = computeWorkshopSheetQuote({
      sheetsCount: 1,
      sheetUnitPrice: 60,
      parts: [{ id: "p1", label: "Door", widthMm: 500, heightMm: 500, quantity: 2, edgeBanding: "all_four" }],
      edgeBandingRatePerM: 2,
      setupFee: 10,
      minimumOrder: 80,
    });
    const rev2 = computeWorkshopSheetQuote({
      sheetsCount: 2,
      sheetUnitPrice: 60,
      parts: [{ id: "p1", label: "Door", widthMm: 500, heightMm: 500, quantity: 4, edgeBanding: "all_four" }],
      edgeBandingRatePerM: 2,
      setupFee: 10,
      minimumOrder: 80,
    });

    const diff = computeWorkshopQuoteDiff(rev1, rev2);
    expect(diff.hasChanges).toBe(true);
    expect(diff.sheetsDelta).toBe(1);
    expect(diff.edgeBandingMetersDelta).toBe(4);
    expect(diff.grandTotalDelta).toBe(66); // $80 -> $146
    expect(diff.minimumAppliedChanged).toBe(true);

    const same = computeWorkshopQuoteDiff(rev2, rev2);
    expect(same.hasChanges).toBe(false);
  });
});
