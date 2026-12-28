import { describe, expect, it } from "vitest";
import { computeFraming, createDefaultFramingInput } from "../src/calculators/framing";

describe("computeFraming", () => {
  it("computes US 2x6 framing studs, headers, board feet, and sheathing", () => {
    const res = computeFraming(createDefaultFramingInput("us"));
    expect(res.kingStudCount).toBe(4);
    expect(res.jackStudCount).toBe(4);
    expect(res.totalBoardFeet).toBeGreaterThan(100);
    expect(res.sheathingSheets).toBeGreaterThan(0);
    expect(res.materials.some((m) => m.id === "frame-headers")).toBe(true);
  });

  it("matches EU 4000 mm wall studs to 4200 mm stock instead of truncating to 3000 mm", () => {
    const base = createDefaultFramingInput("eu");
    const res = computeFraming({
      ...base,
      wallHeightMm: 4000,
      openings: [],
    });

    expect(res.studLengthMm).toBeCloseTo(4000 - 3 * 45, 1);
    expect(res.studStockLenMm).toBe(4200);
    expect(res.exceedsStockLength).toBe(false);
    expect(res.materials.some((m) => m.id === "frame-studs" && m.name.includes("4.2 m"))).toBe(true);
  });

  it("blocks impossible single-piece stud orders above 4800 mm EU stock", () => {
    const base = createDefaultFramingInput("eu");
    const res = computeFraming({
      ...base,
      wallHeightMm: 5000,
      openings: [],
    });

    expect(res.studLengthMm).toBeCloseTo(5000 - 3 * 45, 1);
    expect(res.studStockLenMm).toBeNull();
    expect(res.exceedsStockLength).toBe(true);
    expect(res.materials).toEqual([]);
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it("sizes headers by span and adds corners, fire blocking, sill gasket, housewrap, insulation, and 8d nails", () => {
    const base = createDefaultFramingInput("us");
    const res = computeFraming({
      ...base,
      wallType: "exterior",
      cornerCount: 2,
      includeBlocking: true,
      includeSillGasket: true,
      includeHousewrap: true,
      includeInsulation: true,
      includeSheathing: true,
      openings: [
        { id: "small-win", kind: "window", offsetMm: 400, widthMm: 900, heightMm: 1000, sillHeightMm: 900 },
        { id: "wide-slider", kind: "door", offsetMm: 1800, widthMm: 2600, heightMm: 2032, sillHeightMm: 0 },
      ],
    });
    expect(res.openingFrames[0]?.headerSizeLabel).toBe("2×6");
    expect(res.openingFrames[1]?.headerSizeLabel).toBe("2×12");
    expect(res.cornerStudCount).toBe(4);
    expect(res.blockingPieces).toBeGreaterThanOrEqual(1);
    const ids = new Set(res.materials.map((m) => m.id));
    expect(ids.has("frame-sheathing-nails")).toBe(true);
    expect(ids.has("frame-sill-gasket")).toBe(true);
    expect(ids.has("frame-housewrap")).toBe(true);
    expect(ids.has("frame-insulation")).toBe(true);
  });
});

it.each([[8,7,5],[10,9,6],[12,10,7],[16,13,9],[20,16,11]])(
  "counts both ends on a plain %i foot wall", (feet, standard, wide) => {
    const input = { ...createDefaultFramingInput("us"), openings: [], cornerCount: 0 as const,
      includeBlocking: false, wallLengthMm: feet * 304.8 };
    for (const [studSpacingMm,count] of [[406.4,standard],[609.6,wide]] as const) {
      const wall = computeFraming({ ...input, studSpacingMm });
      expect(wall.fullStudCount).toBe(count);
      expect(wall.baseStudSticks).toBe(count);
      expect(wall.totalStudSticks).toBe(Math.ceil(count * 1.1));
    }
  },
);
