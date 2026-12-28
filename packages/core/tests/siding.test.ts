import { describe, expect, it } from "vitest";
import { computeSiding, createDefaultSidingInput } from "../src/calculators/siding";
import { MM_PER_FOOT, MM_PER_INCH } from "../src/units/dimension";

describe("computeSiding", () => {
  it("computes wall + gable areas and US squares cleanly", () => {
    const res = computeSiding(createDefaultSidingInput("us"));
    expect(res.wallAreaM2).toBeGreaterThan(100);
    expect(res.gableAreaM2).toBeGreaterThan(15);
    expect(res.squaresUs).toBeGreaterThan(10);
    expect(res.materials.some((m) => m.id === "siding-panels")).toBe(true);
    expect(res.materials.some((m) => m.id === "siding-housewrap")).toBe(true);
  });

  it("deducts windows and doors from net clad area", () => {
    const base = createDefaultSidingInput("us");
    const noOpenings = computeSiding({ ...base, windowCount: 0, doorCount: 0 });
    const withOpenings = computeSiding({
      ...base,
      windowCount: 8,
      windowWidthMm: 36 * MM_PER_INCH,
      windowHeightMm: 48 * MM_PER_INCH,
      doorCount: 2,
      doorWidthMm: 36 * MM_PER_INCH,
      doorHeightMm: 80 * MM_PER_INCH,
    });
    expect(withOpenings.openingsAreaM2).toBeGreaterThan(10);
    expect(withOpenings.netAreaM2).toBeCloseTo(base.wallLengthMm ? noOpenings.grossAreaM2 - withOpenings.openingsAreaM2 : 0, 1);
  });

  it("packages fiber cement planks individually instead of 2-square boxes", () => {
    const res = computeSiding({
      ...createDefaultSidingInput("us"),
      materialType: "fiber-cement",
    });
    const panels = res.materials.find((m) => m.id === "siding-panels")!;
    expect(panels.purchaseUnitLabel).toContain("plank");
    expect(panels.purchaseCount).toBeGreaterThan(50);
  });

  it("supports European metric timber cladding defaults", () => {
    const res = computeSiding(createDefaultSidingInput("eu", "metric"));
    expect(res.materials.some((m) => m.name.includes("Timber"))).toBe(true);
    expect(res.materials.some((m) => m.id === "siding-starter")).toBe(true);
    expect(res.materials.some((m) => m.id === "siding-furring")).toBe(true);
    expect(res.input.wallLengthMm).toBe(10_000);
  });

  it("adds ventilated furring strips, continuous rigid foam, butyl tape, and caulk when enabled", () => {
    const base = createDefaultSidingInput("us");
    const res = computeSiding({
      ...base,
      includeFurringStrips: true,
      includeRigidFoam: true,
      includeFlashingTape: true,
      includeCaulk: true,
    });
    expect(res.furringStripsCount).toBeGreaterThan(50);
    expect(res.rigidFoamSheets).toBeGreaterThan(20);
    expect(res.flashingTapeRolls).toBeGreaterThan(1);
    expect(res.caulkTubes).toBeGreaterThan(2);
    expect(res.materials.some((m) => m.id === "siding-furring")).toBe(true);
    expect(res.materials.some((m) => m.id === "siding-rigid-foam")).toBe(true);
    expect(res.materials.some((m) => m.id === "siding-flashing-tape")).toBe(true);
    expect(res.materials.some((m) => m.id === "siding-caulk")).toBe(true);
  });
});

it("rounds a vinyl order only after applying waste to unrounded square footage", () => {
  const input = { ...createDefaultSidingInput("us"), wallLengthMm: 14 * MM_PER_FOOT, wallCount: 4,
    wallHeightMm: 8 * MM_PER_FOOT, windowCount: 0, doorCount: 0, materialType: "vinyl-lap" as const,
    gableWidthMm: 12 * MM_PER_FOOT, gableHeightMm: 3 * MM_PER_FOOT, gableCount: 2, scenario: "recommended" as const };
  const shed = computeSiding(input);
  expect(shed.squaresUs).toBeCloseTo(4.84);
  expect(shed.vinyl).toEqual({ piecesPerSquare: 12, piecesWithWaste: 64, cartons: 3 });
  const exact = computeSiding({ ...input, wallCount: 1, wallLengthMm: 20 * MM_PER_FOOT,
    wallHeightMm: 10 * MM_PER_FOOT / 1.1, gableCount: 0, vinylPiecesPerCarton: 20 });
  expect(exact.vinyl).toEqual({ piecesPerSquare: 10, piecesWithWaste: 20, cartons: 1 });
});
