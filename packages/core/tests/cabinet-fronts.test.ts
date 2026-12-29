import { describe, expect, it } from "vitest";
import { frontDefaults, planFronts, type FrontInput } from "../src/calculators/cabinet-fronts";
import { decodeShareState } from "../src/share/codec";
import type { PanelCutInput } from "../src/layouts/panel-cut";

function valid(input: FrontInput) {
  const result = planFronts(input, "us");
  if (result.error !== null) throw new Error(result.error);
  return result;
}
const door = frontDefaults("door", "us");
const drawer = frontDefaults("drawer", "us");

describe("doors from a finished opening", () => {
  it("counts the gap once and outside overlays twice", () => {
    const plan = valid(door);
    expect(plan.w / 25.4).toBeCloseTo(15.4375, 9);
    expect(plan.h / 25.4).toBeCloseTo(31);
    expect(valid({ ...door, count: 1 }).w / 25.4).toBeCloseTo(31);
    expect(valid({ ...door, inset: true }).w / 25.4).toBeCloseTo(14.8125);
  });
  it("keeps the rail tongue independent from net panel insertion", () => {
    const plan = valid({ ...door, shaker: true });
    expect(plan.frame!.rail / 25.4).toBeCloseTo(11.6875);
    expect(plan.groups[0]!.parts.map(p => p.quantity)).toEqual([4, 4]);
    expect(plan.groups[1]!.parts[0]!.widthMm / 25.4).toBeCloseTo(11.4375);
    expect(plan.groups[1]!.parts[0]!.heightMm / 25.4).toBeCloseTo(27);
  });
  it("blocks impossible frame and oversized cuts", () => {
    expect(planFronts({ ...door, shaker: true, frame: 220 }, "us").error).toBeTruthy();
    expect(valid({ ...door, height: 3000 }).groups[0]!.href).toBeNull();
  });
  it("keeps the same geometry when changing stock markets", () => {
    const plan = planFronts(door, "eu");
    expect(plan.w).toBe(valid(door).w);
    expect(plan.groups?.[0]?.stock).not.toBe(valid(door).groups[0]?.stock);
  });
});

describe("drawer stack", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("reconstructs the opening for %i fronts", count => {
    for (const inset of [true, false]) {
      const plan = valid({ ...drawer, count, inset });
      expect(plan.h * count + (count - 1) * drawer.gap).toBeCloseTo(drawer.height + (inset ? -2 * drawer.reveal : 2 * drawer.overlay), 9);
      expect(plan.box!.width / 25.4).toBeCloseTo(23);
      expect(plan.marks[0]!.start).toBeCloseTo(inset ? drawer.reveal : -drawer.overlay);
      expect(plan.marks[count - 1]!.end).toBeCloseTo(drawer.height + (inset ? -drawer.reveal : drawer.overlay));
      for (let i = 1; i < count; i++) {
        expect(plan.marks[i]!.start - plan.marks[i-1]!.end).toBeCloseTo(drawer.gap, 9);
      }
    }
  });
  it("deducts both slide clearances, two side walls and one applied bottom", () => {
    const plan = valid(drawer);
    expect(plan.h / 25.4).toBeCloseTo(23.5 / 3, 10);
    expect(plan.box!.height / 25.4).toBeCloseTo(7);
    expect(plan.box!.side / 25.4).toBeCloseTo(6.75);
    expect(plan.box!.between / 25.4).toBeCloseTo(22);
    expect(plan.box!.rear / 25.4).toBeCloseTo(2);
    for (const group of plan.groups) {
      const state = decodeShareState<PanelCutInput>(group.href!.split("?s=")[1]!)!;
      expect(state.parts).toEqual(group.parts);
      expect(state.allowRotation).toBe(false);
    }
  });
  it.each([{count: 2.5}, {depth: 100}, {height: NaN}, {clearance: 310}, {gap: 500}, {vertical: 210}])(
    "suppresses invalid cut lists %o", patch => {
      expect(planFronts({ ...drawer, ...patch }, "us").groups).toBeUndefined();
    });
});
