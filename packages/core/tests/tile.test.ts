import { describe, expect, it } from "vitest";
import { computeTile, createDefaultTileInput } from "../src/layouts/tile";

describe("computeTile", () => {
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
