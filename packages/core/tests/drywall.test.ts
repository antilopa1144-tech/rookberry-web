import { describe, expect, it } from "vitest";
import { computeDrywall, createDefaultDrywallInput } from "../src/calculators/drywall";

describe("computeDrywall", () => {
  it("calculates US room drywall with openings deduction and monotonic scenarios", () => {
    const input = createDefaultDrywallInput("us");
    const result = computeDrywall(input);

    expect(result.scenarios.tight.purchaseSheets).toBeLessThanOrEqual(
      result.scenarios.recommended.purchaseSheets,
    );
    expect(result.scenarios.recommended.purchaseSheets).toBeLessThanOrEqual(
      result.scenarios.safe.purchaseSheets,
    );
    expect(result.geometry.openingsAreaM2).toBeGreaterThan(0);
    expect(result.materials.some((m) => m.id === "drywall-sheets")).toBe(true);
    expect(result.materials.some((m) => m.id === "joint-compound")).toBe(true);
    expect(result.materials.find((m) => m.id === "framing-plates")?.subtitle).toContain("Double top plate");
  });

  it("switches terminology and standards cleanly for UK and EU", () => {
    const uk = computeDrywall(createDefaultDrywallInput("uk"));
    expect(uk.materials[0]?.name).toContain("Plasterboard");
    expect(uk.materials.find((m) => m.id === "joint-tape")?.name).toContain("Scrim Tape");

    const eu = computeDrywall(createDefaultDrywallInput("eu"));
    expect(eu.materials[0]?.name).toContain("Gypsum Board");
    expect(eu.materials.find((m) => m.id === "framing-studs")?.name).toContain("CW Vertical Studs");
  });

  it("doubles cladding area for two-sided partitions without doubling framing", () => {
    const single = computeDrywall({
      ...createDefaultDrywallInput("eu"),
      scope: "single-wall",
      openings: [],
    });
    const partition = computeDrywall({
      ...createDefaultDrywallInput("eu"),
      scope: "partition",
      openings: [],
    });

    expect(partition.geometry.netAreaM2).toBeCloseTo(single.geometry.netAreaM2 * 2, 2);
    const singleStuds = single.materials.find((m) => m.id === "framing-studs")?.purchaseCount;
    const partStuds = partition.materials.find((m) => m.id === "framing-studs")?.purchaseCount;
    expect(partStuds).toBe(singleStuds);
  });

  it("scales joint compound for Q4 vs Q2 and adds Moisture Green, corner beads, and acoustic insulation", () => {
    const q2 = computeDrywall({
      ...createDefaultDrywallInput("us"),
      finishLevel: "Q2",
      boardType: "standard",
      outsideCornersCount: 3,
      includeInsulation: true,
    });
    const q4 = computeDrywall({
      ...createDefaultDrywallInput("us"),
      finishLevel: "Q4",
      boardType: "moisture",
      outsideCornersCount: 3,
      includeInsulation: true,
    });

    const mudQ2 = q2.materials.find((m) => m.id === "joint-compound")!;
    const mudQ4 = q4.materials.find((m) => m.id === "joint-compound")!;
    expect(mudQ4.purchaseCount).toBeGreaterThanOrEqual(mudQ2.purchaseCount);
    expect(q4.materials[0]?.name).toContain("Moisture-Resistant");
    expect([...q4.materials, ...q2.materials].every(item => item.defaultUnitPrice === 0)).toBe(true);
    expect(q4.materials.some((m) => m.id === "corner-beads")).toBe(true);
    expect(q4.materials.some((m) => m.id === "acoustic-insulation")).toBe(true);
  });
});
