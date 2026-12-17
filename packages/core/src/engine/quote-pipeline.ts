export interface QuoteChangeOrderInput {
  id: string;
  title: string;
  amount: number;
  status: "pending" | "approved";
}

export interface QuoteDepositBreakdown {
  baseGrandTotal: number;
  approvedChangeOrdersTotal: number;
  pendingChangeOrdersTotal: number;
  adjustedGrandTotal: number;
  depositPercent: number;
  depositDue: number;
  balanceDue: number;
}

function roundMoney(v: number): number {
  return Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;
}

export function computeDepositBreakdown(
  baseGrandTotal: number,
  changeOrders: QuoteChangeOrderInput[] = [],
  depositPercent = 0,
): QuoteDepositBreakdown {
  const safeBase = Math.max(0, roundMoney(baseGrandTotal));
  const safePct = Math.max(0, Math.min(100, Number(depositPercent) || 0));

  let approvedChangeOrdersTotal = 0;
  let pendingChangeOrdersTotal = 0;
  for (const co of changeOrders) {
    const amt = roundMoney(co.amount);
    if (co.status === "approved") approvedChangeOrdersTotal += amt;
    else pendingChangeOrdersTotal += amt;
  }
  approvedChangeOrdersTotal = roundMoney(approvedChangeOrdersTotal);
  pendingChangeOrdersTotal = roundMoney(pendingChangeOrdersTotal);

  const adjustedGrandTotal = Math.max(0, roundMoney(safeBase + approvedChangeOrdersTotal));
  const depositDue = safePct > 0 ? roundMoney((adjustedGrandTotal * safePct) / 100) : 0;
  const balanceDue = Math.max(0, roundMoney(adjustedGrandTotal - depositDue));

  return {
    baseGrandTotal: safeBase,
    approvedChangeOrdersTotal,
    pendingChangeOrdersTotal,
    adjustedGrandTotal,
    depositPercent: safePct,
    depositDue,
    balanceDue,
  };
}

export function isSafePaymentUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function isSafeHttpsWebhookUrl(raw: string | undefined | null): string | null {
  const safe = isSafePaymentUrl(raw);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return safe;
  } catch {
    return null;
  }
}
