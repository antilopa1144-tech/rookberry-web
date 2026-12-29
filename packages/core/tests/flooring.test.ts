import { describe, expect, it } from "vitest";
import {
  computeFlooring,
  US_FLOOR_ROOMS,
  createDefaultFlooringInput,
} from "../src/calculators/flooring";

describe("computeFlooring", () => {
  it.each(US_FLOOR_ROOMS.map((room, i) => ({ room, area: [100, 120, 144, 192, 225][i]! })))(
    "uses exact square footage for $area sq ft", ({ room, area }) => {
      const plan = computeFlooring({ ...createDefaultFlooringInput("us", "imperial_frac"), ...room });
      expect(plan.netAreaM2 / 0.09290304).toBeCloseTo(area, 8);
      expect(plan.boxesToOrder).toBe(Math.ceil(area * 1.1 / 20));
    },
  );

  it("orders exactly eleven 20 sq ft cartons for 200 sq ft plus 10 percent", () => {
    const plan = computeFlooring({ ...createDefaultFlooringInput("us", "imperial_frac"), roomLengthMm: 6096, roomWidthMm: 3048 });
    expect(plan.boxesToOrder).toBe(11);
  });

  it("computes US LVP boxes, waste scenarios, transitions, and quarter-round", () => {
    const input = createDefaultFlooringInput("us", "imperial_frac");
    // 16 ft (4877 mm) x 12 ft (3658 mm) = 17.84 m² (~192 sq ft)
    const res = computeFlooring(input);

    expect(res.netAreaM2).toBeCloseTo(17.84, 1);
    // 17.84 * 1.10 / 1.858 = 10.56 -> 11 boxes recommended
    expect(res.boxesToOrder).toBe(11);
    expect(res.scenarios.tight.purchaseQuantity).toBeLessThanOrEqual(
      res.scenarios.recommended.purchaseQuantity,
    );
    expect(res.scenarios.safe.purchaseQuantity).toBeGreaterThanOrEqual(
      res.scenarios.recommended.purchaseQuantity,
    );
    expect(res.transitionStrips).toBe(2);
    expect(res.quarterRoundSticks).toBeGreaterThan(0);
    expect(res.pieces.length).toBeGreaterThan(40);
    expect(res.wholePiecesCount).toBeGreaterThan(0);
    expect(res.cutPiecesCount).toBeGreaterThan(0);
    expect(res.wholePiecesCount + res.cutPiecesCount).toBe(res.pieces.length);
    expect(res.proofSteps.length).toBeGreaterThanOrEqual(4);
  });

  it("handles L-shape cutout, herringbone waste, and UK/EU metric packs", () => {
    const base = createDefaultFlooringInput("eu", "metric");
    const rectRes = computeFlooring({
      ...base,
      roomShape: "rect",
      pattern: "random",
      includeUnderlayment: true,
    });
    const lRes = computeFlooring({
      ...base,
      roomShape: "l_shape",
      cutoutLengthMm: 1600,
      cutoutWidthMm: 1200,
      pattern: "herringbone",
      includeUnderlayment: true,
    });

    expect(lRes.netAreaM2).toBeLessThan(rectRes.netAreaM2);
    expect(lRes.activeScenario.wastePercent).toBe(20);
    expect(lRes.underlaymentRolls).toBeGreaterThanOrEqual(1);
    expect(lRes.materials.some((m) => m.id === "flooring-underlayment")).toBe(true);
  });

  it("includes 6-mil vapor barrier, self-leveler bags, and stair nosings when enabled", () => {
    const res = computeFlooring({
      ...createDefaultFlooringInput("us", "imperial_frac"),
      includeVaporBarrier: true,
      includeSelfLeveler: true,
      stairNosingCount: 5,
    });
    const ids = new Set(res.materials.map((m) => m.id));
    expect(ids.has("flooring-vapor-barrier")).toBe(true);
    expect(ids.has("flooring-self-leveler")).toBe(true);
    expect(ids.has("flooring-stair-nosings")).toBe(true);
    expect(res.materials.find((m) => m.id === "flooring-stair-nosings")?.purchaseCount).toBe(5);
  });
});

describe("floor plan coverage", () => {
  const room = {
    ...createDefaultFlooringInput("us", "metric"), roomLengthMm: 3010, roomWidthMm: 1050,
    plankLengthMm: 1000, plankWidthMm: 200, expansionGapMm: 5, pattern: "half" as const,
  };
  it("balances both borders without changing coverage in either direction", () => {
    expect(computeFlooring(room).lastRowWidthMm).toBeCloseTo(40);
    for (const layDirection of ["lengthwise", "widthwise"] as const) {
      const result = computeFlooring({ ...room, balanceEdges: true, layDirection,
        ...(layDirection === "widthwise" ? { roomLengthMm: 1050, roomWidthMm: 3010 } : {}) });
      expect(result.pieces[0]!.widthMm).toBeCloseTo(120);
      expect(result.pieces.at(-1)!.widthMm).toBeCloseTo(120);
      expect(result.pieces.reduce((a,p) => a + p.widthMm * p.lengthMm, 0)).toBeCloseTo(3000 * 1040);
    }
  });
  it("keeps a ten millimeter strip and flags capped previews", () => {
    expect(computeFlooring({ ...room, roomWidthMm: 1020 }).pieces.at(-1)!.widthMm).toBeCloseTo(10);
    const large = computeFlooring({ ...room, roomLengthMm: 30000, roomWidthMm: 30000 });
    expect(large.previewTruncated).toBe(true);
    expect(large.pieces).toHaveLength(2400);
  });
  for (const pattern of ["diagonal", "herringbone"] as const) {
    it(`covers the room once with ${pattern} planks`, () => {
      const { pieces } = computeFlooring({ ...room, pattern });
      for (let x = 5.37; x < 3005; x += 53) {
        for (let y = 5.71; y < 1045; y += 37) {
          expect(pieces.filter(p => {
            const c = Math.cos(p.rotationRad), s = Math.sin(p.rotationRad);
            const dx = x - p.cxMm, dy = y - p.cyMm;
            return Math.abs(dx*c + dy*s) < 500 && Math.abs(dy*c - dx*s) < 100;
          })).toHaveLength(1);
        }
      }
    });
  }
});

it("avoids nearly aligned running joints on a 16-foot run", () => {
  const { pieces } = computeFlooring({ ...createDefaultFlooringInput("us", "imperial_frac"),
    roomLengthMm: 4876.8, plankLengthMm: 1219.2, expansionGapMm: 9.525 });
  const ends = new Map<number, number>();
  for (const piece of pieces) {
    if (!ends.has(piece.rowIndex)) ends.set(piece.rowIndex, piece.lengthMm);
  }
  for (const [i, end] of ends) {
    if (!i) continue;
    const diff = Math.abs(end - ends.get(i - 1)!);
    expect(Math.min(diff, 1219.2 - diff)).toBeGreaterThanOrEqual(299.99);
  }
});
