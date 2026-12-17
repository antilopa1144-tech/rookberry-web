import { describe, expect, it } from "vitest";
import { getStarterAssemblies } from "../src/templates/starter-assemblies";

describe("starter trade assemblies", () => {
  it.each(["us", "uk", "eu"] as const)("provides 4 valid regional kits for %s market", (market) => {
    const kits = getStarterAssemblies(market);
    expect(kits).toHaveLength(4);
    for (const kit of kits) {
      expect(kit.id).toBeTruthy();
      expect(kit.name).toBeTruthy();
      expect(kit.items.length).toBeGreaterThanOrEqual(4);
      for (const item of kit.items) {
        expect(item.quantity).toBeGreaterThan(0);
        expect(item.unitLabel.trim().length).toBeGreaterThan(0);
        expect(item.name.trim().length).toBeGreaterThan(0);
      }
    }
  });
});
