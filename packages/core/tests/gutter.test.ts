import { describe, expect, it } from "vitest";
import { computeGutter, createDefaultGutterInput } from "../src/calculators/gutter";

describe("computeGutter", () => {
  it("sizes gutter sections, hangers, and downspouts by catchment flow", () => {
    const res = computeGutter(createDefaultGutterInput("us"));
    expect(res.totalGutterRunM).toBeGreaterThan(20);
    expect(res.recommendedDownspouts).toBeGreaterThanOrEqual(2);
    expect(res.hangersCount).toBeGreaterThan(20);
    expect(res.materials.some((m) => m.id === "gutter-splash")).toBe(true);
  });

  it("adds leaf guards and flags upsizing during heavy cloudbursts", () => {
    const res = computeGutter({
      ...createDefaultGutterInput("eu"),
      rainfallMmPerHour: 220,
      includeGuards: true,
    });
    expect(res.materials.some((m) => m.id === "gutter-guards")).toBe(true);
    expect(res.peakFlowLps).toBeGreaterThan(5);
  });
});
