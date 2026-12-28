import { SCENARIO_LIST } from "../engine/scenarios";
import { purchaseCeil } from "../engine/packaging";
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
    linearFeet: row.lengthMm * row.count / MM_PER_FOOT,
    bfEach: row.thicknessMm * row.widthMm * row.lengthMm / BOARD_FOOT_MM3,
  }));
  const netLinearFeet = lines.reduce((sum, line) => sum + line.linearFeet, 0);
  const netBf = lines.reduce((sum, line) => sum + line.bfEach * line.count, 0);
  const scenarios = SCENARIO_LIST.map(scenario => {
    const quantities = lines.map(line => purchaseCeil(line.count * (100 + scenario.wastePercent) / 100));
    const bf = lines.reduce((sum, line, i) => sum + line.bfEach * quantities[i]!, 0);
    const cents = bf * centsPerBf;
    return {
      ...scenario, quantities, bf,
      count: quantities.reduce((a, b) => a + b, 0),
      priceCents: Math.round(cents + 8 * Number.EPSILON * cents),
    };
  });
  if (scenarios.some(s => !Number.isSafeInteger(s.priceCents))) return null;
  return { lines, netBf, netLinearFeet, scenarios };
}

export type LumberSpecies = "pine" | "oak" | "walnut" | "maple" | "cedar";
export type LumberGrade = "rough_sawn" | "s4s_surfaced";

const SPECIES_DENSITY_KG_PER_M3: Record<LumberSpecies, { label: string; density: number }> = {
  pine: { label: "Southern Yellow / White Pine", density: 510 },
  cedar: { label: "Western Red Cedar", density: 370 },
  oak: { label: "Red / White Oak", density: 705 },
  maple: { label: "Hard Maple", density: 710 },
  walnut: { label: "Black Walnut", density: 640 },
};

export function computeBoardFootSpeciesWeight(
  totalBf: number,
  species: LumberSpecies = "oak",
  lumberGrade: LumberGrade = "rough_sawn",
) {
  const meta = SPECIES_DENSITY_KG_PER_M3[species] ?? SPECIES_DENSITY_KG_PER_M3.oak;
  const planingWastePercent = lumberGrade === "s4s_surfaced" ? 15 : 0;
  const adjustedBf = totalBf * (1 + planingWastePercent / 100);
  // 1 board foot = 0.00235974 m³
  const volumeM3 = Math.max(0, adjustedBf) * 0.002359737;
  const totalWeightKg = Math.round(volumeM3 * meta.density);
  const totalWeightLbs = Math.round(totalWeightKg * 2.20462);
  return {
    species,
    speciesLabel: meta.label,
    lumberGrade,
    planingWastePercent,
    adjustedBf,
    totalWeightKg,
    totalWeightLbs,
  };
}
