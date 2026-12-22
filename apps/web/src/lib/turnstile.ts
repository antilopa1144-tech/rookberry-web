export type TurnstileAction =
  | "ai_room_parse"
  | "ai_transcribe"
  | "ai_cut_list"
  | "ai_quote_scope"
  | "ai_sanity_check"
  | "ai_price_scan"
  | "ai_takeoff"
  | "ai_plan_detect"
  | "ai_agent_estimate"
  | "waitlist"
  | "webhook_test";

// Public Turnstile sitekey (safe to expose client-side; override via PUBLIC_TURNSTILE_SITEKEY).
export const TURNSTILE_SITE_KEY =
  import.meta.env.PUBLIC_TURNSTILE_SITEKEY?.trim() || "0x4AAAAAAGoxO1yXqWyRASMc";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme?: "light" | "dark" | "auto";
      appearance?: "always" | "execute" | "interaction-only";
      callback: (token: string) => void;
      "error-callback"?: () => void;
      "expired-callback"?: () => void;
      "timeout-callback"?: () => void;
      "before-interactive-callback"?: () => void;
      "after-interactive-callback"?: () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
}

type TurnstileWindow = Window & { turnstile?: TurnstileApi };

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Security verification requires a browser."));
  }
  const win = window as TurnstileWindow;
  if (win.turnstile) return Promise.resolve(win.turnstile);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src^="${SCRIPT_SRC}"]`,
    );
    const script = existing ?? document.createElement("script");

    const cleanup = () => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };
    const onLoad = () => {
      cleanup();
      if (win.turnstile) {
        resolve(win.turnstile);
      } else {
        scriptPromise = null;
        reject(new Error("Security verification failed to initialize."));
      }
    };
    const onError = () => {
      cleanup();
      scriptPromise = null;
      reject(new Error("Security verification could not load. Check blockers or retry."));
    };

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });

    if (!existing) {
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });

  return scriptPromise;
}

/**
 * Obtains a fresh single-use Cloudflare Turnstile token for the given action.
 * Uses `interaction-only` appearance in managed mode so legitimate visitors
 * rarely see a prompt, and removes the widget immediately after redemption.
 */
export async function getTurnstileToken(
  action: TurnstileAction,
  timeoutMs = 25_000,
): Promise<string> {
  const api = await loadTurnstileScript();

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let widgetId: string | null = null;

    const overlay = document.createElement("div");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "Security verification");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;pointer-events:none;background:transparent;";

    const card = document.createElement("div");
    card.style.cssText =
      "display:flex;flex-direction:column;align-items:center;gap:10px;border-radius:14px;padding:0;max-width:calc(100vw - 20px);box-sizing:border-box;overflow-x:auto;background:transparent;box-shadow:none;pointer-events:auto;";

    const title = document.createElement("div");
    title.textContent = "Quick security check";
    title.style.cssText =
      "display:none;font-family:system-ui,-apple-system,sans-serif;font-size:13px;font-weight:600;color:var(--text-primary,#111);";

    const widgetHost = document.createElement("div");

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.cssText =
      "display:none;align-items:center;justify-content:center;min-height:40px;font-family:system-ui,-apple-system,sans-serif;font-size:13px;padding:6px 16px;border-radius:10px;border:1px solid rgba(128,128,128,.35);background:transparent;color:var(--text-secondary,#555);cursor:pointer;";

    card.appendChild(title);
    card.appendChild(widgetHost);
    card.appendChild(cancelBtn);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const showInteractive = () => {
      const compact = window.innerWidth < 400;
      overlay.style.pointerEvents = "auto";
      overlay.style.background = "rgba(0,0,0,0.35)";
      overlay.style.padding = compact ? "10px" : "16px";
      card.style.padding = compact ? "14px 10px" : "18px 20px";
      card.style.background = "var(--bg-surface,#fff)";
      card.style.border = "1px solid var(--border-structural,#d6d3cb)";
      card.style.boxShadow = "0 18px 40px rgba(0,0,0,0.22)";
      title.style.display = "block";
      cancelBtn.style.display = "inline-flex";
    };

    const timer = window.setTimeout(() => {
      finish(new Error("Security verification timed out. Please try again."));
    }, timeoutMs);

    const finish = (result: string | Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (widgetId !== null) {
        try {
          api.remove(widgetId);
        } catch {
          // Non-fatal widget cleanup error
        }
      }
      overlay.remove();
      if (result instanceof Error) {
        reject(result);
      } else {
        resolve(result);
      }
    };

    cancelBtn.addEventListener("click", () => {
      finish(new Error("Security verification cancelled."));
    });

    try {
      const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
      widgetId = api.render(widgetHost, {
        sitekey: TURNSTILE_SITE_KEY,
        action,
        theme,
        appearance: "interaction-only",
        callback: (token: string) => finish(token),
        "before-interactive-callback": showInteractive,
        "error-callback": () =>
          finish(new Error("Security verification failed. Please retry.")),
        "expired-callback": () =>
          finish(new Error("Security verification expired. Please retry.")),
        "timeout-callback": () =>
          finish(new Error("Security verification timed out. Please retry.")),
      });
    } catch {
      finish(new Error("Could not start security verification."));
    }
  });
}
