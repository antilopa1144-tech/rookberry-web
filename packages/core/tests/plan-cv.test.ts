import { describe, expect, it } from "vitest";
import { detectRoomsFromOccupancyMask } from "../src/calculators/plan-cv";

describe("Blueprint CV room detector (plan-cv)", () => {
  it("detects enclosed interior rooms while ignoring exterior background margins", () => {
    const w = 100;
    const h = 60;
    const mask = new Uint8Array(w * h);
    mask.fill(1); // open white sheet everywhere

    // Draw outer perimeter walls of two adjacent rooms: x=10..90, y=10..50, divider at x=55
    for (let x = 10; x <= 90; x += 1) {
      mask[10 * w + x] = 0;
      mask[50 * w + x] = 0;
    }
    for (let y = 10; y <= 50; y += 1) {
      mask[y * w + 10] = 0;
      mask[y * w + 55] = 0;
      mask[y * w + 90] = 0;
    }

    const rooms = detectRoomsFromOccupancyMask(mask, w, h);
    expect(rooms).toHaveLength(2);
    // Largest room is left (x=11..54)
    expect(rooms[0]!.normalizedBounds.minX).toBeGreaterThanOrEqual(100);
    expect(rooms[0]!.normalizedBounds.maxX).toBeLessThanOrEqual(560);
    expect(rooms[1]!.normalizedBounds.minX).toBeGreaterThanOrEqual(550);
  });
});
