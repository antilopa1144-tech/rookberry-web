import { describe, expect, it } from "vitest";
import { priceSummary, readPrice, editPrice, validPrices, unitKey } from "../../../apps/web/src/lib/pricing";
import { ANSWER_PAGES, PROJECT_TEMPLATES } from "../src/index";

describe("Supplier pricing", () => {
  const items = [{ id: "a", purchaseCount: 2 }, { id: "b", purchaseCount: 0.25 }];
  it("distinguishes blank, partial, explicitly free and complete orders", () => {
    expect(priceSummary(items, {}, "$")).toMatchObject({ amount: "—", missing: 2 });
    expect(priceSummary(items, { a: 4.25 }, "$")).toMatchObject({ amount: "$8.50", missing: 1 });
    expect(priceSummary(items, { a: 0, b: 7 }, "£")).toMatchObject({ amount: "£1.75", missing: 0 });
    expect(priceSummary(items, { a: 10, b: 4.32 }, "€").label).toEqual("€21.08");
  });
  it("clears old prices and rejects invalid shared values", () => {
    expect(editPrice({ a: 50 }, "a", { value: "", valueAsNumber: NaN })).toEqual({});
    expect(readPrice({ value: "0", valueAsNumber: 0 })).toBe(0);
    expect(validPrices({ a: Infinity, b: -1, c: 0, d: "10" })).toEqual({ c: 0 });
    expect(unitKey("Boxes")).toBe(unitKey("box"));
    expect(unitKey("box")).not.toBe(unitKey("sheet"));
  });
  it("publishes only quantities across the full worked example catalog", () => {
    for (const spec of [...ANSWER_PAGES, ...PROJECT_TEMPLATES]) {
      const result = spec.evaluate();
      expect(result.materials.length).toBeGreaterThan(0);
      expect(result.materials.every(m => m.unitPrice === 0)).toBe(true);
    }
  });
});
