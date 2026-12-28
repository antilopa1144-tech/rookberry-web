import { describe, expect, it } from "vitest";
import { computeBaseboardTrim, createDefaultBaseboardTrimInput } from "../src/calculators/baseboard-trim";
import { MM_PER_FOOT, MM_PER_INCH } from "../src/units/dimension";

describe("computeBaseboardTrim", () => {
  it("deducts doorway widths for baseboard but keeps full perimeter for crown molding", () => {
    const base = computeBaseboardTrim(createDefaultBaseboardTrimInput("us"));
    const crown = computeBaseboardTrim({
      ...createDefaultBaseboardTrimInput("us"),
      profileType: "crown",
    });

    expect(base.doorDeductionM).toBeGreaterThan(1.5);
    expect(base.netLinearM).toBeLessThan(base.grossPerimeterM);
    expect(crown.doorDeductionM).toBe(0);
    expect(crown.netLinearM).toBeCloseTo(crown.grossPerimeterM, 2);
  });

  it("computes 5 inside and 1 outside mitered corners for L-shaped rooms", () => {
    const res = computeBaseboardTrim({
      ...createDefaultBaseboardTrimInput("eu", "metric"),
      roomShape: "l-shape",
      roomLengthMm: 6000,
      roomWidthMm: 4500,
      cutoutLengthMm: 2200,
      cutoutWidthMm: 1800,
      extraOutsideCorners: 2,
    });

    expect(res.insideCorners).toBe(5);
    expect(res.outsideCorners).toBe(3); // 1 from L-step + 2 extra
    expect(res.grossPerimeterM).toBe(21); // 2 * (6 + 4.5)
  });

  it("adds door casing sticks only when includeDoorCasing is enabled for baseboard", () => {
    const withCasing = computeBaseboardTrim({
      ...createDefaultBaseboardTrimInput("us"),
      includeDoorCasing: true,
      doorCount: 2,
    });
    const noCasing = computeBaseboardTrim({
      ...createDefaultBaseboardTrimInput("us"),
      includeDoorCasing: false,
      doorCount: 2,
    });

    expect(withCasing.materials.some((m) => m.id === "trim-door-casing")).toBe(true);
    expect(noCasing.materials.some((m) => m.id === "trim-door-casing")).toBe(false);
  });

  it("runs 1D linear cut-list optimization across wall lengths", () => {
    const res = computeBaseboardTrim({
      ...createDefaultBaseboardTrimInput("us"),
      roomLengthMm: 14 * MM_PER_FOOT,
      roomWidthMm: 12 * MM_PER_FOOT,
      doorCount: 1,
      doorWidthMm: 32 * MM_PER_INCH,
      stockLengthMm: 12 * MM_PER_FOOT,
    });

    expect(res.cutList.stockCount).toBeGreaterThanOrEqual(4);
    expect(res.cutList.stock.length).toBe(res.cutList.stockCount);
  });

  it("A05: distributes multiple doors across walls so cut-list exact length matches net linear run", () => {
    const res = computeBaseboardTrim({
      ...createDefaultBaseboardTrimInput("eu", "metric"),
      roomShape: "rect",
      roomLengthMm: 3000,
      roomWidthMm: 3000,
      doorCount: 4,
      doorWidthMm: 900,
    });

    expect(res.netLinearM).toBe(8.4);
    expect(res.cutList.exactLengthM).toBe(8.4);
    expect(res.materials.some((m) => m.id === "trim-adhesive")).toBe(true);
  });

  it("adds optional shoe molding when includeShoeMolding is true for baseboard", () => {
    const res = computeBaseboardTrim({
      ...createDefaultBaseboardTrimInput("us"),
      profileType: "baseboard",
      includeShoeMolding: true,
    });
    expect(res.materials.some((m) => m.id === "trim-shoe")).toBe(true);
  });
});

it.each([8,12,16])("compares %i ft sticks after deducting a 36 inch opening", feet => {
  const plan = computeBaseboardTrim({ ...createDefaultBaseboardTrimInput("us"), profileType: "baseboard",
    roomShape: "rect", roomWidthMm: 10 * MM_PER_FOOT, roomLengthMm: 12 * MM_PER_FOOT,
    doorCount: 1, doorWidthMm: 36 * MM_PER_INCH, stockLengthMm: feet * MM_PER_FOOT });
  expect(plan.netLinearM).toBeCloseTo(41 * 0.3048, 8);
  expect(plan.cutList.stockCount).toBe(feet === 8 ? 6 : 4);
  expect(plan.cutList.exactLengthM).toBeCloseTo(41 * 0.3048, 2);
  expect(plan.trimSticks).toBe(Math.max(plan.cutList.stockCount, Math.ceil(45.1 / feet)));
  expect(plan.materials.find(m => m.id === "trim-sticks")?.purchaseCount).toBe(plan.trimSticks);
});
