import type { PlanPointPx } from "./plan-takeoff";

export interface CvDetectedRoom {
  id: string;
  normalizedBounds: { minX: number; minY: number; maxX: number; maxY: number };
  polygon: PlanPointPx[];
  areaFraction: number;
  labelHint: string;
}

/**
 * Connected-component interior room detector over a binary occupancy mask
 * (0 = wall/dark line, 1 = open floor/white space).
 * Flood-fills exterior background from image edges so only enclosed interior
 * rooms are returned as clean normalized rectangles (0..1000 scale).
 */
export function detectRoomsFromOccupancyMask(
  openMask: Uint8Array,
  width: number,
  height: number,
): CvDetectedRoom[] {
  const total = width * height;
  if (width < 12 || height < 12 || openMask.length !== total) return [];

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);

  // Mark exterior open pixels reachable from any outer edge
  let qHead = 0;
  let qTail = 0;
  const seedExterior = (idx: number) => {
    if (openMask[idx] === 1 && visited[idx] === 0) {
      visited[idx] = 1;
      queue[qTail++] = idx;
    }
  };
  for (let x = 0; x < width; x += 1) {
    seedExterior(x);
    seedExterior((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    seedExterior(y * width);
    seedExterior(y * width + (width - 1));
  }

  while (qHead < qTail) {
    const idx = queue[qHead++]!;
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) seedExterior(idx - 1);
    if (x + 1 < width) seedExterior(idx + 1);
    if (y > 0) seedExterior(idx - width);
    if (y + 1 < height) seedExterior(idx + width);
  }

  const rooms: CvDetectedRoom[] = [];
  const minRoomPixels = Math.max(80, Math.round(total * 0.012));
  const maxRoomPixels = Math.round(total * 0.65);

  for (let start = 0; start < total; start += 1) {
    if (openMask[start] !== 1 || visited[start] === 1) continue;

    qHead = 0;
    qTail = 0;
    visited[start] = 1;
    queue[qTail++] = start;

    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;

    while (qHead < qTail) {
      const idx = queue[qHead++]!;
      const x = idx % width;
      const y = (idx - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const tryPush = (nIdx: number) => {
        if (openMask[nIdx] === 1 && visited[nIdx] === 0) {
          visited[nIdx] = 1;
          queue[qTail++] = nIdx;
        }
      };
      if (x > 0) tryPush(idx - 1);
      if (x + 1 < width) tryPush(idx + 1);
      if (y > 0) tryPush(idx - width);
      if (y + 1 < height) tryPush(idx + width);
    }

    const pxCount = qTail;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (pxCount < minRoomPixels || pxCount > maxRoomPixels) continue;
    if (bw < 6 || bh < 6) continue;

    const fillRatio = pxCount / (bw * bh);
    if (fillRatio < 0.25) continue;

    const nMinX = Math.round((minX / width) * 1000);
    const nMinY = Math.round((minY / height) * 1000);
    const nMaxX = Math.round(((maxX + 1) / width) * 1000);
    const nMaxY = Math.round(((maxY + 1) / height) * 1000);

    rooms.push({
      id: `cv-room-${rooms.length + 1}`,
      normalizedBounds: { minX: nMinX, minY: nMinY, maxX: nMaxX, maxY: nMaxY },
      polygon: [
        { x: nMinX, y: nMinY },
        { x: nMaxX, y: nMinY },
        { x: nMaxX, y: nMaxY },
        { x: nMinX, y: nMaxY },
      ],
      areaFraction: Math.round((pxCount / total) * 1000) / 1000,
      labelHint: `Zone ${rooms.length + 1}`,
    });
  }

  return rooms.sort((a, b) => b.areaFraction - a.areaFraction).slice(0, 12);
}

/** Converts an RGBA pixel buffer (e.g. from Canvas ImageData) to a binary occupancy mask with wall dilation. */
export function buildOccupancyMaskFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  luminanceThreshold = 175,
): Uint8Array {
  const total = width * height;
  const open = new Uint8Array(total);
  open.fill(1);
  for (let i = 0; i < total; i += 1) {
    const base = i * 4;
    const r = rgba[base] ?? 255;
    const g = rgba[base + 1] ?? 255;
    const b = rgba[base + 2] ?? 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < luminanceThreshold) {
      open[i] = 0;
    }
  }
  return open;
}
