import { describe, expect, it } from "vitest";
import { parseProjectBrief } from "../src";

describe("AI & Natural-Language Project Brief Parser", () => {
  it("parses multi-trade US basement remodel dimensions, doors, windows, and generates deep links", () => {
    const res = parseProjectBrief(
      "Remodel 12' x 16' basement bedroom with 9ft ceiling: drywall, R-13 insulation, paint, and tile (2 doors, 1 window)",
      "us",
      "imperial_frac",
    );

    expect(res.parsed.lengthMm).toBeCloseTo(16 * 304.8, 0);
    expect(res.parsed.widthMm).toBeCloseTo(12 * 304.8, 0);
    expect(res.parsed.heightMm).toBeCloseTo(9 * 304.8, 0);
    expect(res.parsed.doors).toBe(2);
    expect(res.parsed.windows).toBe(1);
    expect(res.detectedScopes).toEqual(expect.arrayContaining(["drywall", "paint", "tile", "insulation"]));
    expect(res.modules.length).toBeGreaterThanOrEqual(4);
    expect(res.modules.every((m) => m.deepLinkHref.includes("?s="))).toBe(true);
    expect(res.combinedMaterials.length).toBeGreaterThan(5);
  });

  it("parses EU metric EV charger + concrete slab + paver patio brief", () => {
    const res = parseProjectBrief(
      "50A 240V EV charger run 35 m + 5m x 4m x 120mm concrete slab + herringbone paver patio",
      "eu",
      "metric",
    );

    expect(res.parsed.amps).toBe(50);
    expect(res.parsed.voltage).toBe(240);
    expect(res.parsed.runDistanceMm).toBe(35_000);
    expect(res.parsed.thicknessMm).toBe(120);
    expect(res.detectedScopes).toEqual(expect.arrayContaining(["wire-gauge", "concrete", "paver-patio"]));
  });

  it("A06: forwards explicit 0 doors/0 windows to drywall and avoids false drywall match on wallbox", () => {
    const room = parseProjectBrief(
      "5m x 4m, ceiling 2.5m, drywall and paint, 0 doors 0 windows",
      "eu",
      "metric",
    );
    expect(room.parsed.doors).toBe(0);
    expect(room.parsed.windows).toBe(0);
    const drywallMod = room.modules.find((m) => m.toolId === "drywall");
    const paintMod = room.modules.find((m) => m.toolId === "paint");
    expect(drywallMod).toBeDefined();
    expect(paintMod).toBeDefined();
    expect(drywallMod!.headlineMetric).toContain("20 sheets");

    const ev = parseProjectBrief(
      "11 kW 400V 3-phase wallbox 35m cable run",
      "eu",
      "metric",
    );
    expect(ev.detectedScopes).toContain("wire-gauge");
    expect(ev.detectedScopes).not.toContain("drywall");
  });
});
