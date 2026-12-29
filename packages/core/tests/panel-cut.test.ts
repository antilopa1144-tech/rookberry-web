import { describe, expect, it } from "vitest";
import {
  calculatePanelCutLayout,
  comparePanelGrainRotation, panelGridYield, wallPanelList, offcutYield,
  PANEL_STOCK_PRESETS,
} from "../src/layouts/panel-cut";
import { MM_PER_FOOT, MM_PER_INCH } from "../src/units/dimension";

describe("calculatePanelCutLayout", () => {
  it("packs 4x8 ft plywood cabinet panels with kerf deduction", () => {
    const ply = PANEL_STOCK_PRESETS.us[0]!;
    const res = calculatePanelCutLayout({
      stockWidthMm: ply.widthMm,
      stockHeightMm: ply.heightMm,
      kerfMm: 3.175,
      edgeTrimMm: 0,
      minReusableOffcutMm: 304.8,
      allowRotation: true,
      parts: [
        { id: "p1", label: "Side", widthMm: 23 * MM_PER_INCH, heightMm: 34 * MM_PER_INCH, quantity: 4 },
        { id: "p2", label: "Shelf", widthMm: 22 * MM_PER_INCH, heightMm: 30 * MM_PER_INCH, quantity: 2 },
      ],
    });

    expect(res.totalPieces).toBe(6);
    expect(res.totalSheets).toBe(2);
    expect(res.unplacedParts).toHaveLength(0);
    expect(res.wastePercent).toBeGreaterThan(0);
    expect(res.wastePercent).toBeLessThan(60);
  });

  it("uses fewer sheets or reduces waste when 90-degree rotation is allowed", () => {
    const locked = calculatePanelCutLayout({
      stockWidthMm: 4 * MM_PER_FOOT,
      stockHeightMm: 8 * MM_PER_FOOT,
      kerfMm: 3,
      edgeTrimMm: 0,
      minReusableOffcutMm: 300,
      allowRotation: false,
      parts: [
        { id: "p1", label: "Strip", widthMm: 2300, heightMm: 400, quantity: 3, canRotate: true },
      ],
    });

    const rotated = calculatePanelCutLayout({
      stockWidthMm: 4 * MM_PER_FOOT,
      stockHeightMm: 8 * MM_PER_FOOT,
      kerfMm: 3,
      edgeTrimMm: 0,
      minReusableOffcutMm: 300,
      allowRotation: true,
      parts: [
        { id: "p1", label: "Strip", widthMm: 2300, heightMm: 400, quantity: 3, canRotate: true },
      ],
    });

    expect(locked.unplacedParts.length).toBe(1);
    expect(rotated.unplacedParts.length).toBe(0);
    expect(rotated.totalSheets).toBe(1);
    expect(rotated.rotatedPieces).toBe(3);
  });

  it("reports oversized parts that exceed sheet dimensions in unplacedParts", () => {
    const res = calculatePanelCutLayout({
      stockWidthMm: 1220,
      stockHeightMm: 2440,
      kerfMm: 3,
      edgeTrimMm: 0,
      minReusableOffcutMm: 300,
      allowRotation: true,
      parts: [
        { id: "ok", label: "Shelf", widthMm: 400, heightMm: 800, quantity: 2 },
        { id: "huge", label: "Long Top", widthMm: 400, heightMm: 2600, quantity: 1 },
      ],
    });

    expect(res.totalPieces).toBe(2);
    expect(res.unplacedParts).toHaveLength(1);
    expect(res.unplacedParts[0]!.partId).toBe("huge");
  });

  it("respects edge trim margin when fitting edge-to-edge panels", () => {
    const noTrim = calculatePanelCutLayout({
      stockWidthMm: 1220,
      stockHeightMm: 2440,
      kerfMm: 3,
      edgeTrimMm: 0,
      minReusableOffcutMm: 300,
      allowRotation: false,
      parts: [{ id: "full", label: "Full Panel", widthMm: 1215, heightMm: 2435, quantity: 1 }],
    });

    const withTrim = calculatePanelCutLayout({
      stockWidthMm: 1220,
      stockHeightMm: 2440,
      kerfMm: 3,
      edgeTrimMm: 10,
      minReusableOffcutMm: 300,
      allowRotation: false,
      parts: [{ id: "full", label: "Full Panel", widthMm: 1215, heightMm: 2435, quantity: 1 }],
    });

    expect(noTrim.totalPieces).toBe(1);
    expect(withTrim.totalPieces).toBe(0);
    expect(withTrim.unplacedParts).toHaveLength(1);
  });

  it("tags large leftover strips as reusable offcuts", () => {
    const res = calculatePanelCutLayout({
      stockWidthMm: 1250,
      stockHeightMm: 2500,
      kerfMm: 3,
      edgeTrimMm: 0,
      minReusableOffcutMm: 300,
      allowRotation: false,
      parts: [{ id: "half", label: "Cabinet Side", widthMm: 600, heightMm: 1200, quantity: 1 }],
    });

    expect(res.totalSheets).toBe(1);
    expect(res.reusableOffcuts.length).toBeGreaterThanOrEqual(1);
    expect(res.reusableOffcuts.every((o) => Math.min(o.widthMm, o.heightMm) >= 300)).toBe(true);
  });

  it("builds EU DIN 2500x1250 preset and 3 purchase scenarios", () => {
    const euDin = PANEL_STOCK_PRESETS.eu[0]!;
    const res = calculatePanelCutLayout({
      stockWidthMm: euDin.widthMm,
      stockHeightMm: euDin.heightMm,
      kerfMm: euDin.kerfMm,
      edgeTrimMm: 5,
      minReusableOffcutMm: 300,
      allowRotation: true,
      parts: [
        { id: "e1", label: "Side", widthMm: 600, heightMm: 2000, quantity: 4 },
      ],
    });

    expect(res.totalSheets).toBe(2);
    expect(res.scenarios).toHaveLength(3);
    expect(res.scenarios[0]!.sheets).toBe(2);
    expect(res.scenarios[1]!.sheets).toBe(3);
    expect(res.scenarios[2]!.sheets).toBe(3);
  });

  it("compares grain-locked vs free rotation sheet counts via comparePanelGrainRotation", () => {
    const cmp = comparePanelGrainRotation({
      stockWidthMm: 4 * MM_PER_FOOT,
      stockHeightMm: 8 * MM_PER_FOOT,
      kerfMm: 3,
      edgeTrimMm: 0,
      minReusableOffcutMm: 300,
      allowRotation: true,
      parts: [{ id: "p1", label: "Rail", widthMm: 2200, heightMm: 400, quantity: 3, canRotate: true }],
    });
    expect(cmp.freeSheets).toBe(1);
    expect(cmp.lockedSheets).toBe(0);
  });

  it("nests a 250-part cabinet shop batch with Multi-Strategy Optimizer 2.0 in under 250ms", () => {
    const start = performance.now();
    const res = calculatePanelCutLayout({
      stockWidthMm: 1220,
      stockHeightMm: 2440,
      kerfMm: 3.175,
      edgeTrimMm: 6,
      minReusableOffcutMm: 250,
      allowRotation: true,
      parts: [
        { id: "c1", label: "Carcass Side", widthMm: 580, heightMm: 720, quantity: 60 },
        { id: "c2", label: "Base Deck", widthMm: 580, heightMm: 760, quantity: 40 },
        { id: "c3", label: "Adjustable Shelf", widthMm: 550, heightMm: 756, quantity: 60 },
        { id: "c4", label: "Drawer Front", widthMm: 240, heightMm: 596, quantity: 50 },
        { id: "c5", label: "Stretcher Rail", widthMm: 110, heightMm: 760, quantity: 40 },
      ],
    });
    const elapsedMs = performance.now() - start;

    expect(res.totalPieces).toBe(250);
    expect(res.unplacedParts).toHaveLength(0);
    expect(res.strategyUsed.length).toBeGreaterThan(5);
    expect(res.baselineSheets).toBeGreaterThanOrEqual(res.totalSheets);
    expect(res.sheetsSavedVsBaseline).toBe(res.baselineSheets - res.totalSheets);
    expect(elapsedMs).toBeLessThan(250);
  });
});

