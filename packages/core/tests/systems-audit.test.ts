import { it, expect } from "vitest";
import { createDefaultStairInput, computeStairs, computeHvac, createDefaultHvacInput, computeWireGauge, createDefaultWireGaugeInput } from "../src";

it("checks private stair pitch and rise/going bounds without permitting extra fractions", () => {
  const input = { ...createDefaultStairInput("uk"), stepCountOverride: 5 };
  for (const [height,run,id,pass] of [[1100,220,"pitch",false],[1100,300,"riser",true],[1101,300,"riser",false],[900,301,"tread",false],[900,219.9,"tread",false]] as const) {
    const r = computeStairs({...input,totalRiseMm:height,treadRunMm:run});
    expect(r.codeChecks.find(c=>c.id===id)?.passed).toBe(pass);
  }
  expect(computeStairs({...input, stairWidthMm:4000}).materials).toHaveLength(0);
});

it("uses distinct high temperature bands and no undersized fallback protection", () => {
  for (const market of ["us","uk","eu"] as const) {
    const base = createDefaultWireGaugeInput(market);
    expect(computeWireGauge({...base,ambientTempC:60}).tempDeratingFactor).toBe(market==="us"?.58:.50);
    for (const loadAmps of [10,19,23,31,42,51,62,65,80,98,121,180,226,250,251]) {
      const r = computeWireGauge({...base, loadAmps, continuousLoad:false, oneWayLengthMm:1200});
      if (r.recommendedSize) {
        expect(r.recommendedAmpacity).toBeGreaterThanOrEqual(r.breakerRatingAmps);
        expect(r.breakerRatingAmps).toBeGreaterThanOrEqual(loadAmps);
      } else {
        expect(r.breakerRatingAmps).toBe(0);
        expect(r.materials).toEqual([]);
      }
    }
  }
});

it("covers the buffered HVAC load and distinguishes absent and zero tariffs", () => {
  for (const market of ["us","uk","eu"] as const) {
    const base = createDefaultHvacInput(market);
    expect(computeHvac(base).estimatedAnnualCost).toBeNull();
    expect(computeHvac({...base,electricityRatePerKwh:0}).estimatedAnnualCost).toBe(0);
    for (let roomLengthMm=1500;roomLengthMm<40000;roomLengthMm+=127) {
      for (const row of computeHvac({...base,roomLengthMm}).scenarios) {
        if (!row.exceedsTable) expect(row.equipmentBtuPerHr).toBeGreaterThanOrEqual(row.requiredBtuPerHr);
      }
    }
  }
});
