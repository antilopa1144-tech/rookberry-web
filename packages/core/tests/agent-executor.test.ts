import { describe, expect, it } from "vitest";
import { executeAgentEstimatePlan, parseAgentPlan, repriceAgentEstimate } from "../src/calculators/agent-executor";
import { MM_PER_FOOT } from "../src/units/dimension";

describe("AI estimating agent deterministic executor", () => {
  it("executes a multi-trade bathroom + deck estimate into a unified BOM & QuoteResult", () => {
    const out = executeAgentEstimatePlan(
      {
        projectName: "Smith Remodel",
        clientName: "Alice Smith",
        summary: "Bathroom remodel plus backyard deck.",
        clarifyingQuestions: [],
        tasks: [
          {
            tool: "room_bundle",
            room: "Primary Bath",
            doorCount: 1,
            windowCount: 1,
            roomLengthMm: 10 * MM_PER_FOOT,
            roomWidthMm: 8 * MM_PER_FOOT,
            ceilingHeightMm: 8 * MM_PER_FOOT,
            trades: ["drywall", "paint", "tile"],
          },
          {
            tool: "deck",
            room: "Backyard Deck",
            deckLengthMm: 16 * MM_PER_FOOT,
            deckWidthMm: 12 * MM_PER_FOOT,
          },
        ],
        quoteTerms: {
          markupPercent: 20,
          laborHours: 32,
          laborRate: 90,
        },
      },
      "us",
      "imperial_frac",
    );

    expect(out.tasks).toHaveLength(2);
    expect(out.combinedItems.length).toBeGreaterThan(8);
    expect(out.quote.clientMaterialTotal).toBe(0);
    expect(out.combinedItems.every(item => !item.priceEntered && item.unitPrice === 0)).toBe(true);
    expect(out.quote.laborTotal).toBe(32 * 90);
    expect(out.quote.grandTotal).toBe(32 * 90);
  });

  it("handles concrete, framing, roofing, fence, paver, and insulation tasks safely", () => {
    const out = executeAgentEstimatePlan(
      {
        projectName: "EU Outbuilding",
        summary: "Outbuilding scope",
        clarifyingQuestions: [],
        tasks: [
          { tool: "concrete", room: "Slab", lengthMm: 5000, widthMm: 4000, thicknessMm: 120 },
          { tool: "framing", room: "Walls", wallLengthMm: 12000, wallHeightMm: 2600 },
          { tool: "roofing", room: "Roof", buildingLengthMm: 5500, buildingWidthMm: 4500, pitchRisePer12: 5 },
          { tool: "fence", room: "Yard Fence", totalLengthMm: 18000, fenceHeightMm: 1800, gateCount: 1 },
          { tool: "paver", room: "Walkway", patioLengthMm: 4000, patioWidthMm: 2500 },
          { tool: "insulation", room: "Attic", areaLengthMm: 5000, areaWidthMm: 4000, application: "attic" },
        ],
      },
      "eu",
      "metric",
    );

    expect(out.tasks).toHaveLength(6);
    expect(out.tasks[1]?.subMetric).toContain("12.00 m");
    expect(out.tasks[3]?.subMetric).toContain("18.00 m");
    expect(out.currencySymbol).toBe("€");
    expect(out.quote.grandTotal).toBe(0);
    expect(out.quote.input).toMatchObject({ laborRate: 0, markupPercent: 0, taxPercent: 0 });
  });
});

