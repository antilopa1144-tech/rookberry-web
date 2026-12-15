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

  it("A07: scales default container unit price by actual bucket size and reports total volume", () => {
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
    expect(bigWall.defaultUnitPrice).toBeGreaterThan(smallWall.defaultUnitPrice);
    expect(bigWall.subtitle.toLowerCase()).toContain("total");
  });
});
