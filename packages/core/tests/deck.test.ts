import { describe, expect, it } from "vitest";
import { computeDeck, createDefaultDeckInput } from "../src/layouts/deck";

describe("computeDeck", () => {
  it("packs US 12x16 deck boards with offcut reuse and monotonic scenarios", () => {
    const res = computeDeck(createDefaultDeckInput("us"));

    expect(res.rows).toBeGreaterThan(20);
    expect(res.baseBoards).toBeGreaterThan(0);
    expect(res.scenarios.tight.purchaseBoards).toBeLessThanOrEqual(
      res.scenarios.recommended.purchaseBoards,
    );
    expect(res.scenarios.recommended.purchaseBoards).toBeLessThanOrEqual(
      res.scenarios.safe.purchaseBoards,
    );
    expect(res.materials.some((m) => m.id === "deck-joists")).toBe(true);
    expect(res.materials.some((m) => m.id === "deck-screws")).toBe(true);
  });

  it("warns when composite decking uses wide joist spacing or narrow last row occurs", () => {
    const res = computeDeck({
      ...createDefaultDeckInput("uk"),
      boardPresetId: "uk-comp-140",
      boardWidthMm: 140,
      gapMm: 5,
      joistSpacingMm: 400, // composite wants <= 300/350
      deckWidthMm: 4 * (140 + 5) + 20, // 600mm -> 20mm narrow final strip
      orientation: "along-length",
    });

    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("computes beams, posts, ledger kit, butyl joist tape, fascia, hidden clips, and guardrails", () => {
    const res = computeDeck({
      ...createDefaultDeckInput("us"),
      boardPresetId: "us-comp-16",
      deckElevationMm: 1000, // > 762 mm
      attachedToHouse: true,
      includeFraming: true,
      includeJoistTape: true,
      includeFascia: true,
      includeRailing: false,
    });
    const ids = new Set(res.materials.map((m) => m.id));
    expect(ids.has("deck-beams")).toBe(true);
    expect(ids.has("deck-posts")).toBe(true);
    expect(ids.has("deck-ledger-kit")).toBe(true);
    expect(ids.has("deck-joist-tape")).toBe(true);
    expect(ids.has("deck-fascia")).toBe(true);
    expect(res.materials.find((m) => m.id === "deck-screws")?.name).toContain("Hidden Composite");
    expect(res.warnings.some((w) => w.includes("IRC R312.1"))).toBe(true);

    const withRail = computeDeck({
      ...createDefaultDeckInput("us"),
      deckElevationMm: 1000,
      includeRailing: true,
      railingSides: 3,
    });
    expect(withRail.framingSummary.railingPostCount).toBeGreaterThanOrEqual(6);
    expect(withRail.framingSummary.balusterCount).toBeGreaterThan(50);
    expect(withRail.materials.some((m) => m.id === "deck-railing-rails")).toBe(true);
    expect(withRail.materials.some((m) => m.id === "deck-balusters")).toBe(true);
    expect(withRail.warnings.some((w) => w.includes("IRC R312.1"))).toBe(false);
  });
});

it("fits only the gaps between rows across a ten-foot deck", () => {
  const deck = { ...createDefaultDeckInput("us"), deckLengthMm: 3657.6, deckWidthMm: 3048,
    boardLengthMm: 3657.6, boardWidthMm: 139.7 };
  const narrow = computeDeck({ ...deck, gapMm: 3.175 });
  const wide = computeDeck({ ...deck, gapMm: 6.35 });
  expect(narrow.rows).toBe(22);
  expect(wide.rows).toBe(21);
  expect(wide.activeScenario.purchaseBoards).toBe(wide.baseBoards + wide.activeScenario.reserveBoards);
});
