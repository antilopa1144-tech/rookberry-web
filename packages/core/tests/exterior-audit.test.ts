import { expect, it } from "vitest";
import * as c from "../src";

it("reserves a complete gate before rounding each connected run into bays", () => {
  const raw = { ...c.createDefaultFenceInput("uk"), postSpacingMm: 2000, gateCount: 1, gateWidthMm: 1000,
    runs: [{ id: "1", label: "A", lengthMm: 5000 }, { id: "2", label: "B", lengthMm: 2000 }] };
  const r = c.computeFence(raw);
  expect([r.netFencedMm, r.bayCount, r.postCount, r.railCount]).toEqual([6000, 3, 5, 3 * raw.railsPerBay]);
  expect(c.computeFence({ ...raw, gateCount: 2, gateWidthMm: 3000 }).materials).toEqual([]);
  const gate = c.computeFence({ ...raw, runs: [raw.runs[1]!], gateWidthMm: 2000, includeStain: true });
  expect([gate.bayCount, gate.postCount, gate.stainTins]).toEqual([0, 2, 0]);
  expect(gate.materials.some((m) => m.id === "fence-rails")).toBe(false);
});

it("does not invent wall area when openings cover all or nearly all of the wall", () => {
  const wall = { wallLengthMm: 1000, wallHeightMm: 1000 };
  const brick = { ...c.createDefaultMasonryInput("us"), ...wall, openingCount: 1,
    openingWidthMm: 1000, openingHeightMm: 1000, includeFooting: true };
  const r = c.computeMasonry(brick);
  expect([r.netAreaM2, r.unitsPurchase, r.mortarBags, r.footingConcreteBags]).toEqual([0, 0, 0, 0]);
  expect(r.materials).toEqual([]);
  expect(c.computeMasonry({ ...brick, openingWidthMm: 900 }).netAreaM2).toBeCloseTo(0.1);
  const siding = { ...c.createDefaultSidingInput("us"), ...wall, wallCount: 1, gableCount: 0,
    doorCount: 0, windowCount: 1, windowWidthMm: 1000, windowHeightMm: 1200 };
  expect(c.computeSiding(siding).materials).toEqual([]);
  expect(c.computeSiding({ ...siding, windowHeightMm: 800 }).netAreaM2).toBeCloseTo(0.2);
});

it("counts corners, whole joist cuts and dropped beam depth, including custom posts", () => {
  const raw = { ...c.createDefaultDeckInput("uk"), orientation: "along-length" as const,
    deckLengthMm: 4000, deckWidthMm: 2000, joistSpacingMm: 400, deckElevationMm: 600,
    includeRailing: true, railingSides: 4 as const, attachedToHouse: false };
  const r = c.computeDeck(raw);
  expect(r.framingSummary.railingPostCount).toBe(10);
  expect(r.framingSummary.postHeightMm).toBe(222);
  expect(r.materials.find(m => m.id === "deck-joists")?.purchaseCount).toBeGreaterThanOrEqual(11);
  const high = c.computeDeck({ ...raw, deckElevationMm: 3500 });
  expect(high.materials.find(m => m.id === "deck-posts")?.name).toContain("Long support");
  const low = c.computeDeck({ ...raw, deckElevationMm: 300 });
  expect(low.materials.some(m => m.id === "deck-posts")).toBe(false);
});

it("cannot cut two 500.01 mm deck pieces from a 1003 mm board with a 3 mm kerf", () => {
  const r = c.computeDeck({ ...c.createDefaultDeckInput("uk"), orientation: "along-length",
    deckLengthMm: 500.01, deckWidthMm: 500, boardWidthMm: 250, gapMm: 0,
    boardLengthMm: 1003, sawKerfMm: 3, stagger: "half" });
  expect(r.baseBoards).toBe(2);
});

it("counts all worktop strips and joins and rejects overlapping wings", () => {
  const raw = { ...c.createDefaultCountertopInput("uk", "metric"), layout: "straight" as const,
    mainRunMm: 2500, depthMm: 900, includeIsland: false, presetId: "uk-laminate-3m" };
  const r = c.computeCountertop(raw);
  expect([r.slabsToOrder, r.linearRunM, r.seamCount]).toEqual([2, 5, 1]);
  expect(c.computeCountertop({ ...raw, mainRunMm: 9500, depthMm: 600 }).seamCount).toBe(3);
  expect(c.computeCountertop({ ...raw, layout: "u_shape", mainRunMm: 1500 }).materials).toEqual([]);
});

it("keeps fractional square metres through the 85% slab yield boundary", () => {
  const raw = { ...c.createDefaultCountertopInput("us", "metric"), layout: "straight" as const,
    depthMm: 1000, includeIsland: false, presetId: "us-quartz-jumbo", wasteMode: "recommended" as const };
  // 3.2 × 1.6 × 0.85 = 4.352 usable. 3.957 × 1.1 = 4.3527.
  expect(c.computeCountertop({ ...raw, mainRunMm: 3957 }).slabsToOrder).toBe(2);
  expect(c.computeCountertop({ ...raw, mainRunMm: 3956 }).slabsToOrder).toBe(1);
});

it("keeps the floor but excludes impossible wall orders in the shared room and 3D planner", () => {
  const dims = { roomLengthMm: 2000, roomWidthMm: 2000, ceilingHeightMm: 2500 };
  const room = c.computeRoomProject({ ...c.createDefaultRoomProjectInput("uk", "metric"), ...dims,
    doorCount: 4, doorHeightMm: 2500, doorWidthMm: 2000, windowCount: 0 });
  expect(room.geometry.netWallAreaM2).toBe(0);
  expect(room.trades.find(t => t.id === "drywall")?.materials).toEqual([]);
  const plan = c.computeRoom3d({ ...c.createDefaultRoom3dInput("uk", "metric"), ...dims,
    openings: (["north", "south", "west", "east"] as const).map(wall => ({
      wall, id: wall, kind: "door" as const, offsetMm: 0, sillHeightMm: 0, widthMm: 2000, heightMm: 2500,
    })) });
  expect([plan.netWallAreaM2, plan.baseboardRunM]).toEqual([0, 0]);
  expect(plan.materials.some(m => m.id.startsWith("room-wall") || m.id === "room-baseboard")).toBe(false);
});
