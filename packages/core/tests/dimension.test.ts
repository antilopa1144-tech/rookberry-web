import { describe, expect, it } from "vitest";
import {
  formatArea,
  formatLiquid,
  formatMm,
  MM_PER_FOOT,
  MM_PER_INCH,
  parseDimensionToMm,
} from "../src/units/dimension";

describe("parseDimensionToMm", () => {
  it("parses mixed US feet, inches, and fractions", () => {
    const res = parseDimensionToMm(`12' 4 3/8"`, { unitSystem: "imperial_frac" });
    expect(res).not.toBeNull();
    expect(res!.mm).toBeCloseTo(12 * MM_PER_FOOT + 4.375 * MM_PER_INCH, 2);
    expect(res!.normalized).toBe(`12' 4 3/8"`);
  });

  it("parses compact carpenter hyphenated notation", () => {
    const res = parseDimensionToMm(`48-1/2"`, { unitSystem: "imperial_frac" });
    expect(res?.mm).toBeCloseTo(48.5 * MM_PER_INCH, 2);
  });

  it("parses inline math expressions safely", () => {
    const imperial = parseDimensionToMm(`12' 6" + 4' 2"`, { unitSystem: "imperial_frac" });
    expect(imperial?.mm).toBeCloseTo((16 * 12 + 8) * MM_PER_INCH, 2);

    const metric = parseDimensionToMm(`2400 - 80`, {
      unitSystem: "metric",
      defaultBareUnit: "mm",
    });
    expect(metric?.mm).toBe(2320);
  });

  it("parses metric units regardless of active unitSystem", () => {
    expect(parseDimensionToMm("3.75m", { unitSystem: "imperial_frac" })?.mm).toBe(3750);
    expect(parseDimensionToMm("245cm", { unitSystem: "metric" })?.mm).toBe(2450);
  });

  it("P0.1: parses European decimal commas accurately without 10x/100x blowup (DE/ES/PL)", () => {
    expect(parseDimensionToMm("3,5 m", { unitSystem: "metric" })?.mm).toBe(3500);
    expect(parseDimensionToMm("3,5", { unitSystem: "metric", defaultBareUnit: "m" })?.mm).toBe(3500);
    expect(parseDimensionToMm("12,5 mm", { unitSystem: "metric" })?.mm).toBe(12.5);
    expect(parseDimensionToMm("1,20 m", { unitSystem: "metric" })?.mm).toBe(1200);
    expect(parseDimensionToMm("1 250,5 mm", { unitSystem: "metric" })?.mm).toBe(1250.5);
    expect(parseDimensionToMm("1.250,5 mm", { unitSystem: "metric" })?.mm).toBe(1250.5);
    expect(parseDimensionToMm("1,250.5 mm", { unitSystem: "metric" })?.mm).toBe(1250.5);
    expect(parseDimensionToMm("1,250 mm", { unitSystem: "metric" })?.mm).toBe(1250);
    expect(parseDimensionToMm("1,250 m", { unitSystem: "metric" })?.mm).toBe(1250);
    expect(parseDimensionToMm("0,125 m", { unitSystem: "metric" })?.mm).toBe(125);
    // Ambiguous bare 3-digit comma must be rejected rather than silently multiplied by 1000
    expect(parseDimensionToMm("1,234", { unitSystem: "metric", defaultBareUnit: "m" })).toBeNull();
  });

  it("rejects empty, zero, and malformed inputs", () => {
    expect(parseDimensionToMm("", { unitSystem: "metric" })).toBeNull();
    expect(parseDimensionToMm("0", { unitSystem: "metric" })).toBeNull();
    expect(parseDimensionToMm("abc", { unitSystem: "imperial_frac" })).toBeNull();
    expect(parseDimensionToMm("4/0", { unitSystem: "imperial_frac" })).toBeNull();
  });
});

describe("formatMm and regional formatters", () => {
  it("handles carry-over rounding to 1/16 inch", () => {
    const almostThirteenFeet = (12 * 12 + 11 + 31 / 32) * MM_PER_INCH;
    expect(formatMm(almostThirteenFeet, "imperial_frac")).toBe(`13'`);
  });

  it("formats inches-only below 1 foot and feet-inches above", () => {
    expect(formatMm(8.375 * MM_PER_INCH, "imperial_frac")).toBe(`8 3/8"`);
    expect(formatMm(92.625 * MM_PER_INCH, "imperial_frac", { style: "inches-only" })).toBe(`92 5/8"`);
  });

  it("formats metric mm and m cleanly", () => {
    expect(formatMm(450, "metric")).toBe("450 mm");
    expect(formatMm(2438, "metric", { metricUnit: "m" })).toBe("2.44 m");
  });

  it("formats areas and liquids per region", () => {
    expect(formatArea(10, "imperial_frac")).toContain("sq ft");
    expect(formatArea(10, "metric")).toBe("10.00 m²");
    expect(formatLiquid(3.78541, "us")).toBe("1.00 gal");
    expect(formatLiquid(5, "uk")).toBe("5.0 L");
  });
});
