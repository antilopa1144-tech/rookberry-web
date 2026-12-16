import { describe, expect, it } from "vitest";
import { computeWireGauge, createDefaultWireGaugeInput, MM_PER_FOOT } from "../src";

describe("Wire Gauge & Voltage Drop Engine", () => {
  it("selects 12 AWG copper governed by ampacity for a short 20A 120V US branch circuit", () => {
    const base = createDefaultWireGaugeInput("us");
    const res = computeWireGauge({
      ...base,
      voltage: 120,
      loadAmps: 20,
      oneWayLengthMm: 25 * MM_PER_FOOT,
      continuousLoad: false,
      material: "copper",
    });

    expect(res.recommendedSize?.id).toBe("12");
    expect(res.governingFactor).toBe("ampacity");
    expect(res.voltageDropPercent).toBeLessThan(3);
    expect(res.breakerRatingAmps).toBe(20);
  });

  it("upsizes wire gauge due to voltage drop on a long 150 ft 120V 20A run", () => {
    const base = createDefaultWireGaugeInput("us");
    const res = computeWireGauge({
      ...base,
      voltage: 120,
      loadAmps: 20,
      oneWayLengthMm: 150 * MM_PER_FOOT,
      continuousLoad: false,
      material: "copper",
      maxDropPercent: 3,
    });

    expect(res.recommendedSize?.id).toBe("6");
    expect(res.governingFactor).toBe("voltage_drop");
    expect(res.voltageDropPercent).toBeLessThanOrEqual(3);
  });

  it("applies 125% continuous load factor for 50A EV charger at 240V", () => {
    const base = createDefaultWireGaugeInput("us");
    const res = computeWireGauge({
      ...base,
      voltage: 240,
      loadAmps: 48,
      oneWayLengthMm: 60 * MM_PER_FOOT,
      continuousLoad: true,
      material: "copper",
    });

    expect(res.designAmps).toBe(60);
    expect(res.breakerRatingAmps).toBe(60);
    expect(res.recommendedSize?.id).toBe("6");
  });

  it("calculates IEC 3-phase metric drop using sqrt(3) and selects metric cable sizes", () => {
    const base = createDefaultWireGaugeInput("eu");
    const shortRes = computeWireGauge({
      ...base,
      voltage: 400,
      phase: "three",
      loadAmps: 32,
      oneWayLengthMm: 35_000,
      continuousLoad: false,
      material: "copper",
    });

    expect(shortRes.recommendedSize?.id).toBe("4mm2");
    expect(shortRes.voltageDropPercent).toBeLessThanOrEqual(3);
    expect(shortRes.breakerRatingAmps).toBe(32);

    const longRes = computeWireGauge({
      ...base,
      voltage: 400,
      phase: "three",
      loadAmps: 32,
      oneWayLengthMm: 45_000,
      continuousLoad: false,
      material: "copper",
    });
    expect(longRes.recommendedSize?.id).toBe("6mm2");
    expect(longRes.governingFactor).toBe("voltage_drop");
  });

  it("excludes invalid small aluminum sizes and maintains monotonic scenario cable runs", () => {
    const base = createDefaultWireGaugeInput("us");
    const res = computeWireGauge({
      ...base,
      voltage: 120,
      loadAmps: 15,
      oneWayLengthMm: 40 * MM_PER_FOOT,
      material: "aluminum",
    });

    expect(res.comparisonRows.some((r) => r.sizeId === "14" || r.sizeId === "12")).toBe(false);
    expect(res.warnings.length).toBeGreaterThan(1);

    const [tight, rec, safe] = res.scenarios;
    expect(tight!.exactRunM).toBeLessThan(rec!.exactRunM);
    expect(rec!.exactRunM).toBeLessThan(safe!.exactRunM);
    expect(tight!.purchaseRunM).toBeLessThanOrEqual(rec!.purchaseRunM);
    expect(rec!.purchaseRunM).toBeLessThanOrEqual(safe!.purchaseRunM);
  });

  it("returns recommendedSize null and empty materials when EU load exceeds max single-run table", () => {
    const base = createDefaultWireGaugeInput("eu");
    const res = computeWireGauge({
      ...base,
      voltage: 400,
      phase: "three",
      loadAmps: 250,
      oneWayLengthMm: 500_000,
      continuousLoad: true,
      material: "copper",
    });

    expect(res.recommendedSize).toBeNull();
    expect(res.governingFactor).toBe("exceeds_table");
    expect(res.recommendedAmpacity).toBe(0);
    expect(res.maxRecommendedLengthMm).toBe(0);
    expect(res.materials).toEqual([]);
    expect(res.warnings.some((w) => w.includes("exceeds single-run table"))).toBe(true);
  });

  it("applies high-ambient derating, adds conduit option, and generates voltage drop curve", () => {
    const res = computeWireGauge({
      ...createDefaultWireGaugeInput("us"),
      voltage: 120,
      loadAmps: 20,
      oneWayLengthMm: 20 * MM_PER_FOOT,
      ambientTempC: 45,
      includeConduitAndBoxes: true,
    });
    expect(res.tempDeratingFactor).toBe(0.82);
    expect(res.recommendedSize?.id).toBe("10");
    expect(res.voltageDropCurve.length).toBe(7);
    expect(res.materials.some((m) => m.id === "wire-conduit")).toBe(true);
  });
});
