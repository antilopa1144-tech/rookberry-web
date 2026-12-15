import { describe, expect, it } from "vitest";
import { computeFraming, createDefaultFramingInput } from "../src/calculators/framing";

describe("computeFraming", () => {
  it("computes US 2x6 framing studs, headers, board feet, and sheathing", () => {
    const res = computeFraming(createDefaultFramingInput("us"));
    expect(res.kingStudCount).toBe(4);
    expect(res.jackStudCount).toBe(4);
    expect(res.totalBoardFeet).toBeGreaterThan(100);
    expect(res.sheathingSheets).toBeGreaterThan(0);
    expect(res.materials.some((m) => m.id === "frame-headers")).toBe(true);
  });

  it("matches EU 4000 mm wall studs to 4200 mm stock instead of truncating to 3000 mm", () => {
    const base = createDefaultFramingInput("eu");
    const res = computeFraming({
      ...base,
      wallHeightMm: 4000,
      openings: [],
    });

    expect(res.studLengthMm).toBeCloseTo(3885.7, 1);
    expect(res.studStockLenMm).toBe(4200);
    expect(res.exceedsStockLength).toBe(false);
    expect(res.materials.some((m) => m.id === "frame-studs" && m.name.includes("4.2 m"))).toBe(true);
  });

  it("blocks impossible single-piece stud orders above 4800 mm EU stock", () => {
    const base = createDefaultFramingInput("eu");
    const res = computeFraming({
      ...base,
      wallHeightMm: 5000,
      openings: [],
    });

    expect(res.studLengthMm).toBeCloseTo(4885.7, 1);
    expect(res.studStockLenMm).toBeNull();
    expect(res.exceedsStockLength).toBe(true);
    expect(res.materials).toEqual([]);
    expect(res.warnings.length).toBeGreaterThan(0);
  });
});
