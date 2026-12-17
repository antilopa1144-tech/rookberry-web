/**
 * Minimal, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level L, Versions 1–8).
 * Generates a square boolean matrix (`true` = dark module) suitable for crisp PDF vector squares
 * or inline SVG QR codes.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(ecCount: number): number[] {
  let g = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array<number>(g.length + 1).fill(0);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < g.length; j++) {
      next[j] = next[j]! ^ g[j]!;
      next[j + 1] = next[j + 1]! ^ gfMul(g[j]!, factor);
    }
    g = next;
  }
  return g;
}

function rsComputeEcc(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array<number>(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i]!;
  for (let i = 0; i < data.length; i++) {
    const coef = res[i]!;
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] = res[i + j]! ^ gfMul(gen[j]!, coef);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  size: number;
  // [blockCountGroup1, dataCwGroup1, blockCountGroup2, dataCwGroup2, ecPerBlock]
  blocks: [number, number, number, number, number];
  alignCenters: number[];
  remBits: number;
}

// Level L specs for Versions 1–8 (supports Byte mode URLs up to 192 UTF-8 bytes)
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, blocks: [1, 19, 0, 0, 7], alignCenters: [], remBits: 0 },
  { version: 2, size: 25, blocks: [1, 34, 0, 0, 10], alignCenters: [6, 18], remBits: 7 },
  { version: 3, size: 29, blocks: [1, 55, 0, 0, 15], alignCenters: [6, 22], remBits: 7 },
  { version: 4, size: 33, blocks: [1, 80, 0, 0, 20], alignCenters: [6, 26], remBits: 7 },
  { version: 5, size: 37, blocks: [1, 108, 0, 0, 26], alignCenters: [6, 30], remBits: 7 },
  { version: 6, size: 41, blocks: [2, 68, 0, 0, 18], alignCenters: [6, 34], remBits: 7 },
  { version: 7, size: 45, blocks: [2, 78, 0, 0, 20], alignCenters: [6, 22, 38], remBits: 0 },
  { version: 8, size: 49, blocks: [2, 97, 0, 0, 24], alignCenters: [6, 24, 42], remBits: 0 },
];

const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
};

function encodeBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function chooseVersion(byteLen: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    const [b1, d1, b2, d2] = spec.blocks;
    const totalDataBytes = b1 * d1 + b2 * d2;
    // 4-bit mode + 8-bit length + bytes <= totalDataBytes (in bits: 12 + byteLen * 8 <= totalDataBytes * 8)
    if (12 + byteLen * 8 <= totalDataBytes * 8) {
      return spec;
    }
  }
  throw new Error("Input exceeds QR Version 8 Byte-mode Level-L capacity.");
}

function buildCodewords(bytes: Uint8Array, spec: VersionSpec): number[] {
  const [b1, d1, b2, d2, ecPerBlock] = spec.blocks;
  const totalDataCw = b1 * d1 + b2 * d2;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const capBits = totalDataCw * 8;
  const terminator = Math.min(4, capBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCws: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | (bits[i + j] ?? 0);
    dataCws.push(v);
  }
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (dataCws.length < totalDataCw) {
    dataCws.push(padBytes[pi % 2]!);
    pi += 1;
  }

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (let i = 0; i < b1; i++) {
    const blk = dataCws.slice(offset, offset + d1);
    offset += d1;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, ecPerBlock));
  }
  for (let i = 0; i < b2; i++) {
    const blk = dataCws.slice(offset, offset + d2);
    offset += d2;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, ecPerBlock));
  }

  const out: number[] = [];
  const maxDataLen = Math.max(d1, d2);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]!);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      if (i < blk.length) out.push(blk[i]!);
    }
  }
  return out;
}

function makeMatrix(size: number): { grid: boolean[][]; fn: boolean[][] } {
  return {
    grid: Array.from({ length: size }, () => new Array<boolean>(size).fill(false)),
    fn: Array.from({ length: size }, () => new Array<boolean>(size).fill(false)),
  };
}

function placeFinder(grid: boolean[][], fn: boolean[][], row: number, col: number) {
  const size = grid.length;
  for (let dy = -1; dy <= 7; dy++) {
    for (let dx = -1; dx <= 7; dx++) {
      const r = row + dy;
      const c = col + dx;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      fn[r]![c] = true;
      const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
      const inInner = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
      const onBorder = dy === 0 || dy === 6 || dx === 0 || dx === 6;
      grid[r]![c] = inOuter && (inInner || onBorder);
    }
  }
}

function placeAlignment(grid: boolean[][], fn: boolean[][], cy: number, cx: number) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const r = cy + dy;
      const c = cx + dx;
      if (fn[r]?.[c]) continue;
      fn[r]![c] = true;
      const d = Math.max(Math.abs(dy), Math.abs(dx));
      grid[r]![c] = d === 2 || d === 0;
    }
  }
}

function formatBitsForMask(mask: number): number {
  // ECC Level L = 01
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if ((rem >>> (i + 10)) & 1) {
      rem ^= 0b10100110111 << i;
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function writeFormatInfo(grid: boolean[][], fn: boolean[][], mask: number) {
  const size = grid.length;
  const bits = formatBitsForMask(mask);
  for (let i = 0; i < 15; i++) {
    const bit = ((bits >>> i) & 1) === 1;
    // Horizontal
    const c = i < 8 ? size - 1 - i : i === 8 ? 7 : 14 - i;
    grid[8]![c] = bit;
    fn[8]![c] = true;
    // Vertical
    const r = i < 6 ? i : i < 8 ? i + 1 : size - 15 + i;
    grid[r]![8] = bit;
    fn[r]![8] = true;
  }
  grid[size - 8]![8] = true;
  fn[size - 8]![8] = true;
}

function writeVersionInfo(grid: boolean[][], fn: boolean[][], version: number) {
  const bits = VERSION_INFO_BITS[version];
  if (!bits) return;
  const size = grid.length;
  for (let i = 0; i < 18; i++) {
    const bit = ((bits >>> i) & 1) === 1;
    const r = Math.floor(i / 3);
    const c = size - 11 + (i % 3);
    grid[r]![c] = bit;
    fn[r]![c] = true;
    grid[c]![r] = bit;
    fn[c]![r] = true;
  }
}

function reserveFormatAndVersion(fn: boolean[][], version: number) {
  const size = fn.length;
  for (let i = 0; i < 9; i++) {
    fn[8]![i] = true;
    fn[i]![8] = true;
  }
  for (let i = 0; i < 8; i++) {
    fn[8]![size - 1 - i] = true;
    fn[size - 1 - i]![8] = true;
  }
  if (version >= 7) {
    for (let r = 0; r < 6; r++) {
      for (let c = size - 11; c < size - 8; c++) {
        fn[r]![c] = true;
        fn[c]![r] = true;
      }
    }
  }
}

function maskCond(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid: boolean[][]): number {
  const n = grid.length;
  let score = 0;
  for (let r = 0; r < n; r++) {
    let runColor = grid[r]![0]!;
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r]![c] === runColor) {
        runLen += 1;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = grid[r]![c]!;
        runLen = 1;
      }
    }
  }
  for (let c = 0; c < n; c++) {
    let runColor = grid[0]![c]!;
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r]![c] === runColor) {
        runLen += 1;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = grid[r]![c]!;
        runLen = 1;
      }
    }
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r]![c]!;
      if (grid[r]![c + 1] === v && grid[r + 1]![c] === v && grid[r + 1]![c + 1] === v) {
        score += 3;
      }
    }
  }
  return score;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = encodeBytes(text);
  const spec = chooseVersion(bytes.length);
  const codewords = buildCodewords(bytes, spec);
  const totalBits = codewords.length * 8 + spec.remBits;

  const { grid: baseGrid, fn } = makeMatrix(spec.size);
  placeFinder(baseGrid, fn, 0, 0);
  placeFinder(baseGrid, fn, 0, spec.size - 7);
  placeFinder(baseGrid, fn, spec.size - 7, 0);

  // Timing patterns
  for (let i = 8; i < spec.size - 8; i++) {
    fn[6]![i] = true;
    baseGrid[6]![i] = i % 2 === 0;
    fn[i]![6] = true;
    baseGrid[i]![6] = i % 2 === 0;
  }

  // Alignment patterns
  const centers = spec.alignCenters;
  for (const cy of centers) {
    for (const cx of centers) {
      if ((cy <= 8 && cx <= 8) || (cy <= 8 && cx >= spec.size - 9) || (cy >= spec.size - 9 && cx <= 8)) {
        continue;
      }
      placeAlignment(baseGrid, fn, cy, cx);
    }
  }

  reserveFormatAndVersion(fn, spec.version);
  if (spec.version >= 7) writeVersionInfo(baseGrid, fn, spec.version);

  // Place data bits in zig-zag order
  let bitIdx = 0;
  let upward = true;
  for (let col = spec.size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < spec.size; i++) {
      const r = upward ? spec.size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!fn[r]![c]) {
          let bit = false;
          if (bitIdx < codewords.length * 8) {
            const cw = codewords[Math.floor(bitIdx / 8)]!;
            bit = ((cw >>> (7 - (bitIdx % 8))) & 1) === 1;
          }
          baseGrid[r]![c] = bit;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }
  if (bitIdx > totalBits) {
    throw new Error("QR placement bit overflow");
  }

  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestGrid = baseGrid;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseGrid.map((row, r) =>
      row.map((val, c) => (fn[r]![c] ? val : maskCond(mask, r, c) ? !val : val)),
    );
    writeFormatInfo(candidate, fn, mask);
    const sc = penaltyScore(candidate);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      bestGrid = candidate;
    }
  }
  void bestMask;
  return bestGrid;
}
