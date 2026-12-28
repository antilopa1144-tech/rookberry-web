import { describe, expect, it } from "vitest";
import { computePaint, createDefaultPaintInput } from "../src/calculators/paint";

describe("computePaint", () => {
  it("selects optimal US gallon/quart cans and includes ceiling & accent options", () => {
    const res = computePaint({
      ...createDefaultPaintInput("us"),
      accentWall: true,
      includePrimer: true,
      surfaceTexture: "textured",
    });
    expect(res.wallPaintPlan.totalContainers).toBeGreaterThanOrEqual(1);
    expect(res.materials.some((m) => m.id === "paint-accent")).toBe(true);
    expect(res.materials.some((m) => m.id === "paint-ceiling")).toBe(true);
    expect(res.materials.some((m) => m.id === "paint-primer")).toBe(true);
  });

  it("A07: leaves container prices unset and reports total volume", () => {
    const smallRoom = computePaint({
      ...createDefaultPaintInput("us", "imperial_frac"),
      roomLengthMm: 3000,
      roomWidthMm: 3000,
      wallHeightMm: 2400,
      coats: 1,
      doorCount: 0,
      windowCount: 0,
      includeCeiling: false,
      includePrimer: false,
      accentWall: false,
    });
    const bigRoom = computePaint({
      ...smallRoom.input,
      roomLengthMm: 10000,
      roomWidthMm: 10000,
      coats: 2,
    });

    const smallWall = smallRoom.materials.find((m) => m.id === "paint-walls")!;
    const bigWall = bigRoom.materials.find((m) => m.id === "paint-walls")!;
    expect([bigWall.defaultUnitPrice, smallWall.defaultUnitPrice]).toEqual([0, 0]);
    expect(bigWall.subtitle.toLowerCase()).toContain("total");
  });

  it("adds trim enamel and satin/stain-blocking metadata when configured", () => {
    const res = computePaint({
      ...createDefaultPaintInput("us"),
      sheen: "satin",
      includePrimer: true,
      primerType: "stain_blocking",
      includeTrimPaint: true,
    });
    expect(res.materials.find((m) => m.id === "paint-walls")?.name).toContain("satin");
    expect(res.materials.find((m) => m.id === "paint-primer")?.name).toContain("Stain-Blocking");
    expect(res.materials.some((m) => m.id === "paint-trim")).toBe(true);
  });
});

it.each([[10,12,352],[12,14,416],[20,20,640]])("compares label coverage on %i by %i ft walls", (l,w,area) => {
  const input = { ...createDefaultPaintInput("us"), roomLengthMm: l * 304.8, roomWidthMm: w * 304.8,
    wallHeightMm: 2438.4, doorCount: 0, windowCount: 0, accentWall: false, surfaceTexture: "smooth" as const,
    scenario: "recommended" as const, finishCoverageM2PerL: 350 * 0.09290304 / 3.785411784 };
  for (const coats of [1,2,3] as const) {
    const res = computePaint({ ...input, coats });
    const expected = area * coats * 1.1 / 350 * 3.785411784;
    expect(res.wallPaintLiters).toBeCloseTo(expected, 10);
    expect(res.wallPaintPlan.totalVolume).toBeCloseTo(Math.ceil(expected / 0.946352946) * 0.946352946, 10);
    if (area === 352 && coats === 2) expect(res.wallPaintPlan.displayName).toBe("2 × 1 gal + 1 qt");
    expect(res.wallPaintPlan.totalVolume).toBeGreaterThanOrEqual(expected - 1e-8);
  }
});
