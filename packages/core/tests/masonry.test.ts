import { describe, expect, it } from "vitest";
import { computeMasonry, createDefaultMasonryInput } from "../src/calculators/masonry";

describe("computeMasonry", () => {
  it("calculates modular brick count, mortar bags, ties, and strip footing", () => {
    const res = computeMasonry(createDefaultMasonryInput("us"));
    expect(res.netAreaM2).toBeGreaterThan(10);
    expect(res.unitsPurchase).toBeGreaterThan(500);
    expect(res.mortarBags).toBeGreaterThan(10);
    expect(res.footingConcreteBags).toBeGreaterThan(10);
    expect(res.materials.some((m) => m.id === "masonry-ties")).toBe(true);
    expect(res.materials.some((m) => m.id === "masonry-lintels")).toBe(true);
  });

  it("doubles units in double-wythe walls and supports CMU blocks", () => {
    const single = computeMasonry({ ...createDefaultMasonryInput("us"), unitId: "us-cmu-8in" });
    const dbl = computeMasonry({ ...createDefaultMasonryInput("us"), unitId: "us-cmu-8in", doubleWythe: true });
    expect(dbl.unitsExact).toBe(single.unitsExact * 2);
  });
});
