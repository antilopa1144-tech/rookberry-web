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
});
