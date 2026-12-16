import { describe, expect, it } from "vitest";
import {
  computeFlooring,
  createDefaultFlooringInput,
} from "../src/calculators/flooring";

describe("computeFlooring", () => {
  it("computes US LVP boxes, waste scenarios, transitions, and quarter-round", () => {
    const input = createDefaultFlooringInput("us", "imperial_frac");
    // 16 ft (4877 mm) x 12 ft (3658 mm) = 17.84 m² (~192 sq ft)
    const res = computeFlooring(input);

    expect(res.netAreaM2).toBeCloseTo(17.84, 1);
    // 17.84 * 1.10 / 1.858 = 10.56 -> 11 boxes recommended
    expect(res.boxesToOrder).toBe(11);
    expect(res.scenarios.tight.purchaseQuantity).toBeLessThanOrEqual(
      res.scenarios.recommended.purchaseQuantity,
    );
    expect(res.scenarios.safe.purchaseQuantity).toBeGreaterThanOrEqual(
      res.scenarios.recommended.purchaseQuantity,
    );
    expect(res.transitionStrips).toBe(2);
    expect(res.quarterRoundSticks).toBeGreaterThan(0);
    expect(res.pieces.length).toBeGreaterThan(40);
    expect(res.wholePiecesCount).toBeGreaterThan(0);
    expect(res.cutPiecesCount).toBeGreaterThan(0);
    expect(res.wholePiecesCount + res.cutPiecesCount).toBe(res.pieces.length);
    expect(res.proofSteps.length).toBeGreaterThanOrEqual(4);
  });

  it("handles L-shape cutout, herringbone waste, and UK/EU metric packs", () => {
    const base = createDefaultFlooringInput("eu", "metric");
    const rectRes = computeFlooring({
      ...base,
      roomShape: "rect",
      pattern: "random",
      includeUnderlayment: true,
    });
    const lRes = computeFlooring({
      ...base,
      roomShape: "l_shape",
      cutoutLengthMm: 1600,
      cutoutWidthMm: 1200,
      pattern: "herringbone",
      includeUnderlayment: true,
    });

    expect(lRes.netAreaM2).toBeLessThan(rectRes.netAreaM2);
    expect(lRes.activeScenario.wastePercent).toBe(20);
    expect(lRes.underlaymentRolls).toBeGreaterThanOrEqual(1);
    expect(lRes.materials.some((m) => m.id === "flooring-underlayment")).toBe(true);
  });

  it("includes 6-mil vapor barrier, self-leveler bags, and stair nosings when enabled", () => {
    const res = computeFlooring({
      ...createDefaultFlooringInput("us", "imperial_frac"),
      includeVaporBarrier: true,
      includeSelfLeveler: true,
      stairNosingCount: 5,
    });
    const ids = new Set(res.materials.map((m) => m.id));
    expect(ids.has("flooring-vapor-barrier")).toBe(true);
    expect(ids.has("flooring-self-leveler")).toBe(true);
    expect(ids.has("flooring-stair-nosings")).toBe(true);
    expect(res.materials.find((m) => m.id === "flooring-stair-nosings")?.purchaseCount).toBe(5);
  });
});
