import { describe, expect, it } from "vitest";
import { computeFence, createDefaultFenceInput } from "../src/calculators/fence";

describe("computeFence", () => {
  it("calculates posts, concrete bags, rails, pickets, drainage gravel, post caps, and gate kits", () => {
    const privacy = computeFence(createDefaultFenceInput("us"));
    expect(privacy.postCount).toBeGreaterThan(10);
    expect(privacy.concreteBags).toBe(privacy.postCount * 2);
    expect(privacy.gravelBags).toBe(Math.ceil(privacy.postCount * 0.5));
    expect(privacy.postCapsCount).toBe(privacy.postCount);
    expect(privacy.picketCount).toBeGreaterThan(200);
    expect(privacy.materials.some((m) => m.id === "fence-gates")).toBe(true);
    expect(privacy.materials.some((m) => m.id === "fence-gate-brace")).toBe(true);
    expect(privacy.materials.some((m) => m.id === "fence-gravel")).toBe(true);
    expect(privacy.materials.some((m) => m.id === "fence-post-caps")).toBe(true);

    const shadow = computeFence({ ...createDefaultFenceInput("us"), style: "shadowbox" });
    expect(shadow.picketCount).toBeGreaterThan(privacy.picketCount);
  });

  it("supports optional rot kickboard and exterior stain, and omits disabled accessories", () => {
    const base = createDefaultFenceInput("us");
    const pro = computeFence({
      ...base,
      includeKickboard: true,
      includeStain: true,
    });
    expect(pro.kickboardPieces).toBeGreaterThan(10);
    expect(pro.stainTins).toBeGreaterThan(4);
    expect(pro.materials.some((m) => m.id === "fence-kickboard")).toBe(true);
    expect(pro.materials.some((m) => m.id === "fence-stain")).toBe(true);

    const stripped = computeFence({
      ...base,
      gateCount: 0,
      includeGravelBase: false,
      includePostCaps: false,
    });
    expect(stripped.gravelBags).toBe(0);
    expect(stripped.postCapsCount).toBe(0);
    expect(stripped.materials.some((m) => m.id === "fence-gravel")).toBe(false);
    expect(stripped.materials.some((m) => m.id === "fence-post-caps")).toBe(false);
    expect(stripped.materials.some((m) => m.id === "fence-gates")).toBe(false);
  });
});

it("separates fixed-gap rips from the full-width spacing alternative", () => {
  const input = { ...createDefaultFenceInput("us"), style: "privacy" as const, gateCount: 0,
    runs: [{ id: "one", label: "Section", lengthMm: 2438.4 }] };
  const result = computeFence(input);
  const span = result.picketSpans[0]!;
  expect(span.count).toBe(18);
  expect(span.endWidthMm).toBeCloseTo(2.9375 * 25.4);
  expect(span.fullCount).toBe(17);
  expect(span.equalGapMm).toBeCloseTo(5 / 32 * 25.4);
  input.runs[0]!.lengthMm = 30480;
  expect(computeFence(input).basePickets).toBe(214);
  expect(computeFence({ ...input, style: "shadowbox" }).picketSpans).toHaveLength(0);
});
