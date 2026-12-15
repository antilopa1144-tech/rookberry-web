import { formatMm, type UnitSystem } from "@kerfkit/core";

// Show explicit units even for bare whole-foot measurements.
export function dimensionLabel(mm: number, units: UnitSystem, small = false) {
  if (units === "metric") return small ? Number(mm.toFixed(3)) + " mm" : Number((mm / 1000).toFixed(5)) + " m";
  return formatMm(mm, units, { style: small ? "inches-only" : "feet-inches" })
    .replace(/'$/, " ft").replace(/"$/, " in");
}
