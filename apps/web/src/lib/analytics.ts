export type FunnelEventName =
  | "tool_open"
  | "sample_loaded"
  | "quote_valid"
  | "quote_exported"
  | "bom_added"
  | "revision_saved"
  | "second_quote"
  | "quote_published"
  | "quote_approved"
  | "pdf_exported"
  | "sync_saved"
  | "widget_copied"
  | "room_takeoff";

export interface FunnelEventPayload {
  tool: string;
  market?: string;
  format?: string;
}

const STORAGE_KEY = "rookberry_funnel_counts_v1";

const SERVER_TELEMETRY_MAP: Partial<Record<FunnelEventName, string>> = {
  quote_published: "quote_published",
  quote_approved: "quote_approved",
  pdf_exported: "pdf_exported",
  quote_exported: "pdf_exported",
  sync_saved: "sync_saved",
  widget_copied: "widget_copied",
  bom_added: "bom_added",
  room_takeoff: "room_takeoff",
};

function sendServerTelemetryBeacon(serverEvent: string): void {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({ event: serverEvent });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/telemetry", new Blob([body], { type: "application/json" }));
    } else if (typeof fetch === "function") {
      void fetch("/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Never block user flow on telemetry
  }
}

/**
 * Privacy-safe, zero-PII local funnel counter (ROADMAP W0.3) + non-blocking KV telemetry.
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
    const serverEvent = SERVER_TELEMETRY_MAP[event];
    if (serverEvent) {
      sendServerTelemetryBeacon(serverEvent);
    }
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
