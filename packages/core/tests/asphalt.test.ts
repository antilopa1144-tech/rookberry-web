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
