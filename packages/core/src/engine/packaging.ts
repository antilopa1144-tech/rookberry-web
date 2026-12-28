/** Discard only floating-point noise at a whole purchase boundary. */
export function purchaseCeil(ratio: number) {
  return Math.ceil(ratio - 8 * Number.EPSILON * Math.abs(ratio));
}

export interface ContainerOption {
  size: number;
  label: string;
}

export interface ContainerBreakdownItem {
  size: number;
  label: string;
  count: number;
}

export interface ContainerPackagingResult {
  totalContainers: number;
  breakdown: ContainerBreakdownItem[];
  totalVolume: number;
  leftover: number;
  displayName: string;
}

/**
 * Pick the simplest real-world container combination (max 2 sizes).
 * Mirrors how pros and homeowners buy paint/primer at a store:
 * 1. Smallest single container >= needed volume if one fits.
 * 2. Otherwise N of the largest container, or (N-1) largest + 1 smaller if less waste.
 */
export function pickOptimalContainers(
  neededVolume: number,
  containers: ContainerOption[],
  policy: "fewest" | "nested-sizes" = "fewest",
): ContainerPackagingResult {
  if (!Number.isFinite(neededVolume) || neededVolume <= 0 || containers.length === 0) {
    return {
      totalContainers: 0,
      breakdown: [],
      totalVolume: 0,
      leftover: 0,
      displayName: "",
    };
  }

  const sorted = [...containers]
    .filter((c) => c.size > 0)
    .sort((a, b) => a.size - b.size);

  if (sorted.length === 0) {
    return { totalContainers: 0, breakdown: [], totalVolume: 0, leftover: 0, displayName: "" };
  }

  // Paint cans sold in exact multiples of the next smaller size (20, 4 and 1 quarts).
  // Round once at the smallest sale unit, then consolidate without adding volume.
  if (policy === "nested-sizes") {
    const unit = sorted[0]!.size;
    const multiples = sorted.map(c => Math.round(c.size / unit));
    if (multiples.every((m, i) => m > 0 && Math.abs(sorted[i]!.size / unit - m) < 1e-10 &&
        (i === 0 || m % multiples[i - 1]! === 0))) {
      let remaining = purchaseCeil(neededVolume / unit);
      const breakdown: ContainerBreakdownItem[] = [];
      for (let i = sorted.length - 1; i >= 0; i--) {
        const count = Math.floor(remaining / multiples[i]!);
        breakdown.push({ ...sorted[i]!, count });
        remaining -= count * multiples[i]!;
      }
      return buildContainerResult(breakdown, neededVolume);
    }
  }

  const singleFit = sorted.find((c) => purchaseCeil(neededVolume / c.size) <= 1);
  if (singleFit) {
    return buildContainerResult([{ ...singleFit, count: 1 }], neededVolume);
  }

  const largest = sorted[sorted.length - 1]!;
  const nLargest = purchaseCeil(neededVolume / largest.size);
  let best = buildContainerResult([{ ...largest, count: nLargest }], neededVolume);

  if (nLargest >= 2) {
    const remaining = neededVolume - (nLargest - 1) * largest.size;
    if (remaining > 0) {
      const filler = sorted.find((c) => purchaseCeil(remaining / c.size) <= 1 && c.size < largest.size);
      if (filler) {
        const combo = buildContainerResult(
          [{ ...largest, count: nLargest - 1 }, { ...filler, count: 1 }],
          neededVolume,
        );
        if (combo.totalVolume <= best.totalVolume) {
          best = combo;
        }
      }
    }
  }

  return best;
}

function buildContainerResult(
  breakdown: ContainerBreakdownItem[],
  needed: number,
): ContainerPackagingResult {
  const active = breakdown
    .filter((b) => b.count > 0)
    .sort((a, b) => b.size - a.size);
  const totalVolume = active.reduce((sum, b) => sum + b.size * b.count, 0);
  const leftover = Math.max(0, Math.round((totalVolume - needed) * 1000) / 1000);
  const totalContainers = active.reduce((sum, b) => sum + b.count, 0);
  const displayName = active
    .map((b) => (b.count === 1 ? b.label : `${b.count} × ${b.label}`))
    .join(" + ");

  return {
    totalContainers,
    breakdown: active,
    totalVolume: totalVolume,
    leftover,
    displayName,
  };
}

export interface PackOption {
  size: number;
  label: string;
  unitPrice?: number;
}

export interface SinglePackPlan {
  option: PackOption;
  count: number;
  totalCovered: number;
  leftover: number;
}

export function pickOptimalSinglePack(needed: number, options: PackOption[]): SinglePackPlan {
  const safeNeed = Number.isFinite(needed) ? Math.max(0, needed) : 0;
  const valid = options.filter((o) => o.size > 0);
  if (valid.length === 0) {
    const count = purchaseCeil(safeNeed);
    return {
      option: { size: 1, label: "unit" },
      count,
      totalCovered: count,
      leftover: Math.max(0, count - safeNeed),
    };
  }

  let best: SinglePackPlan | undefined;
  for (const option of valid) {
    const count = safeNeed === 0 ? 0 : purchaseCeil(safeNeed / option.size);
    const totalCovered = count * option.size;
    const leftover = Math.max(0, totalCovered - safeNeed);
    const candidate: SinglePackPlan = { option, count, totalCovered, leftover };
    if (
      !best ||
      candidate.leftover < best.leftover - 1e-6 ||
      (Math.abs(candidate.leftover - best.leftover) <= 1e-6 && candidate.count < best.count)
    ) {
      best = candidate;
    }
  }
  return best!;
}