describe("Validated agent estimates", () => {
  const tile = { tool: "tile", roomLengthMm: 3200, roomWidthMm: 2400, tileLengthMm: 600, tileWidthMm: 600 };
  const terms = { taxPercent: 8, markupPercent: 15, laborHours: 18, laborRate: 75 };
  const estimate = (tasks: unknown[], quoteTerms: unknown = terms) =>
    executeAgentEstimatePlan(parseAgentPlan({ tasks, quoteTerms }), "us", "metric");

  it("includes paint prep only when requested, with no exterior corners in a rectangular room", () => {
    const job = { tool: "drywall", wallLengthMm: 3200, roomWidthMm: 2400, wallHeightMm: 2600,
      doorCount: 0, windowCount: 0, boardType: "fire_x" };
    const sheets = estimate([{ ...job, includeFinishing: false }]).combinedItems;
    expect(sheets).toHaveLength(2);
    expect(sheets[0]?.name).toContain('5/8"');
    const finished = estimate([{ ...job, includeFinishing: true }]).combinedItems;
    expect(finished.some(i => i.id.endsWith("drywall-primer"))).toBe(true);
    expect(finished.some(i => i.id.endsWith("joint-compound"))).toBe(true);
    expect(finished.some(i => i.id.endsWith("corner-beads"))).toBe(false);
  });

  it("keeps the contractor's numbers and prices consistent for a seven-surface bathroom", () => {
    const result = estimate([
      tile,
      ...[2400, 3200, 2400, 3200].map(roomLengthMm => ({ ...tile, roomLengthMm, roomWidthMm: 2600 })),
      { tool: "drywall", wallLengthMm: 3200, roomWidthMm: 2400, wallHeightMm: 2600,
        includeCeiling: false, boardType: "moisture", windowCount: 0, doorCount: 0 },
      { tool: "paint", roomLengthMm: 3200, roomWidthMm: 2400, ceilingOnly: true },
    ]);
    expect(result.tasks).toHaveLength(7);
    expect(result.tasks[0]?.subMetric).toContain("600 × 600 mm");
    expect(result.tasks[6]?.items).toHaveLength(1);
    expect(result.tasks[6]?.items[0]?.name).toMatch(/ceiling/i);
    expect(result.tasks[5]?.subMetric).toContain("Moisture-Resistant");
    expect(result.tasks[5]?.subMetric).not.toContain("Standard");
    expect(result.tasks[5]?.items.map(i => i.name)).toEqual([expect.stringMatching(/moisture/i), expect.stringMatching(/screws/i)]);
    expect(result.quote.input).toMatchObject(terms);
    expect(result.quote.laborTotal).toBe(1350);
    expect(result.quote.taxAmount).toBeCloseTo(result.quote.clientMaterialTotal * .08, 2);
    const first = result.combinedItems[0]!;
    const priced = repriceAgentEstimate(result, i => i.id === first.id ? 10 : 0);
    expect(priced.quote.rawMaterialCost).toBeCloseTo(first.purchaseCount * 10, 2);
    expect(priced.quote.input).toMatchObject(terms);
    expect(priced.tasks[0]?.items[0]?.unitPrice).toBe(10);
    expect(priced.quote.laborTotal).toBe(1350);
    expect(priced.combinedItems.every(item => item.priceEntered)).toBe(true);
    expect(priced.quote.grandTotal).toBeCloseTo(1350 + first.purchaseCount * 11.5 * 1.08, 2);
  });

  it("preserves zero openings, zero rates and zero markup", () => {
    const task = { tool: "room_bundle", roomLengthMm: 4000, roomWidthMm: 3000,
      ceilingHeightMm: 2500, doorCount: 0, windowCount: 0, trades: ["paint"] };
    const result = estimate([task], { taxPercent: 0, markupPercent: 0, laborHours: 0, laborRate: 0 });
    expect(result.tasks[0]?.subMetric).toMatch(/35(?:\.0+)? m² walls/);
    expect(result.quote.grandTotal).toBe(result.quote.rawMaterialCost);
    expect(estimate([tile], { laborFlatFee: 0 }).quote.laborTotal).toBe(0);
    expect(estimate([tile], { laborFlatFee: 120 }).quote.laborTotal).toBe(120);
  });

  it("uses the cut optimizer including kerf rather than dividing total length", () => {
    const cut = { tool: "linear_cut", stockLengthMm: 3000, sawKerfMm: 3,
      parts: [{ label: "Rails", lengthMm: 1500, quantity: 2 }] };
    expect(estimate([cut]).combinedItems[0]?.purchaseCount).toBe(2);
    expect(estimate([{ ...cut, sawKerfMm: 0 }]).combinedItems[0]?.purchaseCount).toBe(1);
  });

  it("never prices a partial or invalid scope", () => {
    for (const task of [
      { tool: "concrete", lengthMm: 3000, widthMm: 2000 },
      { tool: "fence", totalLengthMm: 18000 },
      { tool: "drywall", wallLengthMm: 3200, roomWidthMm: 2400, wallHeightMm: 2600 },
      { ...tile, roomWidthMm: -10 }, { ...tile, roomWidthMm: "2400" },
      { ...tile, pattern: "unknown" }, { ...tile, unitPrice: 0 }, { tool: "__proto__" },
    ]) expect(() => estimate([tile, task])).toThrow();
    expect(() => estimate(Array(9).fill(tile))).toThrow();
    expect(() => estimate([tile], { taxPercent: -1 })).toThrow();
    expect(parseAgentPlan({ tasks: [tile], clarifyingQuestions: ["How thick is the slab?"] }).tasks).toEqual([]);
  });
});
