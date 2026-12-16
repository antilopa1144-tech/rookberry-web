import { describe, expect, it } from "vitest";
import {
  computeRoomProject,
  createDefaultRoomProjectInput,
  decodeShareState,
} from "../src";

describe("computeRoomProject (Single Measurement -> 8 Connected Trades)", () => {
  it("computes all 8 connected trades from one shared US room geometry", () => {
    const base = createDefaultRoomProjectInput("us", "imperial_frac");
    const allEight = computeRoomProject({
      ...base,
      trades: {
        framing: true,
        drywall: true,
        insulation: true,
        paint: true,
        flooring: true,
        tile: true,
        baseboard: true,
        lighting: true,
      },
    });

    expect(allEight.currencyCode).toBe("USD");
    expect(allEight.trades).toHaveLength(8);
    expect(allEight.trades.every((t) => t.enabled)).toBe(true);
    expect(allEight.combinedMaterials.length).toBeGreaterThan(15);
    expect(allEight.estimatedTotalCost).toBeGreaterThan(0);

    // Every trade deep link must decode back to a valid share payload
    for (const trade of allEight.trades) {
      const token = new URL(`https://rookberry.com${trade.deepLinkHref}`).searchParams.get("s");
      expect(token).toBeTruthy();
      const decoded = decodeShareState<{ v: number; input: unknown }>(token!);
      expect(decoded?.v).toBe(1);
      expect(decoded?.input).toBeDefined();
    }
  });

  it("excludes disabled trades from combinedMaterials and total cost", () => {
    const base = createDefaultRoomProjectInput("eu", "metric");
    const defaultFour = computeRoomProject(base);
    expect(defaultFour.trades.filter((t) => t.enabled)).toHaveLength(4);

    const wallsOnly = computeRoomProject({
      ...base,
      trades: {
        framing: false,
        drywall: true,
        insulation: false,
        paint: true,
        flooring: false,
        tile: false,
        baseboard: false,
        lighting: false,
      },
    });

    expect(wallsOnly.combinedMaterials.length).toBeLessThan(defaultFour.combinedMaterials.length);
    expect(wallsOnly.estimatedTotalCost).toBeLessThan(defaultFour.estimatedTotalCost);
    expect(wallsOnly.combinedMaterials.some((m) => m.id.startsWith("rp-tile-"))).toBe(false);
    expect(wallsOnly.combinedMaterials.some((m) => m.id.startsWith("rp-trim-"))).toBe(false);
  });

  it("handles L-shape floor notch deduction accurately without changing rectilinear perimeter", () => {
    const rect = computeRoomProject({
      ...createDefaultRoomProjectInput("eu", "metric"),
      roomShape: "rect",
      roomLengthMm: 6000,
      roomWidthMm: 4500,
      ceilingHeightMm: 2600,
      doorCount: 1,
      windowCount: 1,
    });
    const lShape = computeRoomProject({
      ...createDefaultRoomProjectInput("eu", "metric"),
      roomShape: "l-shape",
      roomLengthMm: 6000,
      roomWidthMm: 4500,
      cutoutLengthMm: 2000,
      cutoutWidthMm: 1500,
      ceilingHeightMm: 2600,
      doorCount: 1,
      windowCount: 1,
    });

    expect(rect.geometry.floorAreaM2).toBe(27);
    expect(lShape.geometry.floorAreaM2).toBe(24);
    expect(lShape.geometry.perimeterM).toBe(rect.geometry.perimeterM);
  });
});
