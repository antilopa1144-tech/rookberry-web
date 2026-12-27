import { describe, expect, it } from "vitest";
import { computeConcrete, CONCRETE_PRESETS, createDefaultConcreteInput } from "../src/calculators/concrete";

describe("computeConcrete", () => {
  it("rounds each 4×4 ft pad bag order only after applying the allowance", () => {
    const pad = CONCRETE_PRESETS.us.find((p) => p.id === "us-pad-4x4")!;
    const orders = [
      ["us-80lb", [10, 10, 11]],
      ["us-60lb", [13, 14, 14]],
      ["us-40lb", [19, 20, 21]],
    ] as const;
    for (const [bagId, expected] of orders) {
      const result = computeConcrete({ ...createDefaultConcreteInput("us"), ...pad, bagId });
      expect(result.exactVolumeM3).toBeCloseTo(1.2192 ** 2 * 0.1016, 12);
      const { tight, recommended, safe } = result.scenarios;
      expect([tight.bagsCount, recommended.bagsCount, safe.bagsCount]).toEqual(expected);
      expect(result.materials[0]!.purchaseCount).toBe(recommended.bagsCount);
    }
  });

  it("computes US patio slab ready-mix yards and monotonic scenarios", () => {
    const input = createDefaultConcreteInput("us"); // 16' x 12' x 4" = 64 cu ft = 2.37 yd³
    const res = computeConcrete(input);

    expect(res.exactVolumeM3).toBeCloseTo(1.812, 2);
    expect(res.scenarios.tight.bagsCount).toBeLessThanOrEqual(res.scenarios.recommended.bagsCount);
    expect(res.scenarios.recommended.bagsCount).toBeLessThanOrEqual(res.scenarios.safe.bagsCount);
    expect(res.readyMixOrderUnits).toBe(3); // 2.37 * 1.1 = 2.61 yd³ -> rounded up to 0.5 yd³ = 3.0 yd³
    expect(res.warnings.length).toBe(0);
  });

  it("warns on short-load ready-mix orders and high bag counts", () => {
    const smallPour = computeConcrete({
      ...createDefaultConcreteInput("us"),
      lengthMm: 2000,
      widthMm: 2000,
      thicknessMm: 100,
      supplyMode: "ready-mix",
    });
    expect(smallPour.warnings.some((w) => w.includes("short-load"))).toBe(true);

    const hugeBags = computeConcrete({
      ...createDefaultConcreteInput("us"),
      supplyMode: "bags",
    });
    expect(hugeBags.activeScenario.bagsCount).toBeGreaterThan(45);
    expect(hugeBags.warnings.some((w) => w.includes("ready-mix truck"))).toBe(true);
  });

  it("computes cylindrical Sonotube pier and stepped stair volumes", () => {
    const piers = computeConcrete({
      ...createDefaultConcreteInput("eu"),
      shape: "column",
      diameterMm: 300,
      depthMm: 1000,
      quantity: 4,
    });
    // 4 * pi * 0.15^2 * 1 = 0.2827 m³
    expect(piers.exactVolumeM3).toBeCloseTo(0.283, 2);

    const steps = computeConcrete({
      ...createDefaultConcreteInput("eu"),
      shape: "steps",
      widthMm: 1000,
      stepCount: 3,
      stepRunMm: 300,
      stepRiseMm: 200,
      landingDepthMm: 0,
      quantity: 1,
    });
    // sum(1..3)=6 * 1 * 0.3 * 0.2 = 0.36 m³
    expect(steps.exactVolumeM3).toBeCloseTo(0.36, 3);
  });
});

