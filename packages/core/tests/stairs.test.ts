import { describe, expect, it } from "vitest";
import { computeStairs, createDefaultStairInput } from "../src/layouts/stairs";

describe("computeStairs", () => {
  it("computes IRC-compliant US deck stairs and bottom-riser tread deduction", () => {
    const res = computeStairs(createDefaultStairInput("us")); // 36" total rise
    expect(res.riserCount).toBe(5);
    expect(res.treadCount).toBe(4);
    expect(res.actualRiserMm).toBeCloseTo(36 * 25.4 / 5, 1);
    expect(res.bottomRiserCutMm).toBeCloseTo(res.actualRiserMm - 25.4, 1);
    expect(res.allCodesPassed).toBe(true);
    expect(res.stringerCount).toBeGreaterThanOrEqual(4);
  });

  it("flags code failures when riser exceeds IRC/DIN limits or throat is too thin", () => {
    const bad = computeStairs({
      ...createDefaultStairInput("us"),
      totalRiseMm: 1200,
      stepCountOverride: 4, // 300mm rise -> violates IRC max 196.85mm
      stringerStockWidthMm: 184, // narrow 2x8 -> thin throat
    });
    expect(bad.allCodesPassed).toBe(false);
    expect(bad.warnings.length).toBeGreaterThanOrEqual(1);
  });

  it("includes graspable handrails and poured concrete landing pad when enabled", () => {
    const res = computeStairs({
      ...createDefaultStairInput("us"),
      includeHandrail: true,
      handrailSides: 2,
      includeLandingPad: true,
    });
    expect(res.handrailLengthMm).toBeGreaterThan(2000);
    expect(res.landingPadBags).toBeGreaterThanOrEqual(4);
    expect(res.materials.some((m) => m.id === "stair-handrail")).toBe(true);
    expect(res.materials.some((m) => m.id === "stair-landing-pad")).toBe(true);
  });
});
