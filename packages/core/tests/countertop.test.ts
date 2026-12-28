import { describe, expect, it } from "vitest";
import {
  computeCountertop,
  createDefaultCountertopInput,
} from "../src/calculators/countertop";

describe("computeCountertop", () => {
  it("computes US L-shape quartz countertop without double-counting corners plus island and backsplash", () => {
    const input = createDefaultCountertopInput("us", "imperial_frac");
    const res = computeCountertop(input);

    // Main 3048x648 = 1.975 m², Left net (2134-648)x648 = 0.963 m² -> ~2.938 m²
    expect(res.countertopAreaM2).toBeCloseTo(2.94, 1);
    // Island 1829x914 = 1.672 m²
    expect(res.islandAreaM2).toBeCloseTo(1.67, 1);
    expect(res.totalSurfaceAreaM2).toBeCloseTo(4.61, 1);
    expect(res.slabsToOrder).toBeGreaterThanOrEqual(2);
    expect(res.backsplashBoxes).toBeGreaterThanOrEqual(3);
    expect(res.polishedEdgeM).toBeGreaterThan(8);
  });

  it("handles U-shape EU worktop lengths and disables backsplash cleanly", () => {
    const base = createDefaultCountertopInput("eu", "metric");
    const res = computeCountertop({
      ...base,
      presetId: "eu-butcher-oak",
      layout: "u_shape",
      includeIsland: false,
      includeBacksplash: false,
    });

    expect(res.islandAreaM2).toBe(0);
    expect(res.backsplashAreaM2).toBe(0);
    expect(res.backsplashBoxes).toBe(0);
    expect(res.slabsToOrder).toBeGreaterThanOrEqual(2);
    expect(res.materials.some((m) => m.id === "backsplash-tile")).toBe(false);
    expect(res.seamCount).toBe(2);
    expect(res.materials.some((m) => m.id === "countertop-seams")).toBe(true);
  });

  it("handles edge profile fabrication, plywood substrate, and sealer options", () => {
    const base = createDefaultCountertopInput("us", "imperial_frac");
    const res = computeCountertop({
      ...base,
      edgeProfile: "mitered_waterfall",
      includeFabricationFees: true,
      includeSubstrate: true,
      includeSealer: true,
    });

    expect(res.substrateSheets).toBeGreaterThanOrEqual(2);
    expect(res.sealerBottles).toBeGreaterThanOrEqual(1);
    expect(res.materials.some((m) => m.id === "countertop-edge-fab")).toBe(true);
    expect(res.materials.some((m) => m.id === "countertop-cutout-fab")).toBe(true);
    expect(res.materials.some((m) => m.id === "countertop-substrate")).toBe(true);
    expect(res.materials.some((m) => m.id === "countertop-sealer")).toBe(true);
  });
});

it.each([["straight",20,15,120,135,2],["l_shape",32,27,216,242,4]] as const)(
  "separates wall tile and counter overlap in a %s kitchen", (layout,area,wall,net,order,boxes) => {
    const input = { ...createDefaultCountertopInput("us", "imperial_frac"), layout, mainRunMm: 3048,
      leftWingMm: 2438.4, depthMm: 609.6, includeIsland: false, includeBacksplash: true };
    const plan = computeCountertop(input);
    expect(plan.countertopAreaM2 / 0.09290304).toBeCloseTo(area);
    expect(plan.backsplashAreaM2 / 0.09290304).toBeCloseTo(wall);
    expect(plan.subwayTiles).toEqual({ net, order });
    expect(plan.backsplashBoxes).toBe(boxes);
    expect(computeCountertop({ ...input, includeBacksplash: false }).subwayTiles.order).toBe(0);
  },
);
