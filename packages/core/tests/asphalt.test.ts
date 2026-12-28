import { describe, expect, it } from "vitest";
import { computeAsphalt, createDefaultAsphaltInput } from "../src/calculators/asphalt";

describe("computeAsphalt", () => {
  it("computes compacted hot-mix tonnage, truck loads, and gravel sub-base", () => {
    const res = computeAsphalt(createDefaultAsphaltInput("us"));
    expect(res.areaM2).toBeGreaterThan(40);
    expect(res.purchaseShortTonsUs).toBeGreaterThan(5);
    expect(res.truckLoads).toBeGreaterThanOrEqual(1);
    expect(res.materials.some((m) => m.id === "asphalt-subbase")).toBe(true);
    expect(res.materials.some((m) => m.id === "asphalt-geotextile")).toBe(true);
  });

  it("adds tack coat and sealer when enabled", () => {
    const res = computeAsphalt({
      ...createDefaultAsphaltInput("eu"),
      includeTackCoat: true,
      includeSealer: true,
    });
    expect(res.materials.some((m) => m.id === "asphalt-tack")).toBe(true);
    expect(res.materials.some((m) => m.id === "asphalt-sealer")).toBe(true);
  });
});

it.each([[2,0,81.8,13.5],[2.5,0,65.4,17],[2,1,54.5,20.5]])(
  "converts a 1000 sq ft driveway with %i in surface and %i in binder", (depth,binder,coverage,order) => {
    const result = computeAsphalt({ ...createDefaultAsphaltInput("us"), lengthMm: 15240, widthMm: 6096,
      wearingThicknessMm: depth * 25.4, binderThicknessMm: binder * 25.4 });
    expect(result.areaPerShortTonM2 / 0.09290304).toBeCloseTo(coverage, 1);
    expect(result.exactShortTonsUs).toBeCloseTo(1000 * (depth + binder) / 12 * 146.71 / 2000, 2);
    expect(result.purchaseShortTonsUs).toBe(order);
  },
);
