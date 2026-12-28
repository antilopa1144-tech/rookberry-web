/** Test a board rotated ±45° against a room rectangle on both sets of axes. */
export function angledFit(
  cx: number, cy: number, length: number, width: number,
  roomLength: number, roomWidth: number, gap = 0, notchLength = 0, notchWidth = 0,
): "whole" | "cut" | "outside" {
  const radius = (length + width) * Math.SQRT1_2 / 2;
  const eps = 1e-7;
  function intersects(left: number, top: number, right: number, bottom: number) {
    const dx = cx - (left + right) / 2;
    const dy = cy - (top + bottom) / 2;
    const a = (right - left) / 2;
    const b = (bottom - top) / 2;
    return Math.abs(dx) < a + radius - eps && Math.abs(dy) < b + radius - eps &&
      Math.abs(dx + dy) < a + b + length * Math.SQRT1_2 - eps &&
      Math.abs(dx - dy) < a + b + width * Math.SQRT1_2 - eps;
  }
  const right = roomLength - gap;
  const bottom = roomWidth - gap;
  const notchX = right - notchLength;
  const notchY = bottom - notchWidth;
  if (!intersects(gap, gap, right, notchY) &&
      !(notchWidth && intersects(gap, notchY, notchX, bottom))) return "outside";
  if (cx - radius < gap - eps || cy - radius < gap - eps ||
      cx + radius > right + eps || cy + radius > bottom + eps ||
      (notchWidth && intersects(notchX, notchY, right, bottom))) return "cut";
  return "whole";
}
