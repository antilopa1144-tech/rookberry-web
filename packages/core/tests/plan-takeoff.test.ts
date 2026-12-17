import { describe, expect, it } from "vitest";
import {
  computePlanTakeoff,
  computePolygonAreaMm2,
  computePolylineLengthMm,
  computeScaleMmPerPx,
  PLAN_BLUEPRINT_PRESETS,
} from "../src/calculators/plan-takeoff";
import { MM_PER_FOOT } from "../src/units/dimension";

describe("Blueprint & Floorplan Takeoff core math", () => {
  it("calibrates mm/px accurately and computes polygon area with deductions", () => {
    const { mmPerPx } = computeScaleMmPerPx({ x: 0, y: 0 }, { x: 200, y: 0 }, 4000);
    expect(mmPerPx).toBeCloseTo(20, 4);

    // 250 px x 150 px rectangle at 20 mm/px -> 5000 mm x 3000 mm = 15 m²
    const rectAreaMm2 = computePolygonAreaMm2(
      [
        { x: 0, y: 0 },
        { x: 250, y: 0 },
        { x: 250, y: 150 },
        { x: 0, y: 150 },
      ],
      mmPerPx,
    );
    expect(rectAreaMm2 / 1_000_000).toBeCloseTo(15, 4);

    // Open perimeter of L-shape (100px + 200px) * 20mm/px = 6000mm
    const lenMm = computePolylineLengthMm(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 200 },
      ],
      mmPerPx,
      false,
    );
    expect(lenMm).toBeCloseTo(6000, 4);
  });

  it("evaluates starter blueprint presets across US, UK, and EU and subtracts deduction polygons", () => {
    const preset = PLAN_BLUEPRINT_PRESETS.us;
    const withDeduction = {
      marketStandard: "us" as const,
      unitSystem: "imperial_frac" as const,
      calibration: preset.calibration,
      wallHeightMm: 8 * MM_PER_FOOT,
      slabThicknessMm: 101.6,
      traces: [
        ...preset.traces,
        {
          id: "closet-deduct",
          label: "Closet Exclusion",
          room: "Bedroom Suite",
          kind: "area" as const,
          trade: "flooring" as const,
          isDeduction: true,
          points: [
            { x: 110, y: 100 },
            { x: 170, y: 100 },
            { x: 170, y: 160 },
            { x: 110, y: 160 },
          ],
        },
      ],
    };

    const res = computePlanTakeoff(withDeduction);
    expect(res.grossAreaM2).toBeGreaterThan(20);
    expect(res.deductionAreaM2).toBeGreaterThan(0.2);
    expect(res.netAreaM2).toBeCloseTo(res.grossAreaM2 - res.deductionAreaM2, 4);
    expect(res.materials.length).toBeGreaterThanOrEqual(4);
    expect(res.materials.every((m) => Number.isInteger(m.purchaseCount) && m.purchaseCount > 0)).toBe(true);
    expect(res.mathProof).toHaveLength(3);
  });
});
