import { describe, expect, it } from "vitest";
import {
  computeRoomProject,
  createDefaultRoomProjectInput,
  decodeShareState,
} from "../src";

describe("computeRoomProject (Single Measurement -> 4 Connected Trades)", () => {
  it("drives Drywall, Paint, Tile, and Baseboard from one shared US room geometry", () => {
    const res = computeRoomProject(createDefaultRoomProjectInput("us", "imperial_frac"));

    expect(res.currencyCode).toBe("USD");
    expect(res.trades).toHaveLength(4);
    expect(res.trades.every((t) => t.enabled)).toBe(true);
    expect(res.combinedMaterials.length).toBeGreaterThan(8);
    expect(res.estimatedTotalCost).toBeGreaterThan(0);

    // Every trade deep link must decode back to a valid share payload
    for (const trade of res.trades) {
      const token = new URL(`https://rookberry.com${trade.deepLinkHref}`).searchParams.get("s");
      expect(token).toBeTruthy();
      const decoded = decodeShareState<{ v: number; input: unknown }>(token!);
      expect(decoded?.v).toBe(1);
      expect(decoded?.input).toBeDefined();
    }
  });

  it("excludes disabled trades from combinedMaterials and total cost", () => {
    const base = createDefaultRoomProjectInput("eu", "metric");
    const allFour = computeRoomProject(base);
    const wallsOnly = computeRoomProject({
      ...base,
      trades: { drywall: true, paint: true, tile: false, baseboard: false },
    });

    expect(wallsOnly.combinedMaterials.length).toBeLessThan(allFour.combinedMaterials.length);
    expect(wallsOnly.estimatedTotalCost).toBeLessThan(allFour.estimatedTotalCost);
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
      ...rect.input,
      roomShape: "l-shape",
      cutoutLengthMm: 2000,
      cutoutWidthMm: 1500,
    });

    expect(rect.geometry.floorAreaM2).toBe(27);
    expect(lShape.geometry.floorAreaM2).toBe(24);
    expect(lShape.geometry.perimeterM).toBe(rect.geometry.perimeterM);
    const rectTile = rect.trades.find((t) => t.id === "tile")!;
    const lTile = lShape.trades.find((t) => t.id === "tile")!;
    expect(lTile.estimatedCost).toBeLessThanOrEqual(rectTile.estimatedCost);
  });
});
