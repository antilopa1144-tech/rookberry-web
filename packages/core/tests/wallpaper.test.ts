import { describe, expect, it } from "vitest";
import {
  computeWallpaper,
  createDefaultWallpaperInput,
} from "../src/calculators/wallpaper";

describe("computeWallpaper", () => {
  it("calculates drop-by-drop rolls and increases roll count for straight and half-drop repeats", () => {
    const base = createDefaultWallpaperInput("eu", "metric");
    const freeRes = computeWallpaper({
      ...base,
      matchType: "free",
      patternRepeatMm: 0,
      wasteMode: "tight",
    });
    const straightRes = computeWallpaper({
      ...base,
      matchType: "straight",
      patternRepeatMm: 640,
      wasteMode: "tight",
    });
    const halfDropRes = computeWallpaper({
      ...base,
      matchType: "half_drop",
      patternRepeatMm: 640,
      wasteMode: "tight",
    });

    expect(freeRes.dropsPerRoll).toBeGreaterThanOrEqual(3);
    expect(straightRes.dropCutLengthMm).toBeGreaterThan(freeRes.dropCutLengthMm);
    expect(halfDropRes.dropCutLengthMm).toBeGreaterThan(straightRes.dropCutLengthMm);
    expect(halfDropRes.rollsToOrder).toBeGreaterThanOrEqual(freeRes.rollsToOrder);
  });

  it("handles accent wall mode and US double rolls with paste & primer", () => {
    const base = createDefaultWallpaperInput("us", "imperial_frac");
    const roomRes = computeWallpaper({ ...base, mode: "room" });
    const accentRes = computeWallpaper({
      ...base,
      mode: "accent_wall",
      doorCount: 0,
      windowCount: 0,
    });

    expect(accentRes.totalWallWidthMm).toBe(base.roomLengthMm);
    expect(accentRes.rollsToOrder).toBeLessThan(roomRes.rollsToOrder);
    expect(accentRes.pasteTubs).toBeGreaterThanOrEqual(1);
    expect(accentRes.primerCans).toBeGreaterThanOrEqual(1);
    expect(roomRes.usableRollPercent).toBeGreaterThan(40);
  });

  it("calculates wall lining paper and tool kit when enabled", () => {
    const res = computeWallpaper({
      ...createDefaultWallpaperInput("uk", "metric"),
      includeLiningPaper: true,
      includeHangKit: true,
    });
    expect(res.liningRolls).toBeGreaterThanOrEqual(6);
    expect(res.materials.some((m) => m.id === "wallpaper-lining")).toBe(true);
    expect(res.materials.some((m) => m.id === "wallpaper-kit")).toBe(true);
  });
});
