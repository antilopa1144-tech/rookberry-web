import { describe, expect, it } from "vitest";
import { computeInsulation, createDefaultInsulationInput, MM_PER_FOOT } from "../src";

describe("Insulation R-Value, Batts & Blown-In Engine", () => {
  it("converts US R-value to SI RSI and U-value accurately", () => {
    const base = createDefaultInsulationInput("us");
    const res = computeInsulation({
      ...base,
      specId: "us-batt-r19",
    });

    expect(res.rValueUs).toBe(19);
    expect(res.rValueSi).toBeCloseTo(3.35, 2);
    expect(res.uValueWm2K).toBeCloseTo(0.299, 2);
  });

  it("deducts openings and wood framing factor for US wall batts and rounds bags upward", () => {
    const base = createDefaultInsulationInput("us");
    const res = computeInsulation({
      ...base,
      application: "wall",
      specId: "us-batt-r13",
      areaLengthMm: 20 * MM_PER_FOOT,
      areaWidthMm: 8 * MM_PER_FOOT,
      openingsAreaM2: 1.86, // ~20 sq ft
      cavitySpacingMm: 16 * 25.4,
      cavityDepthMm: 89,
    });

    // 160 sq ft = 14.86 m2 -> net ~13.0 m2 -> x0.86 = ~11.18 m2 -> +10% = ~12.3 m2 / 3.72 = 4 bags
    expect(res.framingFactorUsed).toBe(0.14);
    expect(res.activeScenario.purchasePacks).toBe(4);
  });

  it("calculates US R-49 blown cellulose attic bags without framing deduction", () => {
    const base = createDefaultInsulationInput("us");
    const res = computeInsulation({
      ...base,
      application: "attic_floor",
      method: "blown_cellulose",
      specId: "us-blown-cell-r49",
      areaLengthMm: 30 * MM_PER_FOOT,
      areaWidthMm: 20 * MM_PER_FOOT,
      openingsAreaM2: 0,
      includeVaporBarrier: false,
    });

    expect(res.framingFactorUsed).toBe(0);
    expect(res.activeScenario.purchasePacks).toBeGreaterThanOrEqual(36);
    expect(res.materials.some((m) => m.id === "insul-vapor")).toBe(false);
  });

  it("calculates UK/EU metric mineral wool rolls, vapor barrier, and monotonic scenarios", () => {
    const base = createDefaultInsulationInput("eu");
    const res = computeInsulation({
      ...base,
      application: "cathedral_ceiling",
      specId: "eu-mw-160",
      areaLengthMm: 10_000,
      areaWidthMm: 6_000,
      includeVaporBarrier: true,
    });

    expect(res.grossAreaM2).toBe(60);
    expect(res.materials.some((m) => m.id === "insul-vapor")).toBe(true);
    const [tight, rec, safe] = res.scenarios;
    expect(tight!.purchasePacks).toBeLessThanOrEqual(rec!.purchasePacks);
    expect(rec!.purchasePacks).toBeLessThanOrEqual(safe!.purchasePacks);
    expect(res.materials.some((m) => m.id === "insul-air-seal")).toBe(true);
    expect(res.materials.some((m) => m.id === "insul-baffles")).toBe(true);
  });
});

it("keeps package coverage tied to its product when changing insulation", () => {
  const input = { ...createDefaultInsulationInput("us"), areaLengthMm: 40 * MM_PER_FOOT, areaWidthMm: 25 * MM_PER_FOOT,
    application: "attic_floor" as const, method: "batts" as const, specId: "us-batt-r30" };
  expect(computeInsulation(input).activeScenario.purchasePacks).toBe(36);
  for (const [area,count] of [[40,28],[50,22],[100,11]] as const) {
    const packageOverride = { specId: input.specId, coverageM2: area * 0.09290304, unit: "roll" as const };
    const plan = computeInsulation({ ...input, packageOverride });
    expect(plan.activeScenario.purchasePacks).toBe(count);
    expect(plan.materials[0]!.purchaseUnitLabel).toBe("rolls");
    expect(computeInsulation({ ...input, packageOverride, specId: "us-batt-r13" }).spec.packUnitLabel).toBe("bag");
  }
});