describe("US sheet projects", () => {
  const stock = { stockWidthMm: 1219.2, stockHeightMm: 2438.4, kerfMm: 3.175,
    allowRotation: false, edgeTrimMm: 0, minReusableOffcutMm: 304.8 };

  it.each([[48, 12, 9, 2], [48, 11.875, 12, 1], [49, 12, 12, 1]])(
    "fits shelf grids on %i inch stock at %f depth", (width, depth, yieldCount, sheets) => {
      const part = { id: "s", label: "Shelf", quantity: 12, widthMm: depth * MM_PER_INCH, heightMm: 30 * MM_PER_INCH };
      const job = { ...stock, parts: [part], stockWidthMm: width * MM_PER_INCH, stockHeightMm: (width + 48) * MM_PER_INCH };
      expect(panelGridYield(job, part).count).toBe(yieldCount);
      const plan = calculatePanelCutLayout(job);
      expect(plan.totalSheets).toBe(sheets);
      expect(plan.totalPieces).toBe(12);
      expect(plan.unplacedParts).toHaveLength(0);
    });

  it("uses end rip dimensions after kerf for a blank wall", () => {
    const parts = wallPanelList(3048, 2438.4, "OSB");
    const plan = calculatePanelCutLayout({ ...stock, parts });
    expect(plan.totalSheets).toBe(3);
    expect(offcutYield(plan, 12 * MM_PER_INCH, 30 * MM_PER_INCH, false)[0]?.count).toBe(3);
    expect(offcutYield(plan, 30 * MM_PER_INCH, 12 * MM_PER_INCH, false)).toHaveLength(0);
    expect(offcutYield(plan, 30 * MM_PER_INCH, 12 * MM_PER_INCH, true)[0]?.count).toBe(3);
    expect(offcutYield(plan, NaN, 300, true)).toHaveLength(0);
    expect(plan.reusableOffcuts[0]?.widthMm).toBeCloseTo(23.875 * MM_PER_INCH);
    expect(wallPanelList(3657.6, 2438.4, "Plywood")).toHaveLength(1);
    expect(wallPanelList(3048, 2500, "OSB")).toHaveLength(0);
  });

  it("respects rotation locks and trim in single-part yields", () => {
    const part = { id: "a", label: "Wide", widthMm: 1500, heightMm: 600, quantity: 1 };
    const job = { ...stock, parts: [part], allowRotation: true };
    expect(panelGridYield(job, part).count).toBe(2);
    expect(panelGridYield(job, { ...part, canRotate: false }).count).toBe(0);
    expect(panelGridYield({ ...job, edgeTrimMm: 15 }, part).count).toBe(1);
  });
});
