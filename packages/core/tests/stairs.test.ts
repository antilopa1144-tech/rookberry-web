import { describe, expect, it } from "vitest";
import { computeStairs, createDefaultStairInput } from "../src/layouts/stairs";

describe("computeStairs", () => {
  it.each([[36, 16, 4], [36, 12, 4], [48, 16, 4], [48, 12, 5], [48, 9, 7], [48.01, 12, 6]])(
    "distributes supports across %i inches with a %i inch limit", (width, limit, count) => {
      const plan = computeStairs({ ...createDefaultStairInput("us"), stairWidthMm: width * 25.4, stringerSpacingMm: limit * 25.4 });
      expect(plan.stringerCount).toBe(count);
      expect(plan.layoutIntervalMm * (count - 1)).toBeCloseTo(width * 25.4);
      expect(plan.layoutIntervalMm).toBeLessThanOrEqual(limit * 25.4 + 1e-8);
      expect(plan.materials[0]?.purchaseCount).toBe(count);
    },
  );

  it.each([[30, 4], [36, 5], [48, 7], [84, 12], [96, 13], [120, 17]])(
    "uses the upper landing as the final step for a %i inch rise", (rise, count) => {
      const plan = computeStairs({ ...createDefaultStairInput("us"), totalRiseMm: rise * 25.4 });
      expect(plan.riserCount).toBe(count);
      expect(plan.treadCount).toBe(count - 1);
      expect(plan.totalRunMm).toBeCloseTo((count - 1) * 10.5 * 25.4);
      if (rise === 120) expect(plan.materials).toHaveLength(0);
    },
  );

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
