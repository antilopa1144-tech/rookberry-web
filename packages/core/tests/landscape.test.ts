import { describe, expect, it } from "vitest";
import { computeLandscape, createDefaultLandscapeInput } from "../src/calculators/landscape";

describe("computeLandscape", () => {
  it("sums rectangular and circular beds accurately and computes bags + weight", () => {
    const res = computeLandscape(createDefaultLandscapeInput("us"));
    expect(res.totalAreaM2).toBeGreaterThan(10);
    expect(res.exactVolumeM3).toBeGreaterThan(0.7);
    expect(res.scenarios.tight.bagsCount).toBeLessThanOrEqual(
      res.scenarios.recommended.bagsCount,
    );
    expect(res.scenarios.recommended.bagsCount).toBeLessThanOrEqual(
      res.scenarios.safe.bagsCount,
    );
    expect(res.materials.some((m) => m.id === "landscape-fabric")).toBe(true);
  });

  it("adds compaction volume and perimeter edging kit when enabled", () => {
    const base = createDefaultLandscapeInput("uk");
    const res = computeLandscape({
      ...base,
      compactionPercent: 20,
      includeEdging: true,
    });
    expect(res.perimeterM).toBeGreaterThan(10);
    expect(res.materials.some((m) => m.id === "landscape-edging")).toBe(true);
  });
});

it.each([[100,13,16],[200,25,31],[500,63,76]])("keeps the %i sq ft mulch layer separate from order allowances", (area,layer,order) => {
  const result = computeLandscape({ ...createDefaultLandscapeInput("us"), materialId: "mulch", compactionPercent: 10,
    scenario: "recommended", beds: [{ id: "bed", label: "Bed", shape: "rectangle", diameterMm: 500,
      lengthMm: area / 10 * 304.8, widthMm: 3048, depthMm: 76.2 }] });
  expect(result.layerVolumeM3).toBeCloseTo(area * 0.25 * 0.028316846592, 9);
  expect(result.layerBags).toBe(layer);
  expect(result.activeScenario.bagsCount).toBe(order);
});
