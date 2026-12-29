import { describe, expect, it } from "vitest";
import { TILE_STANDARDS, computeTile, createDefaultTileInput } from "../src/layouts/tile";

describe("computeTile", () => {
  it.each([
    ["4x4", 9, 90], ["8x8", 2.25, 27], ["18x18", 4 / 9, 6], ["6x24", 1, 12],
  ] as const)("keeps %s nominal area separate from the layout purchase", (size, rate, count) => {
    const preset = TILE_STANDARDS.us.tiles.find(t => t.id === "us-" + size)!;
    const plan = computeTile({ ...createDefaultTileInput("us"), ...preset, tilePresetId: preset.id });
    expect(0.09290304 / plan.singleTileAreaM2).toBeCloseTo(rate, 9);
    expect(plan.activeScenario.purchaseBoxes).toBe(Math.ceil(plan.activeScenario.purchaseTiles / count));
  });

  it("computes grid, offset, and diagonal tile layouts with monotonic boxes", () => {
    const offset = computeTile(createDefaultTileInput("us"));
    expect(offset.roomAreaM2).toBeCloseTo(3.72, 1);
    expect(offset.scenarios.tight.purchaseBoxes).toBeLessThanOrEqual(
      offset.scenarios.recommended.purchaseBoxes,
    );
    expect(offset.scenarios.recommended.purchaseBoxes).toBeLessThanOrEqual(
      offset.scenarios.safe.purchaseBoxes,
    );

    const diag = computeTile({
      ...createDefaultTileInput("uk"),
      pattern: "diagonal",
    });
    expect(diag.diagonalPreview).not.toBeNull();
    expect(diag.activeScenario.effectiveWastePercent).toBe(15); // 10% + 5% diagonal
    expect(diag.materials.some((m) => m.id === "tile-grout")).toBe(true);
  });

  it("detects narrow border slivers on edge start", () => {
    const sliver = computeTile({
      ...createDefaultTileInput("eu"),
      roomLengthMm: 2430, // 4 * 600 + 30mm sliver on edge start
      roomWidthMm: 2000,
      tileLengthMm: 600,
      tileWidthMm: 300,
      groutWidthMm: 0,
      pattern: "straight",
      startMode: "edge",
    });

    expect(sliver.hasNarrowSliver).toBe(true);
    expect(sliver.warnings.some((w) => w.includes("Balanced Center"))).toBe(true);
  });

  it("includes waterproofing membrane, leveling clips, silicone caulk, and Schluter edge trim", () => {
    const res = computeTile({
      ...createDefaultTileInput("us"),
      includeWaterproofing: true,
      includeLevelingClips: true,
      edgeTrimLengthMm: 3000,
      includeSiliconeCaulk: true,
    });
    const ids = new Set(res.materials.map((m) => m.id));
    expect(ids.has("tile-waterproofing")).toBe(true);
    expect(ids.has("tile-leveling-clips")).toBe(true);
    expect(ids.has("tile-edge-trim")).toBe(true);
    expect(ids.has("tile-silicone")).toBe(true);
  });
});

it("centers a straight grid with grout only between columns", () => {
  const grid = computeTile({ ...createDefaultTileInput("us"), pattern: "straight", startMode: "center",
    roomLengthMm: 1000, tileLengthMm: 300, groutWidthMm: 3 });
  const first = grid.previewCells.filter(cell => cell.rowIndex === 0);
  expect(first).toHaveLength(4);
  expect(first[0]!.widthMm).toBeCloseTo(195.5);
  expect(first.at(-1)!.widthMm).toBeCloseTo(195.5);
  expect(first[1]!.xMm).toBeCloseTo(198.5);
});

it("retains two distinct diagonal pitches on rectangular tile", () => {
  const grid = computeTile({ ...createDefaultTileInput("us"), pattern: "diagonal",
    roomLengthMm: 3000, roomWidthMm: 2000, tileLengthMm: 600, tileWidthMm: 200, groutWidthMm: 3 });
  const cells = grid.diagonalPreview!.cells;
  expect(cells).toHaveLength(grid.wholeTiles + grid.cutTiles);
  for (const sign of [-1, 1]) {
    const pitch = sign === 1 ? 603 : 203;
    const offsets = cells.map(c => (c.cx + sign * c.cy) * Math.SQRT1_2);
    for (const v of offsets) {
      const steps = (v - offsets[0]!) / pitch;
      expect(steps).toBeCloseTo(Math.round(steps));
    }
  }
});
