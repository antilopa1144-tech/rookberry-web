import {it,expect} from "vitest";
import * as c from "../src";

it("rounds US aggregate orders once, after conversion", () => {
  const r = c.computeAsphalt({...c.createDefaultAsphaltInput("us"),lengthMm:5000,widthMm:2000,gravelBaseThicknessMm:100});
  expect(r.materials.find(m=>m.id==="asphalt-subbase")?.purchaseCount).toBe(2.5);
  const small = c.computeAsphalt({...c.createDefaultAsphaltInput("us"),lengthMm:4000,widthMm:2000,gravelBaseThicknessMm:100});
  expect(small.materials.find(m=>m.id==="asphalt-subbase")?.purchaseCount).toBe(2);
});

it("uses half a cubic yard for US sand, and preserves fractional base volumes", () => {
  const r = c.computePaverPatio({...c.createDefaultPaverPatioInput("us"),patioLengthMm:4000,patioWidthMm:3000,sandDepthMm:30});
  expect(r.beddingSandVolumeM3).toBeCloseTo(.414,8);
  expect(r.materials.find(m=>m.id==="paver-bedding-sand")?.purchaseCount).toBe(2);
});

it("drains each eave independently and converts rainfall to litres per second", () => {
  const input={...c.createDefaultGutterInput("eu"),roofSides:2 as const,roofLengthMm:4000,roofSpanMm:4500,rainfallMmPerHour:100};
  const r=c.computeGutter(input);
  expect(r.recommendedDownspouts).toBe(2);
  expect(r.peakFlowLps).toBeCloseTo(.5);
  expect(c.computeGutter({...input,roofLengthMm:11001}).recommendedDownspouts).toBe(4);
});

it("does not add a ridge vent to a pyramid or select shingles below 2:12", () => {
  const base={...c.createDefaultRoofingInput("us"),roofType:"hip" as const,includeFlashing:true,includeRidgeVent:true, materialType:"shingles" as const};
  const a=c.computeRoofing({...base,buildingWidthMm:6000,buildingLengthMm:4000});
  const b=c.computeRoofing({...base,buildingWidthMm:4000,buildingLengthMm:6000});
  expect(a.rafterLengthMm).toBe(b.rafterLengthMm);
  expect(c.computeRoofing({...base,buildingWidthMm:4000,buildingLengthMm:4000}).materials.some(m=>m.id==="roof-ridge-vent")).toBe(false);
  expect(c.computeRoofing({...base,pitchRisePer12:1.99}).materials).toEqual([]);
});

it("water follows batched cement mass and spacing never exceeds the displayed rule", () => {
  const r=c.computeConcrete({...c.createDefaultConcreteInput("eu"),lengthMm:1200,widthMm:1250,thicknessMm:72,supplyMode:"self-mix",mixRatio:"1:2:3"});
  expect(r.selfMixBreakdown.waterLiters).toBe(Math.round(1.2*1.25*.072*1.10*1.54/6*1440*.5));
  expect(r.controlJointSpacingMm).toBeLessThanOrEqual(2160);
});

it("handles exact packs and a genuine fraction beyond the boundary", () => {
  expect(c.purchaseCeil(7.000000000000001)).toBe(7);
  expect(c.purchaseCeil(7.000000001)).toBe(8);
  expect(c.pickOptimalSinglePack(10,[{size:1,label:"unit"},{size:10,label:"box"}]).count).toBe(1);
});
