export type FunnelEventName =
  | "tool_open"
  | "sample_loaded"
  | "quote_valid"
  | "quote_exported"
  | "bom_added"
  | "revision_saved"
  | "second_quote";

export interface FunnelEventPayload {
  tool: string;
  market?: string;
  format?: string;
}

const STORAGE_KEY = "rookberry_funnel_counts_v1";

/**
 * Privacy-safe, zero-PII local funnel counter (ROADMAP W0.3).
 * Never transmits dimensions, prices, client names, or file contents.
 * Respects browser Do-Not-Track settings.
 */
export function trackFunnelEvent(
  event: FunnelEventName,
  payload: FunnelEventPayload,
): void {
  if (typeof window === "undefined") return;
  try {
    if (navigator.doNotTrack === "1") return;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const counts: Record<string, number> = raw ? JSON.parse(raw) : {};
    const key = `${event}:${payload.tool}`;
    counts[key] = (counts[key] ?? 0) + 1;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(counts));
    window.dispatchEvent(
      new CustomEvent("rookberry:funnel", {
        detail: { event, tool: payload.tool, market: payload.market, format: payload.format },
      }),
    );
  } catch {
    // Ignore storage/privacy mode restrictions
  }
}

export function getLocalFunnelSummary(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}
