import { describe, expect, it } from "vitest";
import { computePaverPatio, createDefaultPaverPatioInput, MM_PER_FOOT } from "../src";

describe("Paver Patio & Sub-Base Engine", () => {
  it("computes patio area, running-bond pavers, compacted gravel base, sand, and edging", () => {
    const base = createDefaultPaverPatioInput("us");
    const res = computePaverPatio({
      ...base,
      patioLengthMm: 16 * MM_PER_FOOT,
      patioWidthMm: 12 * MM_PER_FOOT,
      pattern: "running_bond",
      adjacentToHouse: true,
    });

    expect(res.areaM2).toBeCloseTo(17.84, 1);
    expect(res.patternWastePercent).toBe(8);
    expect(res.activeScenario.purchasePavers).toBeGreaterThan(800);
    expect(res.gravelBaseVolumeM3).toBeGreaterThan(2.0);
    expect(res.edgeRestraintPieces).toBe(5);
  });

  it("applies higher cut waste for 45-degree herringbone and keeps scenarios monotonic", () => {
    const base = createDefaultPaverPatioInput("eu");
    const runRes = computePaverPatio({ ...base, pattern: "running_bond" });
    const herrRes = computePaverPatio({ ...base, pattern: "herringbone_45" });

    expect(herrRes.patternWastePercent).toBe(14);
    expect(herrRes.activeScenario.purchasePavers).toBeGreaterThan(runRes.activeScenario.purchasePavers);

    const [tight, rec, safe] = herrRes.scenarios;
    expect(tight!.purchasePavers).toBeLessThanOrEqual(rec!.purchasePavers);
    expect(rec!.purchasePavers).toBeLessThanOrEqual(safe!.purchasePavers);
  });

  it("warns on thin driveway base and includes drainage fall, soldier border, and sealer", () => {
    const base = createDefaultPaverPatioInput("eu");
    const res = computePaverPatio({
      ...base,
      patioWidthMm: 4000,
      baseDepthMm: 100,
      loadClass: "driveway",
      includeBorderCourse: true,
      includeSealer: true,
    });
    expect(res.drainageDropMm).toBe(80);
    expect(res.borderPaverCount).toBeGreaterThan(20);
    expect(res.materials.some((m) => m.id === "paver-border")).toBe(true);
    expect(res.materials.some((m) => m.id === "paver-sealer")).toBe(true);
    expect(res.warnings.some((w) => w.includes("Driveway loads"))).toBe(true);
  });
});

it.each([[12, 12, 144], [12, 16, 81], [10, 24, 25]] as const)(
  "counts nominal slab positions on a %i ft square with %i inch slabs", (feet, inches, positions) => {
    const input = { ...createDefaultPaverPatioInput("us"), pattern: "stack" as const,
      patioLengthMm: feet * MM_PER_FOOT, patioWidthMm: feet * MM_PER_FOOT, jointGapMm: 0,
      paverPresetId: `us-slab-${inches}x${inches}`, paverLengthMm: 0, paverWidthMm: 0, adjacentToHouse: false };
    const result = computePaverPatio(input);
    expect(result.grid?.positions).toBe(positions);
    expect(result.activeScenario.purchasePavers).toBe(Math.ceil(positions * 1.1));
    expect(result.edgeRestraintPieces).toBe(Math.ceil(4 * feet / 8));
    expect(computePaverPatio({ ...input, adjacentToHouse: true }).edgeRestraintPieces).toBe(Math.ceil(3 * feet / 8));
  },
);
