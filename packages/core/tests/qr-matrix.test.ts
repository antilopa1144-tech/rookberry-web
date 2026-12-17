import { describe, expect, it } from "vitest";
import { generateQrMatrix } from "../src";

describe("generateQrMatrix (Zero-DOM Vector QR Encoder)", () => {
  it("generates valid square QR matrices with standard finder patterns for quote URLs", () => {
    const shortUrl = "https://rookberry.com/q/ab12cd34";
    const mat = generateQrMatrix(shortUrl);
    const n = mat.length;
    expect(n).toBeGreaterThanOrEqual(25);
    expect(mat.every((row) => row.length === n)).toBe(true);

    // Top-left 7x7 finder corners & center must be dark
    expect(mat[0]![0]).toBe(true);
    expect(mat[0]![6]).toBe(true);
    expect(mat[6]![0]).toBe(true);
    expect(mat[3]![3]).toBe(true);
    // Separator around top-left finder must be light
    expect(mat[7]![0]).toBe(false);
    expect(mat[0]![7]).toBe(false);

    // Top-right & bottom-left centers
    expect(mat[3]![n - 4]).toBe(true);
    expect(mat[n - 4]![3]).toBe(true);
  });

  it("handles longer URLs smoothly up to Version 8", () => {
    const url = "https://rookberry.com/projects?ref=quote-verification-long-url-sample-2026";
    const mat = generateQrMatrix(url);
    expect(mat.length).toBeGreaterThanOrEqual(33);
  });
});
