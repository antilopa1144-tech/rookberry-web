import { describe, expect, it } from "vitest";
import { computeLighting, createDefaultLightingInput } from "../src/layouts/lighting";

describe("computeLighting", () => {
  it("places recessed fixtures symmetrically with target lux met", () => {
    const res = computeLighting(createDefaultLightingInput("us"));
    expect(res.actualCount).toBeGreaterThanOrEqual(4);
    expect(res.points).toHaveLength(res.actualCount);
    expect(res.achievedLux).toBeGreaterThanOrEqual(res.targetLux * 0.85);
    expect(res.wallOffsetXmm).toBeCloseTo(res.spacingXmm / 2, 0);
  });

  it("preserves unique fixture coordinates and flags grid conflict on 1500 mm 12x1 density", () => {
    const base = createDefaultLightingInput("eu");
    const res = computeLighting({
      ...base,
      roomLengthMm: 1500,
      roomWidthMm: 2000,
      columnsOverride: 12,
      rowsOverride: 1,
    });

    expect(res.actualCount).toBe(12);
    expect(res.points).toHaveLength(12);
    const uniqueCoords = new Set(res.points.map((p) => `${p.xMm},${p.yMm}`));
    expect(uniqueCoords.size).toBe(12);
    expect(res.layoutConflict).toBe(true);
    expect(res.warnings.some((w) => w.includes("minimum fixture cutout spacing"))).toBe(true);
  });

  it("omits dimmer switch or wiring roll when toggled off", () => {
    const res = computeLighting({
      ...createDefaultLightingInput("us"),
      includeDimmerSwitch: false,
      includeWiringRomex: false,
    });
    expect(res.materials.some((m) => m.id === "light-dimmer")).toBe(false);
    expect(res.materials.some((m) => m.id === "light-wire")).toBe(false);
  });
});