describe("ready-mix purchase boundaries", () => {
  it("uses the unrounded demand for the displayed and purchased order", () => {
    const result = computeConcrete({
      ...createDefaultConcreteInput("eu"), shape: "slab", supplyMode: "ready-mix",
      scenario: "recommended", lengthMm: 4546, widthMm: 1000, thicknessMm: 100,
    });
    expect(result.exactVolumeM3).toBeCloseTo(0.4546, 12);
    expect(result.activeScenario.volumeM3).toBeCloseTo(0.50006, 12);
    expect(result.activeScenario.orderDisplay).toBe("1.00 m³");
    expect(result.materials[0]!.purchaseCount).toBe(1);
  });

  it.each(["us", "uk", "eu"] as const)("checks just below, on and above one truck increment in %s", (market) => {
    const step = market === "us" ? 0.5 * 0.9144 ** 3 : 0.5;
    const boundary = step * 10000 / 1.1;
    for (const delta of [-0.001, 0, 0.001]) {
      const res = computeConcrete({
        ...createDefaultConcreteInput(market), shape: "slab", supplyMode: "ready-mix",
        scenario: "recommended", lengthMm: boundary + delta, widthMm: 1000, thicknessMm: 100,
      });
      expect(res.readyMixOrderUnits).toBe(delta > 0 ? 1 : 0.5);
      expect(res.materials[0]!.purchaseCount).toBe(res.readyMixOrderUnits);
    }
  });

  it("matches an integer reference across 9,001 slab lengths", () => {
    const base = createDefaultConcreteInput("eu");
    const mismatches: number[] = [];
    for (let lengthMm = 1000; lengthMm <= 10000; lengthMm++) {
      const res = computeConcrete({
        ...base, shape: "slab", supplyMode: "ready-mix", scenario: "recommended",
        lengthMm, widthMm: 2000, thicknessMm: 100,
      });
      const order = Math.ceil(lengthMm * 22 / 50000) / 2;
      if (res.readyMixOrderUnits !== order || res.materials[0]!.purchaseCount !== order ||
          res.activeScenario.orderDisplay !== order.toFixed(2) + " m³") mismatches.push(lengthMm);
    }
    expect(mismatches).toEqual([]);
  });

  it("batches self-mix cement, sand, aggregate, and water for 1:2:3 and 1:2:4 ratios", () => {
    const res123 = computeConcrete({
      ...createDefaultConcreteInput("eu"),
      shape: "slab",
      supplyMode: "self-mix",
      mixRatio: "1:2:3",
      lengthMm: 4000,
      widthMm: 3000,
      thicknessMm: 100,
      scenario: "tight",
    });
    expect(res123.selfMixBreakdown.cementBags).toBeGreaterThanOrEqual(16);
    expect(res123.selfMixBreakdown.waterLiters).toBeGreaterThan(150);
    expect(res123.materials.some((m) => m.id === "concrete-cement")).toBe(true);
    expect(res123.materials.some((m) => m.id === "concrete-sand")).toBe(true);
    expect(res123.materials.some((m) => m.id === "concrete-aggregate")).toBe(true);

    const res124 = computeConcrete({
      ...createDefaultConcreteInput("eu"),
      shape: "slab",
      supplyMode: "self-mix",
      mixRatio: "1:2:4",
      lengthMm: 4000,
      widthMm: 3000,
      thicknessMm: 100,
      scenario: "tight",
    });
    expect(res124.selfMixBreakdown.cementBags).toBeLessThan(res123.selfMixBreakdown.cementBags);
  });

  it("includes vapor barrier, XPS foam, control joints, rebar chairs, tie wire, and form stakes for slabs", () => {
    const res = computeConcrete({
      ...createDefaultConcreteInput("us"),
      includeVaporBarrier: true,
      includeInsulation: true,
      insulationThicknessMm: 50,
      includeControlJoints: true,
      includeRebar: true,
      includeFormwork: true,
    });
    const ids = new Set(res.materials.map((m) => m.id));
    expect(ids.has("concrete-vapor-barrier")).toBe(true);
    expect(ids.has("concrete-xps-insulation")).toBe(true);
    expect(ids.has("concrete-rebar-chairs")).toBe(true);
    expect(ids.has("concrete-tie-wire")).toBe(true);
    expect(ids.has("concrete-form-stakes")).toBe(true);
    expect(ids.has("concrete-expansion-strip")).toBe(true);
    expect(res.controlJointSpacingMm).toBe(3000);
    expect(res.controlJointCutsAlongL).toBeGreaterThanOrEqual(1);
    expect(res.controlJointCutsAlongW).toBeGreaterThanOrEqual(1);
    expect(res.controlJointLinearM).toBeGreaterThan(0);
  });
});

describe("US bag yield boundaries", () => {
  it.each([["us-80lb", 45], ["us-60lb", 60], ["us-40lb", 90]] as const)(
    "orders exactly one cubic yard at the specified yield for %s", (bagId, count) => {
      const input = { ...createDefaultConcreteInput("us"), bagId, supplyMode: "bags" as const };
      const waste = computeConcrete(input).scenarios.recommended.wastePercent;
      // Make the volume after the waste allowance exactly 27 cubic feet.
      const widthMm = 3000;
      const lengthMm = 2000;
      const thicknessMm = 914.4 ** 3 / (lengthMm * widthMm * (1 + waste / 100));
      const order = (extra: number) => computeConcrete({
        ...input, widthMm, lengthMm, thicknessMm: thicknessMm + extra,
      }).scenarios.recommended.bagsCount;
      expect(order(0)).toBe(count);
      expect(order(0.01)).toBe(count + 1);
    },
  );
});
