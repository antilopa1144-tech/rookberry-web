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
