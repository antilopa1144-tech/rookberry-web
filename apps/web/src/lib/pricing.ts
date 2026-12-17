// A missing key means no price. Zero is a valid price only after explicit entry.
export type PriceMap = Record<string, number>;

export function readPrice(field: HTMLInputElement) {
  const n = field.valueAsNumber;
  if (!field.value || !Number.isFinite(n) || n < 0 || n > 1_000_000) return undefined;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function editPrice(old: PriceMap, id: string, field: HTMLInputElement): PriceMap {
  const next = { ...old };
  const value = readPrice(field);
  if (value === undefined) delete next[id];
  else next[id] = value;
  return next;
}

export function validPrices(input: PriceMap): PriceMap {
  return Object.fromEntries(Object.entries(input).filter(([, value]) =>
    Number.isFinite(value) && value >= 0 && value <= 1_000_000));
}

export function unitKey(label: string) {
  const unit = label.trim().toLowerCase();
  if (unit === "boxes") return "box";
  return unit.replace(/^(bag|board|sheet|roll|pack|tube|bucket|can|panel|post)s$/, "$1");
}

export function lineAmount(symbol: string, count: number, price?: number) {
  if (price == null || !Number.isFinite(price)) return "—";
  return symbol + (Math.round((count * price + Number.EPSILON) * 100) / 100).toFixed(2);
}

export function priceSummary(
  materials: readonly { id: string; purchaseCount: number }[],
  prices: PriceMap, symbol: string, multiplier = 1,
) {
  let cents = 0, priced = 0, missing = 0;
  for (const { id, purchaseCount } of materials) {
    if (purchaseCount <= 0) continue;
    const price = prices[id];
    if (price == null || !Number.isFinite(price) || price < 0) {
      missing++;
      continue;
    }
    priced++;
    cents += Math.round((purchaseCount * price * multiplier + Number.EPSILON) * 100);
  }
  const amount = symbol + (cents / 100).toFixed(2);
  return {
    amount: priced ? amount : "—",
    label: !priced ? "Add prices" : missing ? `${amount} · ${missing} unpriced` : amount,
    missing,
    priced,
  };
}
