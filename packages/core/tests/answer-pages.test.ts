import { describe, expect, it } from "vitest";
import { ANSWER_PAGES } from "../src/templates/answer-pages";

describe("programmatic AEO answer pages", () => {
  it("contains 60 unique deterministic answer specs", () => {
    expect(ANSWER_PAGES).toHaveLength(60);
    const slugs = new Set(ANSWER_PAGES.map((a) => a.slug));
    expect(slugs.size).toBe(60);
  });

  it("evaluates every answer spec cleanly via core calculators", () => {
    for (const spec of ANSWER_PAGES) {
      const ev = spec.evaluate();
      expect(ev.quickAnswer.length).toBeGreaterThan(30);
      expect(ev.headlineMetric.length).toBeGreaterThan(2);
      expect(ev.scenarios).toHaveLength(3);
      expect(ev.materials.length).toBeGreaterThan(0);
      expect(ev.prefillHref.startsWith(spec.toolHref)).toBe(true);
    }
  });

  it("reports bag quantities and rounded ready-mix volumes for the same slab", () => {
    const slab = ANSWER_PAGES.find((spec) => spec.slug === "concrete-bags-10x10-slab-4-inch")!;
    const answer = slab.evaluate();

    expect(answer.headlineMetric).toBe("62 × 80 lb bags");
    expect(answer.subMetric).toContain("1.50 yd³ ready-mix");
    expect(answer.scenarios.map(({ primaryQty, secondaryQty }) => [primaryQty, secondaryQty])).toEqual([
      ["59 × 80 lb bags", "1.50 yd³"],
      ["62 × 80 lb bags", "1.50 yd³"],
      ["64 × 80 lb bags", "1.50 yd³"],
    ]);
  });
});
