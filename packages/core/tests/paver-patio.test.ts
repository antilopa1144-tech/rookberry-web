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
