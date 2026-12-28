import { describe, expect, it } from "vitest";
import { shingleTakeoff, computeRoofing, createDefaultRoofingInput } from "../src/calculators/roofing";

describe("computeRoofing", () => {
  it("applies exact pitch slope multiplier and computes US squares and bundles", () => {
    const res = computeRoofing(createDefaultRoofingInput("us")); // 6:12 pitch
    expect(res.slopeFactor).toBeCloseTo(Math.sqrt(1 + (6 / 12) ** 2), 4);
    expect(res.pitchAngleDeg).toBeCloseTo(26.6, 1);
    expect(res.scenarios.tight.bundlesOrUnits).toBeLessThanOrEqual(
      res.scenarios.recommended.bundlesOrUnits,
    );
    expect(res.scenarios.recommended.bundlesOrUnits).toBeLessThanOrEqual(
      res.scenarios.safe.bundlesOrUnits,
    );
  });

  it("adds +5% extra waste for hip roofs and warns on low-slope shingles", () => {
    const hipLow = computeRoofing({
      ...createDefaultRoofingInput("us"),
      roofType: "hip",
      pitchRisePer12: 2,
      materialType: "shingles",
    });
    expect(hipLow.activeScenario.wastePercent).toBe(15); // 10% + 5%
    expect(hipLow.warnings.some((w) => w.includes("Low slope"))).toBe(true);
  });

  it("adds OSB roof decking, starter strip, ridge vent, and pipe boots when enabled", () => {
    const res = computeRoofing({
      ...createDefaultRoofingInput("us"),
      includeDecking: true,
      includeStarterStrip: true,
      includeRidgeVent: true,
      includePipeBoots: 3,
    });
    const ids = new Set(res.materials.map((m) => m.id));
    expect(ids.has("roof-decking")).toBe(true);
    expect(ids.has("roof-starter-strip")).toBe(true);
    expect(ids.has("roof-ridge-vent")).toBe(true);
    expect(ids.has("roof-pipe-boots")).toBe(true);
    expect(res.materials.find((m) => m.id === "roof-pipe-boots")?.purchaseCount).toBe(3);
  });
});

it.each([[100,3,4],[1200,36,40],[1500,45,50],[2000,60,66]])(
  "converts %i sq ft of measured roof surface without applying pitch twice", (area,net,order) => {
    const plan = shingleTakeoff(area * 0.09290304, "us", 10);
    expect(plan.netBundles).toBe(net);
    expect(plan.orderBundles).toBe(order);
  },
);
it("applies pitch once to a 10 by 12 shed footprint", () => {
  const plan = computeRoofing({ ...createDefaultRoofingInput("us"), buildingLengthMm: 3657.6, buildingWidthMm: 3048,
    pitchRisePer12: 4, roofType: "shed", overhangMm: 0, materialType: "shingles" });
  expect(plan.activeScenario.bundlesOrUnits).toBe(5);
});
