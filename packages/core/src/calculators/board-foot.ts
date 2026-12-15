import { SCENARIO_LIST } from "../engine/scenarios";
import { MM_PER_FOOT, MM_PER_INCH } from "../units/dimension";

export interface LumberRow {
  thicknessMm: number;
  widthMm: number;
  lengthMm: number;
  count: number;
}

const BOARD_FOOT_MM3 = MM_PER_INCH * MM_PER_FOOT ** 2;

// Quantities are finished boards. Buy spare whole pieces separately for each size.
export function computeBoardFeet(rows: readonly LumberRow[], centsPerBf: number) {
  if (!rows.length || !Number.isSafeInteger(centsPerBf) || centsPerBf < 0) return null;
  for (const row of rows) {
    if (!Number.isSafeInteger(row.count) || row.count < 1 || row.count > 100000 ||
        ![row.thicknessMm, row.widthMm, row.lengthMm].every(n => Number.isFinite(n) && n > 0 && n <= 50000)) return null;
  }
  const lines = rows.map(row => ({
    ...row,
    bfEach: row.thicknessMm * row.widthMm * row.lengthMm / BOARD_FOOT_MM3,
  }));
  const netBf = lines.reduce((sum, line) => sum + line.bfEach * line.count, 0);
  const scenarios = SCENARIO_LIST.map(scenario => {
    const quantities = lines.map(line => Math.ceil(line.count * (100 + scenario.wastePercent) / 100));
    const bf = lines.reduce((sum, line, i) => sum + line.bfEach * quantities[i]!, 0);
    const cents = bf * centsPerBf;
    return {
      ...scenario, quantities, bf,
      count: quantities.reduce((a, b) => a + b, 0),
      priceCents: Math.round(cents + 8 * Number.EPSILON * cents),
    };
  });
  if (scenarios.some(s => !Number.isSafeInteger(s.priceCents))) return null;
  return { lines, netBf, scenarios };
}
