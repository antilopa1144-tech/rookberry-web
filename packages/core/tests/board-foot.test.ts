import { describe, expect, it } from "vitest";
import { computeBoardFeet, computeBoardFootSpeciesWeight } from "../src/calculators/board-foot";

const board = { thicknessMm: 25.4, widthMm: 152.4, lengthMm: 2438.4, count: 10 };
describe("board foot tally", () => {
  it("keeps the nominal input and rounds only the purchased piece count and final cents", () => {
    const result = computeBoardFeet([board], 425)!;
    expect(result.netBf).toBeCloseTo(40, 10);
    expect(result.scenarios.map(s => s.count)).toEqual([11, 11, 12]);
    expect(result.scenarios[1]!.priceCents).toBe(18700);
  });
  it("rounds spare boards per size, including at an exact 5% boundary", () => {
    const result = computeBoardFeet([{ ...board, count: 20 }, { ...board, widthMm: 304.8, count: 1 }], 0)!;
    expect(result.netBf).toBeCloseTo(88);
    expect(result.scenarios[0]!.quantities).toEqual([21, 2]);
    expect(result.scenarios[0]!.bf).toBeCloseTo(100);
  });
  it("handles metric stock and half cents", () => {
    expect(computeBoardFeet([{ ...board, thicknessMm: 25, widthMm: 100, lengthMm: 2000 }], 0)!.netBf).toBeCloseTo(21.1888, 4);
    expect(computeBoardFeet([{ ...board, widthMm: 19.05 }], 1)!.scenarios[0]!.priceCents).toBe(6);
  });
  it("rejects missing, fractional and invalid inputs", () => {
    expect(computeBoardFeet([], 5)).toBeNull();
    expect(computeBoardFeet([{ ...board, count: 1.5 }], 5)).toBeNull();
    expect(computeBoardFeet([{ ...board, widthMm: NaN }], 5)).toBeNull();
    expect(computeBoardFeet([board], -1)).toBeNull();
  });

  it("computes species dry weight and S4S planing waste allowance", () => {
    const rough = computeBoardFootSpeciesWeight(100, "oak", "rough_sawn");
    const s4s = computeBoardFootSpeciesWeight(100, "oak", "s4s_surfaced");
    expect(rough.totalWeightKg).toBeGreaterThan(150);
    expect(s4s.adjustedBf).toBeCloseTo(115, 4);
    expect(s4s.totalWeightLbs).toBeGreaterThan(rough.totalWeightLbs);
  });
});

it("converts each billed cross section separately before summing linear footage", () => {
  const result = computeBoardFeet([{ ...board, count: 1 }, { ...board, thicknessMm: 50.8, count: 2 }], 0)!;
  expect(result.netLinearFeet).toBeCloseTo(24);
  expect(result.netBf).toBeCloseTo(20);
});
