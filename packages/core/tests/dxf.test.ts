import { describe, expect, it } from "vitest";
import { calculatePanelCutLayout, generatePanelCutDxf, PANEL_CUT_STARTERS } from "../src";

describe("generatePanelCutDxf (CNC ASCII R12 DXF)", () => {
  it("generates valid R12 DXF with STOCK_SHEET, CUT_PARTS, and PART_LABELS in mm", () => {
    const layout = calculatePanelCutLayout({
      stockWidthMm: 1220,
      stockHeightMm: 2440,
      kerfMm: 3,
      edgeTrimMm: 0,
      minReusableOffcutMm: 300,
      allowRotation: true,
      parts: PANEL_CUT_STARTERS.uk[0]!.parts,
    });

    const dxf = generatePanelCutDxf(layout, { units: "mm" });

    expect(dxf).toContain("AC1009");
    expect(dxf).toContain("$INSUNITS\r\n70\r\n4");
    expect(dxf).toContain("STOCK_SHEET");
    expect(dxf).toContain("CUT_PARTS");
    expect(dxf).toContain("PART_LABELS");
    expect(dxf).toContain("EOF");

    // Count closed CUT_PARTS polylines == total placed pieces
    const cutPartPolylines = (dxf.match(/POLYLINE\r\n8\r\nCUT_PARTS/g) ?? []).length;
    expect(cutPartPolylines).toBe(layout.totalPieces);
  });

  it("scales coordinates to inches when units='in' and offsets multi-sheet layouts along X", () => {
    const layout = calculatePanelCutLayout({
      stockWidthMm: 1219.2, // 48 in
      stockHeightMm: 2438.4, // 96 in
      kerfMm: 3.175,
      edgeTrimMm: 0,
      minReusableOffcutMm: 304.8,
      allowRotation: true,
      parts: [
        { id: "p1", label: "Large Side", widthMm: 1000, heightMm: 2000, quantity: 2 },
      ],
    });

    expect(layout.totalSheets).toBe(2);
    const dxfIn = generatePanelCutDxf(layout, { units: "in", includeOffcuts: false });

    expect(dxfIn).toContain("$INSUNITS\r\n70\r\n1");
    expect(dxfIn).toContain("$MEASUREMENT\r\n70\r\n0");
    // Sheet #1 width = 48.000 in, height = 96.000 in
    expect(dxfIn).toContain("48.000");
    expect(dxfIn).toContain("96.000");
    // Sheet #2 starts at 48 + (150 / 25.4) = 53.906 in
    expect(dxfIn).toContain("53.906");
    expect(dxfIn).not.toContain("POLYLINE\r\n8\r\nREUSABLE_OFFCUTS");
  });
});
