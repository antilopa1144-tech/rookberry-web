import { describe, expect, it } from "vitest";
import { estimateLaborFromBom } from "../src";

describe("estimateLaborFromBom", () => {
  it("estimates multi-trade installation hours & crew days from BOM lines", () => {
    const res = estimateLaborFromBom(
      [
        { sourceTool: "room-takeoff", name: "Drywall Sheet 4x8", purchaseCount: 16, purchaseUnitLabel: "sheets" },
        { sourceTool: "room-takeoff", name: "Interior Wall Paint", purchaseCount: 2, purchaseUnitLabel: "gal" },
        { sourceTool: "tile", name: "Porcelain Floor Tile", purchaseCount: 8, purchaseUnitLabel: "boxes" },
      ],
      "us",
    );

    expect(res.recommendedHours).toBeGreaterThan(15);
    expect(res.crewDays).toBeGreaterThan(1.5);
    expect(res.breakdown).toHaveLength(3);
  });

  it("returns 0 hours for empty BOM", () => {
    const res = estimateLaborFromBom([], "uk");
    expect(res.recommendedHours).toBe(0);
    expect(res.crewDays).toBe(0);
    expect(res.breakdown).toEqual([]);
  });
});
