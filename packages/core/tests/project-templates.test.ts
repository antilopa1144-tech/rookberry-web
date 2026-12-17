import { describe, expect, it } from "vitest";
import { getProjectTemplateBySlug, PROJECT_TEMPLATES } from "../src";

describe("PROJECT_TEMPLATES (40 Programmatic SEO Templates)", () => {
  it("exposes 40 unique worked project templates with live BOM & ?s= share links", () => {
    expect(PROJECT_TEMPLATES).toHaveLength(40);
    const slugs = new Set<string>();
    for (const tpl of PROJECT_TEMPLATES) {
      expect(slugs.has(tpl.slug)).toBe(false);
      slugs.add(tpl.slug);
      expect(getProjectTemplateBySlug(tpl.slug)).toBe(tpl);

      const ev = tpl.evaluate();
      expect(ev.headlineMetric.length).toBeGreaterThan(2);
      expect(ev.materials.length).toBeGreaterThan(0);
      expect(ev.prefillHref).toContain("?s=");
      expect(ev.estimatedTotalCost).toBeGreaterThan(0);
    }
  });
});
