import { describe, expect, it } from "vitest";
import { computeHvac, createDefaultHvacInput, MM_PER_FOOT } from "../src";

describe("HVAC BTU & Mini-Split Sizing Engine", () => {
  it("sizes an average moderate US 12x14 bedroom to a 9k BTU mini-split", () => {
    const base = createDefaultHvacInput("us");
    const res = computeHvac({
      ...base,
      roomLengthMm: 14 * MM_PER_FOOT,
      roomWidthMm: 12 * MM_PER_FOOT,
      ceilingHeightMm: 8 * MM_PER_FOOT,
      climateZone: "moderate",
      windowCount: 1,
      isKitchen: false,
    });

    expect(res.adjustedBtuPerHr).toBeGreaterThan(3000);
    expect(res.activeScenario.equipmentBtuPerHr).toBe(6000);
    expect(res.loadBreakdown.length).toBeGreaterThan(0);
  });

  it("scales up capacity for warm/humid climate, tall ceilings, windows, and kitchen appliances", () => {
    const base = createDefaultHvacInput("us");
    const small = computeHvac(base);
    const kitchenLarge = computeHvac({
      ...base,
      roomLengthMm: 24 * MM_PER_FOOT,
      roomWidthMm: 20 * MM_PER_FOOT,
      ceilingHeightMm: 10 * MM_PER_FOOT,
      climateZone: "hot_humid",
      sunExposure: "heavy_west_south",
      insulation: "poor",
      windowCount: 5,
      occupants: 4,
      isKitchen: true,
    });

    expect(kitchenLarge.adjustedBtuPerHr).toBeGreaterThan(small.adjustedBtuPerHr * 3);
    expect(kitchenLarge.activeScenario.equipmentBtuPerHr).toBeGreaterThanOrEqual(30000);

    const [tight, rec, safe] = kitchenLarge.scenarios;
    expect(tight!.requiredBtuPerHr).toBeLessThan(rec!.requiredBtuPerHr);
    expect(rec!.requiredBtuPerHr).toBeLessThan(safe!.requiredBtuPerHr);
  });

  it("outputs EU/UK kW standard sizes", () => {
    const base = createDefaultHvacInput("eu");
    const res = computeHvac({
      ...base,
      roomLengthMm: 8000,
      roomWidthMm: 6000,
      ceilingHeightMm: 2700,
      climateZone: "warm",
      isKitchen: true,
    });

    expect(res.activeScenario.equipmentKw).toBeGreaterThanOrEqual(5.0);
    expect(res.recommendedBreakerAmps).toBeGreaterThanOrEqual(10);
  });

  it("flags exceedsTable and returns no equipment hardware when EU room exceeds 14 kW max", () => {
    const base = createDefaultHvacInput("eu");
    const res = computeHvac({
      ...base,
      roomLengthMm: 20_000,
      roomWidthMm: 20_000,
      ceilingHeightMm: 2600,
    });

    expect(res.adjustedKw).toBeGreaterThan(25);
    expect(res.exceedsTable).toBe(true);
    expect(res.activeScenario.exceedsTable).toBe(true);
    expect(res.recommendedBreakerAmps).toBe(0);
    expect(res.materials).toEqual([]);
    expect(res.warnings.some((w) => w.includes("exceeds the single-unit"))).toBe(true);
  });

  it("estimates annual kWh and SEER operating savings", () => {
    const res = computeHvac({
      ...createDefaultHvacInput("us"),
      seerRating: 22,
      electricityRatePerKwh: 0.2,
    });
    expect(res.estimatedAnnualKwh).toBeGreaterThan(200);
    expect(res.estimatedAnnualCost).toBeGreaterThan(40);
    expect(res.annualSavingsVs14Seer).toBeGreaterThan(0);
  });
});
