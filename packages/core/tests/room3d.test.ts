import { describe, expect, it } from "vitest";
import { computeRoom3d, createDefaultRoom3dInput } from "../src/calculators/room3d";

describe("computeRoom3d", () => {
  it("deducts openings from wall area and door widths from baseboard runs", () => {
    const bath = computeRoom3d(createDefaultRoom3dInput("us"));
    expect(bath.materials.some((m) => m.id === "room-wall-tile")).toBe(true);
    expect(bath.materials.some((m) => m.id === "room-baseboard")).toBe(false);

    const bedroom = computeRoom3d({
      ...createDefaultRoom3dInput("us"),
      floorFinish: "lvp",
      wallFinish: "paint",
    });
    expect(bedroom.baseboardRunM).toBeLessThan(bedroom.perimeterM);
    expect(bedroom.materials.some((m) => m.id === "room-wall-paint")).toBe(true);
    expect(bedroom.materials.some((m) => m.id === "room-baseboard")).toBe(true);
  });

  it("deducts L-shape corner cutout from floor area while preserving rectilinear perimeter", () => {
    const rect = computeRoom3d({
      ...createDefaultRoom3dInput("eu", "metric"),
      roomShape: "rect",
      roomLengthMm: 5000,
      roomWidthMm: 4000,
      floorFinish: "tile",
      wallFinish: "paint",
    });
    const lShape = computeRoom3d({
      ...createDefaultRoom3dInput("eu", "metric"),
      roomShape: "l-shape",
      roomLengthMm: 5000,
      roomWidthMm: 4000,
      cutoutLengthMm: 2000,
      cutoutWidthMm: 1500,
      floorFinish: "tile",
      wallFinish: "paint",
    });

    expect(rect.floorAreaM2).toBe(20);
    expect(lShape.floorAreaM2).toBe(17);
    expect(lShape.perimeterM).toBe(rect.perimeterM);
    expect(lShape.materials[0]!.purchaseCount).toBeLessThanOrEqual(rect.materials[0]!.purchaseCount);
  });

  it("A05: deduplicates overlapping openings via 2D union and emits warnings", () => {
    const singleDoor = computeRoom3d({
      ...createDefaultRoom3dInput("eu", "metric"),
      roomShape: "rect",
      roomLengthMm: 2500,
      roomWidthMm: 2000,
      ceilingHeightMm: 2600,
      wallFinish: "paint",
      openings: [
        {
          id: "door-1",
          kind: "door",
          wall: "north",
          offsetMm: 400,
          widthMm: 830,
          heightMm: 2000,
          sillHeightMm: 0,
        },
      ],
    });

    const duplicateDoor = computeRoom3d({
      ...singleDoor.input,
      openings: [
        singleDoor.input.openings[0]!,
        { ...singleDoor.input.openings[0]!, id: "door-2" },
      ],
    });

    expect(singleDoor.netWallAreaM2).toBe(21.74);
    expect(duplicateDoor.netWallAreaM2).toBe(21.74);
    expect(duplicateDoor.baseboardRunM).toBe(singleDoor.baseboardRunM);
    expect(duplicateDoor.warnings.length).toBeGreaterThan(0);
  });
});
