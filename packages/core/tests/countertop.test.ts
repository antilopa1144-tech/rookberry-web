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
  });
});
