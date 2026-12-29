import { describe, expect, it } from "vitest";
import { closetDefaults, planCloset, bypassDefaults, planBypass } from "../src/calculators/closet";
import { decodeShareState } from "../src/share/codec";
import type { PanelCutInput } from "../src/layouts/panel-cut";

describe("closet layout", () => {
  it.each([1, 2, 3, 4, 5, 6])("shares uprights across %i bays", count => {
    const p = closetDefaults("us", count);
    const plan = planCloset(p, "us");
    if (plan.error !== null) throw Error(plan.error);
    expect(plan.group.parts[0]!.quantity).toBe(count + 1);
    const end = plan.bays[count - 1]!;
    expect(end.x + end.width + p.thickness + p.sideGap).toBeCloseTo(p.width, 8);
    expect(plan.group.parts.reduce((n, r) => n + r.quantity, 0)).toBe(count + 1 + 2 * count + Math.floor(count / 2) * 4);
  });
  it("uses full precision for shelf marks and rod socket deductions", () => {
    const p = closetDefaults("us");
    p.bays[1]!.width = 609.6;
    const plan = planCloset(p, "us");
    if (plan.error !== null) throw Error(plan.error);
    const [left, middle] = plan.bays;
    expect(left!.width / 25.4).toBeCloseTo(22);
    expect(left!.rodLength / 25.4).toBeCloseTo(21.5);
    expect(plan.totalRod / 25.4).toBeCloseTo(64.5);
    expect(left!.rods[0]! - left!.rods[1]!).toBeCloseTo(p.spacing);
    expect(middle!.gap / 25.4).toBeCloseTo(15.7);
    expect(middle!.shelves[0]! / 25.4).toBeCloseTo(16.45);
    expect(middle!.shelves[3]! + p.thickness + middle!.gap).toBeCloseTo(plan.height - p.thickness);
    const map = decodeShareState<PanelCutInput>(plan.group.href!.split("?s=")[1]!)!;
    expect(map.parts).toEqual(plan.group.parts);
  });
  it("does not publish cuts for impossible widths, shelves or rod spacing", () => {
    const p = closetDefaults("eu");
    expect(planCloset({ ...p, spacing: 2500 }, "eu").error).toBeTruthy();
    expect(planCloset({ ...p, width: NaN }, "eu").error).toBeTruthy();
    p.bays[1]!.width = 2000;
    expect(planCloset(p, "eu").error).toBeTruthy();
    const q = closetDefaults("us", 1);
    q.bays[0] = { kind: "shelves", shelves: 12, width: 0 };
    expect(planCloset({ ...q, height: 300, thickness: 25 }, "us").error).toBeTruthy();
    expect(planCloset({ ...q, height: 3200 }, "us").group?.href).toBeNull();
  });
});

describe("bypass doors", () => {
  it("fits two 36.5 inch doors and deducts tracks once", () => {
    const plan = planBypass({ ...bypassDefaults("us"), travel: 100 }, "us");
    if (plan.error !== null) throw Error(plan.error);
    expect(plan.width / 25.4).toBeCloseTo(36.5);
    expect(plan.height / 25.4).toBeCloseTo(82.5);
    expect(plan.opening / 25.4).toBeCloseTo(35.5);
    expect(plan.panels[0]!.x).toBeCloseTo(plan.panels[1]!.x);
  });
  it.each([2,3,4])("keeps %i leaves within the jambs and clear of same-track neighbors", count => {
    for (const travel of [-100,-50,0,50,100]) {
      const p = { ...bypassDefaults("uk"), count, travel, sideGap: 4 };
      const plan = planBypass(p, "uk");
      if (plan.error !== null) throw Error(plan.error);
      expect(count * plan.width - (count - 1) * p.overlap).toBeCloseTo(p.width - 8);
      for (const [i, leaf] of plan.panels.entries()) {
        expect(leaf.x).toBeGreaterThanOrEqual(4 - 1e-8);
        expect(leaf.x + plan.width).toBeLessThanOrEqual(p.width - 4 + 1e-8);
        if (i > 1) expect(leaf.x - plan.panels[i-2]!.x).toBeGreaterThanOrEqual(plan.width - 1e-8);
      }
    }
  });
  it("blocks collisions, invalid counts and negative slab height", () => {
    const p = bypassDefaults("us");
    for (const bad of [{ count: 3, overlap: 600 }, { count: 5 }, { travel: -101 }, { deduction: p.height }])
      expect(planBypass({ ...p, ...bad }, "us").error).toBeTruthy();
  });
});
