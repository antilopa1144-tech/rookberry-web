import { describe, expect, it } from "vitest";
import { calculateLinearCutLayout } from "../src/layouts/linear-cut";

describe("calculateLinearCutLayout", () => {
  it("packs parts efficiently with kerf and detects reusable offcuts", () => {
    const result = calculateLinearCutLayout({
      stockLengthMm: 2438.4, // 8 ft
      sawKerfMm: 3.175, // 1/8 in
      reusableOffcutMm: 304.8, // 12 in
      parts: [
        { id: "a", label: "Rail", lengthMm: 1200, quantity: 2 },
        { id: "b", label: "Brace", lengthMm: 500, quantity: 2 },
      ],
    });

    expect(result.errors).toHaveLength(0);
    expect(result.partCount).toBe(4);
    expect(result.stockCount).toBe(2);
    expect(result.wastePercent).toBeGreaterThan(0);
    expect(result.wastePercent).toBeLessThan(35);
    expect(result.reusableOffcuts).toBeGreaterThanOrEqual(1);
  });

  it("reports an error when a part exceeds stock length", () => {
    const result = calculateLinearCutLayout({
      stockLengthMm: 2400,
      sawKerfMm: 3,
      reusableOffcutMm: 300,
      parts: [{ id: "long", label: "Ridge Beam", lengthMm: 3100, quantity: 1 }],
    });

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain("Ridge Beam");
    expect(result.stockCount).toBe(0);
  });

  it("uses exact search to pack 600, 500, 300, 200x3 on 1006 mm stock with 3 mm kerf into 2 boards", () => {
    const result = calculateLinearCutLayout({
      stockLengthMm: 1006,
      sawKerfMm: 3,
      reusableOffcutMm: 150,
      parts: [
        { id: "p1", label: "A", lengthMm: 600, quantity: 1 },
        { id: "p2", label: "B", lengthMm: 500, quantity: 1 },
        { id: "p3", label: "C", lengthMm: 300, quantity: 1 },
        { id: "p4", label: "D", lengthMm: 200, quantity: 3 },
      ],
    });

    expect(result.errors).toHaveLength(0);
    expect(result.stockCount).toBe(2);
    expect(result.partCount).toBe(6);
    for (const board of result.stock) {
      expect(board.usedMm).toBeLessThanOrEqual(1006.01);
    }
  });

  it("collects salvageable offcuts >= 300 mm and honors miter kerf extra allowance", () => {
    const res = calculateLinearCutLayout({
      stockLengthMm: 2400,
      sawKerfMm: 3,
      miterKerfExtraMm: 4,
      reusableOffcutMm: 300,
      parts: [
        { id: "m1", label: "Trim", lengthMm: 1000, quantity: 2 },
      ],
    });
    expect(res.stockCount).toBe(1);
    expect(res.salvageableOffcutList.length).toBe(1);
    expect(res.salvageableOffcutList[0]!.lengthMm).toBeGreaterThan(350);
  });
});
