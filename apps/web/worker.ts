import { executeAgentEstimatePlan, parseAgentPlan } from "../../packages/core/src/calculators/agent-executor";
import {
  dispatchWebhookAlert,
  isSafePublicHttpsUrl,
  randomCode,
  recordKvTelemetry,
  renderHostedQuoteHtml,
  type HostedChangeOrder,
  type HostedQuoteComment,
  type HostedQuoteLine,
  type HostedQuoteRecord,
} from "./src/worker-quotes";
import {
  derivePasscodeHash,
  hashIpShort,
  mapCountryToRegion,
  PBKDF2_ITERATIONS,
  sha256Hex,
  timingSafeStringEqual,
} from "./src/worker-security";

export { mapCountryToRegion };

interface WorkerSecrets {
  AI_API_KEY?: string;
  CF_AIG_TOKEN?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_MODEL?: string;
  TURNSTILE_SECRET_KEY?: string;
}

// Official api.deepseek.com model ID for DeepSeek-V4.1-Flash (text + native vision).
// Override with DEEPSEEK_MODEL env var if routing to a specific checkpoint ID.
const DEEPSEEK_DEFAULT_MODEL = "deepseek-flash";

type AppEnv = Env & WorkerSecrets;

const TEXT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast" as const;
const VISION_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct" as const;
const AUDIO_MODEL = "@cf/openai/whisper-large-v3-turbo" as const;

const MAX_TEXT_BODY_BYTES = 48 * 1024;
const MAX_MEDIA_BODY_BYTES = 4 * 1024 * 1024;

// Lightweight per-isolate sliding-window rate limiter (defense-in-depth alongside AI Gateway)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 24;
const ipHits = new Map<string, number[]>();

function checkRateLimit(request: Request): { allowed: boolean; retryAfterSec: number } {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const now = Date.now();
  const prev = (ipHits.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    const oldest = prev[0] ?? now;
    const retryAfterSec = Math.max(5, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    ipHits.set(ip, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  ipHits.set(ip, prev);
  if (ipHits.size > 500) {
    // Bound map size in long-lived isolates
    const firstKey = ipHits.keys().next().value;
    if (firstKey) ipHits.delete(firstKey);
  }
  return { allowed: true, retryAfterSec: 0 };
}

// Durable KV-backed daily AI budget (prevents unexpected neuron overage across all edge isolates)
const AI_DAILY_GLOBAL_LIMIT = 400;
const AI_DAILY_PER_IP_LIMIT = 30;
const AGENT_FREE_DAILY_LIMIT = 3;

async function checkDurableAiQuota(
  request: Request,
  env: AppEnv,
): Promise<{ allowed: boolean; reason?: string }> {
  if (!env.WAITLIST_KV) return { allowed: true };
  try {
    const day = new Date().toISOString().slice(0, 10);
    const ip = request.headers.get("CF-Connecting-IP") ?? "local";
    const ipHash = await hashIpShort(ip);
    const globalKey = `quota:ai:day:${day}`;
    const ipKey = `quota:ai:ip:${day}:${ipHash}`;

    const [globalRaw, ipRaw] = await Promise.all([
      env.WAITLIST_KV.get(globalKey),
      env.WAITLIST_KV.get(ipKey),
    ]);
    const globalCount = Number(globalRaw ?? "0") || 0;
    const ipCount = Number(ipRaw ?? "0") || 0;

    if (globalCount >= AI_DAILY_GLOBAL_LIMIT) {
      return {
        allowed: false,
        reason: "Daily AI assist capacity reached. Core calculators remain 100% available offline — AI resets at 00:00 UTC.",
      };
    }
    if (ipCount >= AI_DAILY_PER_IP_LIMIT) {
      return {
        allowed: false,
        reason: "Daily AI assist limit reached for this device (30/day). Core calculators remain unlimited.",
      };
    }

    await Promise.all([
      env.WAITLIST_KV.put(globalKey, String(globalCount + 1), { expirationTtl: 90000 }),
      env.WAITLIST_KV.put(ipKey, String(ipCount + 1), { expirationTtl: 90000 }),
    ]);
    return { allowed: true };
  } catch {
    // Fail open to in-isolate limiter if KV has a transient blip
    return { allowed: true };
  }
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      ...extraHeaders,
    },
  });
}

async function readBoundedText(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let result = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
    return result;
  } finally {
    reader.releaseLock();
  }
}

async function verifyTurnstileIfConfigured(
  request: Request,
  env: AppEnv,
  token: unknown,
  expectedAction?: string,
): Promise<Response | null> {
  if (!env.TURNSTILE_SECRET_KEY) return null;
  const cleanToken = typeof token === "string" ? token.trim() : "";
  if (!cleanToken || cleanToken.length > 2048) {
    console.log(JSON.stringify({ event: "ai_missing_turnstile" }));
    return jsonResponse({ ok: false, error: "Missing Turnstile verification token." }, 403);
  }
  const form = new URLSearchParams();
  form.set("secret", env.TURNSTILE_SECRET_KEY);
  form.set("response", cleanToken);
  const remoteIp = request.headers.get("CF-Connecting-IP");
  if (remoteIp) form.set("remoteip", remoteIp);

  let verifyRes: Response;
  let verifyData: { success?: boolean; hostname?: string; action?: string };
  try {
    verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
    if (!verifyRes.ok) {
      throw new Error(`siteverify HTTP ${verifyRes.status}`);
    }
    verifyData = (await verifyRes.json()) as { success?: boolean; hostname?: string; action?: string };
  } catch (err) {
    console.log(
      JSON.stringify({
        event: "ai_turnstile_error",
        reason: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ ok: false, error: "Turnstile verification unavailable." }, 403);
  }
  const reqHost = new URL(request.url).hostname.toLowerCase();
  const isLocal = reqHost === "localhost" || reqHost === "127.0.0.1";
  const hostOk =
    isLocal ||
    (typeof verifyData.hostname === "string" && verifyData.hostname.toLowerCase() === reqHost);
  const actionOk = !expectedAction || verifyData.action === expectedAction;
  if (!verifyData.success || !hostOk || !actionOk) {
    console.log(
      JSON.stringify({ event: "ai_turnstile_failed", status: verifyRes.status, hostOk, actionOk }),
    );
    return jsonResponse({ ok: false, error: "Turnstile verification failed." }, 403);
  }
  return null;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampOptionalNum(val: unknown, min: number, max: number): number | undefined {
  if (val === null || val === undefined || val === "") return undefined;
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(Math.min(max, Math.max(min, n)));
}

function extractResponsePayload(raw: unknown): unknown {
  if (raw && typeof raw === "object" && "response" in raw) {
    return (raw as { response: unknown }).response;
  }
  return raw;
}

function extractJsonObject(raw: unknown): Record<string, unknown> | null {
  const inner = extractResponsePayload(raw);
  if (inner && typeof inner === "object" && !Array.isArray(inner)) {
    return inner as Record<string, unknown>;
  }
  if (typeof inner !== "string") return null;
  const trimmed = inner
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(trimmed.slice(start, end + 1));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function extractTextString(raw: unknown): string {
  const inner = extractResponsePayload(raw);
  if (typeof inner === "string") return inner.trim();
  if (inner && typeof inner === "object" && "text" in inner && typeof (inner as { text?: unknown }).text === "string") {
    return ((inner as { text: string }).text).trim();
  }
  return "";
}

async function callDeepSeekChat(
  env: AppEnv,
  messages: Array<{
    role: "system" | "user" | "assistant";
    content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
  }>,
  options: { jsonObject?: boolean; maxTokens?: number; planOnly?: boolean; disableThinking?: boolean } = {},
): Promise<string | null> {
  if (!env.DEEPSEEK_API_KEY) return null;
  const model = env.DEEPSEEK_MODEL || DEEPSEEK_DEFAULT_MODEL;
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
    },
    signal: AbortSignal.timeout(22_000),
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: options.maxTokens ?? 1200,
      ...(options.planOnly || options.disableThinking ? { thinking: { type: "disabled" } } : {}),
      ...(options.jsonObject ? { response_format: { type: "json_object" } } : {}),
      messages,
    }),
  });
  if (!res.ok) {
    throw new Error(`DeepSeek HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
  };
  if (options.planOnly && data?.choices?.[0]?.finish_reason === "length") return null;
  const content = data?.choices?.[0]?.message?.content;
  return typeof content === "string" && content.trim() ? content : null;
}

const TOOL_STREAM_LABELS: Record<string, string> = {
  room_bundle: "Multi-trade room takeoff",
  concrete: "Concrete slab & foundation",
  drywall: "Drywall & framing panels",
  paint: "Interior paint & primer",
  tile: "Tile, adhesive & grout",
  linear_cut: "Linear cut list & kerf",
  deck: "Decking boards & joists",
  flooring: "Flooring & underlayment",
  framing: "Wall framing studs & plates",
  roofing: "Roofing shingles & area",
  fence: "Privacy fence & posts",
  paver: "Paver patio & sub-base",
  insulation: "Insulation coverage",
};

function scanStreamHighlights(
  buffer: string,
  seen: Set<string>,
  emit: (event: string, data: Record<string, unknown>) => void,
) {
  const projMatch = buffer.match(/"projectName"\s*:\s*"([^"\\]{1,64})"/);
  if (projMatch && !seen.has("projectName")) {
    seen.add("projectName");
    emit("parsed", { key: "project", label: `Project: ${projMatch[1]}` });
  }
  const clientMatch = buffer.match(/"clientName"\s*:\s*"([^"\\]{1,64})"/);
  if (clientMatch && !seen.has("clientName")) {
    seen.add("clientName");
    emit("parsed", { key: "client", label: `Client: ${clientMatch[1]}` });
  }
  if (!seen.has("tasksStart") && /"tasks"\s*:\s*\[/.test(buffer)) {
    seen.add("tasksStart");
    emit("stage", { id: "validate", status: "active", label: "Checking geometry & trade scope" });
  }
  let toolIdx = 0;
  for (const m of buffer.matchAll(/"tool"\s*:\s*"([a-z_]+)"/g)) {
    toolIdx += 1;
    const tool = m[1]!;
    const key = `tool:${toolIdx}:${tool}`;
    if (!seen.has(key)) {
      seen.add(key);
      emit("parsed", {
        key,
        label: `Detected trade: ${TOOL_STREAM_LABELS[tool] ?? "Material takeoff"}`,
        tool,
      });
    }
  }
  const markupMatch = buffer.match(/"markupPercent"\s*:\s*(\d+(?:\.\d+)?)/);
  if (markupMatch && !seen.has("markup")) {
    seen.add("markup");
    emit("parsed", { key: "markup", label: `Markup term: ${markupMatch[1]}%` });
  }
  const taxMatch = buffer.match(/"taxPercent"\s*:\s*(\d+(?:\.\d+)?)/);
  if (taxMatch && !seen.has("tax")) {
    seen.add("tax");
    emit("parsed", { key: "tax", label: `Tax term: ${taxMatch[1]}%` });
  }
  const laborHrsMatch = buffer.match(/"laborHours"\s*:\s*(\d+(?:\.\d+)?)/);
  if (laborHrsMatch && !seen.has("laborHours")) {
    seen.add("laborHours");
    emit("parsed", { key: "laborHours", label: `Labor: ${laborHrsMatch[1]}h` });
  }
}

async function callDeepSeekChatStream(
  env: AppEnv,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  options: { jsonObject?: boolean; maxTokens?: number; planOnly?: boolean },
  onText: (accumulated: string) => void,
): Promise<string | null> {
  if (!env.DEEPSEEK_API_KEY) return null;
  const model = env.DEEPSEEK_MODEL || DEEPSEEK_DEFAULT_MODEL;
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
    },
    signal: AbortSignal.timeout(25_000),
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: options.maxTokens ?? 4096,
      stream: true,
      ...(options.planOnly ? { thinking: { type: "disabled" } } : {}),
      ...(options.jsonObject ? { response_format: { type: "json_object" } } : {}),
      messages,
    }),
  });
  if (!res.ok) {
    throw new Error(`DeepSeek HTTP ${res.status}`);
  }
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("text/event-stream") || !res.body) {
    const data = (await res.json()) as {
      choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
    };
    if (options.planOnly && data?.choices?.[0]?.finish_reason === "length") return null;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) {
      onText(content);
      return content;
    }
    return null;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let lineBuf = "";
  let accumulated = "";
  let finishReason: string | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    lineBuf += decoder.decode(value, { stream: true });
    let nlIdx: number;
    while ((nlIdx = lineBuf.indexOf("\n")) !== -1) {
      const line = lineBuf.slice(0, nlIdx).trim();
      lineBuf = lineBuf.slice(nlIdx + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const chunk = JSON.parse(payload) as {
          choices?: Array<{ finish_reason?: string | null; delta?: { content?: string } }>;
        };
        const choice = chunk.choices?.[0];
        if (choice?.finish_reason) finishReason = choice.finish_reason;
        const piece = choice?.delta?.content;
        if (typeof piece === "string" && piece.length > 0) {
          accumulated += piece;
          onText(accumulated);
        }
      } catch {
        // Ignore partial or malformed keepalive payloads inside stream.
      }
    }
  }
  if (options.planOnly && finishReason === "length") return null;
  return accumulated.trim() ? accumulated : null;
}

async function runTextModel(
  env: AppEnv,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  responseMode?: { type: "json_schema"; json_schema: Record<string, unknown> } | { type: "json_object" },
  maxTokens = 900,
  options?: { onProvider?: (provider: string) => void; planOnly?: boolean; disableThinking?: boolean },
): Promise<unknown> {
  const activeDeepSeek = env.DEEPSEEK_MODEL || DEEPSEEK_DEFAULT_MODEL;
  if (env.DEEPSEEK_API_KEY) {
    try {
      const ds = await callDeepSeekChat(env, messages, {
        jsonObject: Boolean(responseMode),
        maxTokens,
        planOnly: Boolean(options?.planOnly),
        disableThinking: Boolean(options?.disableThinking),
      });
      // Never turn an incomplete plan into a partial bill. Use the configured backup once.
      if (ds && (!options?.planOnly || extractJsonObject(ds))) {
        options?.onProvider?.(activeDeepSeek);
        return { response: ds };
      }
    } catch (err) {
      console.log(
        JSON.stringify({
          event: "deepseek_fallback_workers_ai",
          reason: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  const input = {
    messages,
    temperature: 0.1,
    max_tokens: maxTokens,
    ...(responseMode ? { response_format: responseMode } : {}),
  };

  if (env.AI_GATEWAY_ID) {
    try {
      const res = await env.AI.run(TEXT_MODEL, input, {
        gateway: { id: env.AI_GATEWAY_ID, skipCache: false, cacheTtl: 1800 },
      });
      options?.onProvider?.(TEXT_MODEL);
      return res;
    } catch (err) {
      console.log(
        JSON.stringify({
          event: "ai_gateway_fallback_direct",
          model: TEXT_MODEL,
          reason: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }
  const res = await env.AI.run(TEXT_MODEL, input);
  options?.onProvider?.(TEXT_MODEL);
  return res;
}

async function runVisionModel(
  env: AppEnv,
  systemPrompt: string,
  userPrompt: string,
  imageDataUrl: string,
  onProvider?: (provider: string) => void,
): Promise<unknown> {
  const visionMessages: Array<{
    role: "system" | "user";
    content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
  }> = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: [
        { type: "text", text: userPrompt },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    },
  ];

  const activeDeepSeek = env.DEEPSEEK_MODEL || DEEPSEEK_DEFAULT_MODEL;
  if (env.DEEPSEEK_API_KEY) {
    try {
      const ds = await callDeepSeekChat(env, visionMessages, {
        jsonObject: true,
        maxTokens: 1600,
      });
      if (ds) {
        onProvider?.(activeDeepSeek);
        return { response: ds };
      }
    } catch (err) {
      console.log(
        JSON.stringify({
          event: "deepseek_vision_fallback_workers_ai",
          reason: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  const input = {
    messages: visionMessages,
    temperature: 0.1,
    max_tokens: 1200,
    response_format: { type: "json_object" as const },
  };

  if (env.AI_GATEWAY_ID) {
    try {
      const res = await env.AI.run(VISION_MODEL, input, {
        gateway: { id: env.AI_GATEWAY_ID, skipCache: true },
      });
      onProvider?.(VISION_MODEL);
      return res;
    } catch (err) {
      console.log(
        JSON.stringify({
          event: "ai_gateway_fallback_direct",
          model: VISION_MODEL,
          reason: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }
  const res = await env.AI.run(VISION_MODEL, input);
  onProvider?.(VISION_MODEL);
  return res;
}

async function parseJsonRequest(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: `Payload exceeds ${Math.round(maxBytes / 1024)} KB limit.` },
        413,
      ),
    };
  }
  const rawBody = await readBoundedText(request, maxBytes);
  if (rawBody === null) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: `Payload exceeds ${Math.round(maxBytes / 1024)} KB limit.` },
        413,
      ),
    };
  }
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, response: jsonResponse({ ok: false, error: "Expected JSON object." }, 400) };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: jsonResponse({ ok: false, error: "Invalid JSON body." }, 400) };
  }
}

const ROOM_PARSE_SCHEMA = {
  type: "object",
  properties: {
    roomName: { type: "string" },
    roomShape: { type: "string", enum: ["rect", "l-shape"] },
    roomLengthMm: { type: "number" },
    roomWidthMm: { type: "number" },
    cutoutLengthMm: { type: "number" },
    cutoutWidthMm: { type: "number" },
    ceilingHeightMm: { type: "number" },
    doorCount: { type: "integer" },
    windowCount: { type: "integer" },
    trades: {
      type: "object",
      properties: {
        drywall: { type: "boolean" },
        paint: { type: "boolean" },
        tile: { type: "boolean" },
        baseboard: { type: "boolean" },
      },
      required: ["drywall", "paint", "tile", "baseboard"],
    },
    drywallIncludeCeiling: { type: "boolean" },
    paintCoats: { type: "integer", enum: [1, 2, 3] },
    paintIncludeCeiling: { type: "boolean" },
    paintIncludePrimer: { type: "boolean" },
    tilePattern: { type: "string", enum: ["grid", "brick", "diagonal", "herringbone"] },
    baseboardIncludeCasing: { type: "boolean" },
    summary: { type: "string" },
  },
  required: ["roomName", "roomShape", "roomLengthMm", "roomWidthMm", "ceilingHeightMm", "trades", "summary"],
};

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    const cf = (request as Request & { cf?: IncomingRequestCfProperties }).cf;

    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        service: "rookberry-web",
        runtime: "cloudflare-workers",
        country: cf?.country ?? null,
        waitlistConfigured: Boolean(env.WAITLIST_KV),
        aiConfigured: Boolean(env.DEEPSEEK_API_KEY || env.AI || (env.AI_GATEWAY_URL && env.AI_API_KEY)),
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === "/api/waitlist") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
      }
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405, {
          Allow: "POST, OPTIONS",
        });
      }
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse(
          { ok: false, error: "Too many requests. Please try again shortly." },
          429,
          { "Retry-After": String(rate.retryAfterSec) },
        );
      }
      const body = await parseJsonRequest(request, 8 * 1024);
      if (!body.ok) return body.response;

      const waitlistTurnstileErr = await verifyTurnstileIfConfigured(
        request,
        env,
        body.data.turnstileToken,
        "waitlist",
      );
      if (waitlistTurnstileErr) return waitlistTurnstileErr;

      const email = typeof body.data.email === "string" ? body.data.email.trim().toLowerCase() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
        return jsonResponse({ ok: false, error: "Please enter a valid email address." }, 400);
      }

      const rawPlan = typeof body.data.plan === "string" ? body.data.plan : "pro";
      const plan =
        rawPlan === "team" ? "team" : rawPlan === "review" ? "review" : "pro";
      const rawRole = typeof body.data.role === "string" ? body.data.role : "contractor";
      const role = ["contractor", "workshop", "estimator", "diy"].includes(rawRole)
        ? rawRole
        : "contractor";
      const note =
        typeof body.data.note === "string" ? body.data.note.trim().slice(0, 300) : "";
      const source =
        typeof body.data.source === "string" ? body.data.source.trim().slice(0, 100) : "/pro";

      const record = {
        email,
        plan,
        role,
        note,
        source,
        country: cf?.country ?? null,
        colo: cf?.colo ?? null,
        createdAt: new Date().toISOString(),
      };

      if (env.WAITLIST_KV) {
        try {
          await env.WAITLIST_KV.put(`waitlist:${email}`, JSON.stringify(record));
        } catch (err) {
          console.error(
            JSON.stringify({
              event: "waitlist_kv_error",
              message: err instanceof Error ? err.message : String(err),
            }),
          );
          return jsonResponse({ ok: false, error: "Could not save waitlist signup." }, 502);
        }
      }

      console.log(
        JSON.stringify({
          event: "waitlist_signup",
          plan,
          role,
          country: cf?.country ?? null,
          source,
          kvStored: Boolean(env.WAITLIST_KV),
        }),
      );
      return jsonResponse({ ok: true, plan, stored: Boolean(env.WAITLIST_KV) });
    }

    if (url.pathname === "/api/region") {
      const cfCountry = typeof cf?.country === "string" ? cf.country : undefined;
      const isLocalHost = url.hostname === "127.0.0.1" || url.hostname === "localhost";
      const queryCountry =
        cfCountry === undefined || isLocalHost
          ? url.searchParams.get("country") ?? undefined
          : undefined;
      const resolvedCountry = queryCountry ?? cfCountry ?? null;
      const mapping = mapCountryToRegion(resolvedCountry ?? undefined);
      return jsonResponse({
        country: resolvedCountry,
        detected: Boolean(cfCountry || queryCountry),
        ...mapping,
      });
    }

    // Shared guard for all /api/ai/* and /api/ai-takeoff routes.
    // Durable KV daily quotas run per-route AFTER Turnstile and input validation
    // so unverified/invalid requests cannot burn the shared daily AI budget or double-count.
    if (url.pathname.startsWith("/api/ai/") || url.pathname === "/api/ai-takeoff") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
      }
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405, {
          Allow: "POST, OPTIONS",
        });
      }
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        console.log(JSON.stringify({ event: "ai_rate_limited", path: url.pathname }));
        return jsonResponse(
          { ok: false, error: "Too many AI requests. Please wait a moment and try again." },
          429,
          { "Retry-After": String(rate.retryAfterSec) },
        );
      }
      if (!env.DEEPSEEK_API_KEY && !env.AI && !(env.AI_GATEWAY_URL && env.AI_API_KEY)) {
        return jsonResponse(
          { ok: false, configured: false, error: "AI engine is not bound on this deployment." },
          503,
        );
      }
    }

    // 1. POST /api/ai/room-parse — Messy notes, voice transcript, OR floor-plan/sketch photo -> Structured SI RoomProjectInput
    if (url.pathname === "/api/ai/room-parse") {
      const body = await parseJsonRequest(request, MAX_MEDIA_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_room_parse");
      if (turnstileErr) return turnstileErr;

      const text = typeof body.data.text === "string" ? body.data.text.trim() : "";
      const imageDataUrl = typeof body.data.imageDataUrl === "string" ? body.data.imageDataUrl.trim() : "";
      const hasImage = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(imageDataUrl);
      if (!hasImage && (!text || text.length < 4)) {
        return jsonResponse(
          { ok: false, error: "Please enter a brief room description or upload a floor-plan/sketch photo." },
          400,
        );
      }
      const market = typeof body.data.marketStandard === "string" ? body.data.marketStandard : "us";
      const unitSystem = typeof body.data.unitSystem === "string" ? body.data.unitSystem : "imperial_frac";

      const systemPrompt = [
        "You are a construction estimating input parser for Rookberry.",
        hasImage
          ? "Inspect the uploaded floor plan, blueprint screenshot, or hand-drawn room sketch (plus any optional text note) and extract the primary room dimensions, L-shape notch if clearly shown, door count, and window count into strict SI millimeters."
          : "Convert messy contractor notes, WhatsApp messages, or voice transcripts (in ANY language: English, German, Spanish, Polish, Russian, etc.) into strict SI millimeters for a room remodel takeoff.",
        "Conversion facts: 1 ft = 304.8 mm, 1 inch = 25.4 mm, 1 m = 1000 mm, 1 cm = 10 mm.",
        `Default marketStandard=${market}, default unitSystem=${unitSystem}.`,
        "If dimensions are shown in feet/inches (e.g. 12'6\" x 10'4\", 12x10) convert accurately to mm.",
        "If ceiling height is omitted, use 2438 mm for US or 2500 mm for UK/EU.",
        "Enable only the trades mentioned by the user; if NO specific trades are mentioned, enable all four (drywall, paint, tile, baseboard).",
        "Return valid JSON with keys: roomName, roomShape ('rect' or 'l-shape'), roomLengthMm, roomWidthMm, cutoutLengthMm, cutoutWidthMm, ceilingHeightMm, doorCount, windowCount, trades ({drywall,paint,tile,baseboard}), drywallIncludeCeiling, paintCoats (1|2|3), paintIncludeCeiling, paintIncludePrimer, tilePattern ('grid'|'brick'|'diagonal'|'herringbone'), baseboardIncludeCasing, summary.",
        "Use numeric values without units in all *Mm fields. Keep roomName short and in English (e.g., 'Primary Bathroom', 'Living Room'). Keep summary to one concise sentence explaining what you extracted.",
      ].join(" ");

      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason }, 429, { "Retry-After": "3600" });
      }

      try {
        let raw: unknown;
        let modelUsed: string = hasImage ? VISION_MODEL : TEXT_MODEL;
        if (hasImage) {
          const userPrompt = text
            ? `Extract the room dimensions (in mm), shape (rect or l-shape), door count, and window count from this floor plan or sketch as JSON. Extra contractor note: ${text.slice(0, 600)}`
            : "Extract the main room dimensions converted to mm, room shape (rect or l-shape with cutout if present), door count, window count, and room name from this floor plan or hand-drawn sketch as JSON.";
          raw = await runVisionModel(env, systemPrompt, userPrompt, imageDataUrl, (p) => { modelUsed = p; });
        } else {
          raw = await runTextModel(
            env,
            [
              { role: "system", content: systemPrompt },
              { role: "user", content: text.slice(0, 2000) },
            ],
            { type: "json_schema", json_schema: ROOM_PARSE_SCHEMA },
            650,
            { disableThinking: true, onProvider: (p) => { modelUsed = p; } },
          );
        }
        const parsed = extractJsonObject(raw);
        if (!parsed) {
          console.error(JSON.stringify({ event: "ai_room_parse_invalid_output", mode: hasImage ? "vision" : "text" }));
          return jsonResponse(
            {
              ok: false,
              error: hasImage
                ? "Could not read room dimensions from this image. Try a clearer floor plan or type dimensions directly."
                : "Could not parse room dimensions from notes.",
            },
            502,
          );
        }

        const toNum = (val: unknown): number => {
          if (typeof val === "number") return val;
          if (typeof val === "string") {
            const cleaned = val.replace(/[^0-9.,-]/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "");
            return Number(cleaned);
          }
          return NaN;
        };

        const tradesRaw = (parsed.trades && typeof parsed.trades === "object"
          ? parsed.trades
          : {}) as Record<string, unknown>;
        const drywall = tradesRaw.drywall !== false;
        const paint = tradesRaw.paint !== false;
        const tile = tradesRaw.tile !== false;
        const baseboard = tradesRaw.baseboard !== false;

        const roomLengthMm = Math.round(clampNum(toNum(parsed.roomLengthMm), 1200, 25000, 4267));
        const roomWidthMm = Math.round(clampNum(toNum(parsed.roomWidthMm), 1200, 25000, 3658));
        const ceilingHeightMm = Math.round(
          clampNum(toNum(parsed.ceilingHeightMm), 1900, 5500, market === "us" ? 2438 : 2500),
        );
        const roomShape = parsed.roomShape === "l-shape" ? "l-shape" : "rect";
        const cutoutLengthMm =
          roomShape === "l-shape"
            ? Math.round(clampNum(toNum(parsed.cutoutLengthMm), 500, Math.max(600, roomLengthMm - 600), Math.round(roomLengthMm * 0.35)))
            : undefined;
        const cutoutWidthMm =
          roomShape === "l-shape"
            ? Math.round(clampNum(toNum(parsed.cutoutWidthMm), 500, Math.max(600, roomWidthMm - 600), Math.round(roomWidthMm * 0.35)))
            : undefined;

        const rawPattern = typeof parsed.tilePattern === "string" ? parsed.tilePattern : "brick";
        const tilePattern = (["grid", "brick", "diagonal", "herringbone"].includes(rawPattern)
          ? rawPattern
          : "brick") as "grid" | "brick" | "diagonal" | "herringbone";

        const rawCoats = toNum(parsed.paintCoats);
        const paintCoats = (rawCoats === 1 || rawCoats === 2 || rawCoats === 3 ? rawCoats : 2) as 1 | 2 | 3;

        console.log(
          JSON.stringify({
            event: "ai_room_parse_ok",
            mode: hasImage ? "vision" : "text",
            provider: modelUsed,
            market,
            roomShape,
            roomLengthMm,
            roomWidthMm,
          }),
        );
        return jsonResponse({
          ok: true,
          parsed: {
            roomName:
              typeof parsed.roomName === "string" && parsed.roomName.trim()
                ? parsed.roomName.trim().slice(0, 64)
                : "Remodel Room",
            roomShape,
            roomLengthMm,
            roomWidthMm,
            ...(cutoutLengthMm ? { cutoutLengthMm } : {}),
            ...(cutoutWidthMm ? { cutoutWidthMm } : {}),
            ceilingHeightMm,
            doorCount: Math.round(clampNum(toNum(parsed.doorCount), 0, 10, 1)),
            windowCount: Math.round(clampNum(toNum(parsed.windowCount), 0, 12, 1)),
            trades: { drywall, paint, tile, baseboard },
            drywallIncludeCeiling: parsed.drywallIncludeCeiling !== false,
            paintCoats,
            paintIncludeCeiling: parsed.paintIncludeCeiling !== false,
            paintIncludePrimer: parsed.paintIncludePrimer !== false,
            tilePattern,
            baseboardIncludeCasing: parsed.baseboardIncludeCasing !== false,
          },
          summary:
            typeof parsed.summary === "string" && parsed.summary.trim()
              ? parsed.summary.trim().slice(0, 260)
              : hasImage
                ? "Extracted room measurements from your floor plan."
                : "Applied room measurements and selected trades.",
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ai_room_parse_error",
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return jsonResponse({ ok: false, error: "AI room parser temporarily unavailable." }, 502);
      }
    }

    // 2. POST /api/ai/transcribe — Jobsite voice memo -> text via Whisper Large v3 Turbo
    if (url.pathname === "/api/ai/transcribe") {
      const body = await parseJsonRequest(request, MAX_MEDIA_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_transcribe");
      if (turnstileErr) return turnstileErr;

      const rawAudio = typeof body.data.audioBase64 === "string" ? body.data.audioBase64.trim() : "";
      if (!rawAudio || rawAudio.length < 100) {
        return jsonResponse({ ok: false, error: "Empty audio recording." }, 400);
      }
      // Strip optional data URI prefix
      const cleanBase64 = rawAudio.includes(",") ? rawAudio.slice(rawAudio.indexOf(",") + 1) : rawAudio;

      if (!env.AI) {
        return jsonResponse({ ok: false, configured: false, error: "Audio transcription unavailable." }, 503);
      }
      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason }, 429, { "Retry-After": "3600" });
      }

      try {
        const res = await env.AI.run(AUDIO_MODEL, {
          audio: cleanBase64,
          task: "transcribe",
          vad_filter: true,
          initial_prompt:
            "Construction room measurement and takeoff: feet, inches, millimeters, drywall, paint coats, floor tile, herringbone, baseboard trim, plywood sheet cut list.",
        });
        const transcript = extractTextString(res);
        console.log(JSON.stringify({ event: "ai_transcribe_ok", chars: transcript.length }));
        console.log(JSON.stringify({ event: "ai_transcribe_ok", provider: AUDIO_MODEL }));
        return jsonResponse({ ok: true, text: transcript });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ai_transcribe_error",
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return jsonResponse({ ok: false, error: "Voice transcription failed. Try speaking clearly for 2-15 seconds." }, 502);
      }
    }

    // 3. POST /api/ai/cut-list — Photo of hand-drawn sketch OR messy text -> 2D Panel Cut Parts (mm)
    if (url.pathname === "/api/ai/cut-list") {
      const body = await parseJsonRequest(request, MAX_MEDIA_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_cut_list");
      if (turnstileErr) return turnstileErr;

      const text = typeof body.data.text === "string" ? body.data.text.trim() : "";
      const imageDataUrl =
        typeof body.data.imageDataUrl === "string" ? body.data.imageDataUrl.trim() : "";
      const unitSystem = typeof body.data.unitSystem === "string" ? body.data.unitSystem : "imperial_frac";
      const market = typeof body.data.marketStandard === "string" ? body.data.marketStandard : "us";

      const hasImage = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(imageDataUrl);
      if (!hasImage && text.length < 3) {
        return jsonResponse(
          { ok: false, error: "Provide either a photo of your cut list/sketch or paste text notes." },
          400,
        );
      }

      const systemPrompt = [
        "You are a precision woodworking & cabinetry cut-list extractor for Rookberry 2D Sheet Optimizer.",
        "Extract EVERY rectangular panel/part with exact dimensions converted to SI millimeters (widthMm, heightMm) and integer quantity.",
        "Conversion rules: 1 inch = 25.4 mm, 1 foot = 304.8 mm, 1 cm = 10 mm, 1 m = 1000 mm.",
        `User default context: market=${market}, unitSystem=${unitSystem}. If dimensions have no unit symbol: in imperial_frac/imperial_dec assume INCHES (unless clearly > 120 like 600x400, which are mm); in metric assume MILLIMETERS (unless small decimal like 0.6x0.4, which are meters).`,
        "Set edgeBanding to 'all_four' if all 4 edges/sides are banded, 'two_long' if 2 edges/long sides are banded, otherwise 'none'.",
        "Set canRotate=false if grain direction is explicitly locked or for cabinet doors/drawer fronts; otherwise true.",
        "Return ONLY a JSON object in this exact shape:",
        '{"parts":[{"label":"Cabinet Side","widthMm":610,"heightMm":762,"quantity":2,"edgeBanding":"none","canRotate":true}],"notes":"Extracted 3 panel types in mm."}',
      ].join(" ");

      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason }, 429, { "Retry-After": "3600" });
      }

      try {
        let raw: unknown;
        let modelUsed: string = hasImage ? VISION_MODEL : TEXT_MODEL;
        if (hasImage) {
          const userPrompt = text
            ? `Extract all cut-list panels from this photo/sketch as JSON. Extra note: ${text.slice(0, 600)}`
            : "Extract all cut-list panels, dimensions converted to mm, quantities, and labels from this photo or hand-drawn sketch as JSON.";
          raw = await runVisionModel(env, systemPrompt, userPrompt, imageDataUrl, (p) => { modelUsed = p; });
        } else {
          raw = await runTextModel(
            env,
            [
              { role: "system", content: systemPrompt },
              { role: "user", content: text.slice(0, 3500) },
            ],
            { type: "json_object" },
            1100,
            { onProvider: (p) => { modelUsed = p; } },
          );
        }

        const parsed = extractJsonObject(raw);
        const rawParts = Array.isArray(parsed?.parts) ? parsed.parts : [];
        const sanitizedParts = rawParts
          .slice(0, 60)
          .map((item, idx) => {
            const p = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
            const widthMm = clampOptionalNum(p.widthMm, 25, 3600);
            const heightMm = clampOptionalNum(p.heightMm, 25, 3600);
            if (!widthMm || !heightMm) return null;
            const quantity = Math.round(clampNum(p.quantity, 1, 200, 1));
            const rawEdge = typeof p.edgeBanding === "string" ? p.edgeBanding : "none";
            const edgeBanding = (["none", "two_long", "all_four"].includes(rawEdge)
              ? rawEdge
              : "none") as "none" | "two_long" | "all_four";
            return {
              label:
                typeof p.label === "string" && p.label.trim()
                  ? p.label.trim().slice(0, 48)
                  : `Part ${idx + 1}`,
              widthMm,
              heightMm,
              quantity,
              edgeBanding,
              canRotate: p.canRotate !== false,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        console.log(
          JSON.stringify({
            event: "ai_cut_list_ok",
            mode: hasImage ? "vision" : "text",
            provider: modelUsed,
            partsCount: sanitizedParts.length,
          }),
        );

        return jsonResponse({
          ok: true,
          parts: sanitizedParts,
          notes:
            typeof parsed?.notes === "string" && parsed.notes.trim()
              ? parsed.notes.trim().slice(0, 260)
              : sanitizedParts.length > 0
                ? `Extracted ${sanitizedParts.length} panel lines. Review dimensions before cutting.`
                : "No panel dimensions could be read. Try clearer lighting or enter dimensions directly.",
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ai_cut_list_error",
            mode: hasImage ? "vision" : "text",
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return jsonResponse(
          { ok: false, error: "Could not read cut list right now. Please try again or paste as CSV." },
          502,
        );
      }
    }

    // 4. POST /api/ai/quote-scope — Draft professional Scope of Work, Exclusions & Terms for PDF Proposal
    if (url.pathname === "/api/ai/quote-scope") {
      const body = await parseJsonRequest(request, MAX_TEXT_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_quote_scope");
      if (turnstileErr) return turnstileErr;

      const projectName =
        typeof body.data.projectName === "string" && body.data.projectName.trim()
          ? body.data.projectName.trim().slice(0, 80)
          : "Remodel Project";
      const market = typeof body.data.marketStandard === "string" ? body.data.marketStandard : "us";
      const validDays = Math.round(clampNum(body.data.validDays, 7, 180, 30));
      const lines = Array.isArray(body.data.lines) ? body.data.lines.slice(0, 30) : [];
      const lineSummary = lines
        .map((l) => {
          const obj = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
          return `- ${String(obj.name ?? "Material").slice(0, 60)} (${String(obj.quantity ?? 1)} ${String(obj.unitLabel ?? "pcs")})`;
        })
        .join("\n");

      const systemPrompt = [
        "You are a seasoned residential remodeling estimator writing concise, clear 'Scope of Work & Terms' copy for a client proposal PDF.",
        `Write in crisp plain English tailored for ${market === "uk" ? "UK" : market === "eu" ? "European" : "US"} remodeling contractors.`,
        "No markdown asterisks, no bold markers, no greeting, no signature line — plain text with 3 short paragraphs or labeled lines: Scope, Exclusions, Payment & Validity.",
        "Never invent prices, permit guarantees, or legal warranties not requested. Keep total length under 520 characters so it prints cleanly on a 1-page Job Ticket PDF.",
      ].join(" ");

      const userPrompt = `Project: ${projectName}\nQuote valid for: ${validDays} days\nMaterials & trades included:\n${lineSummary || "- General remodeling materials"}\nLabor included: ${Number(body.data.laborTotal ?? 0) > 0 ? "Yes" : "Materials only / TBD"}`;

      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason }, 429, { "Retry-After": "3600" });
      }

      try {
        let modelUsed: string = TEXT_MODEL;
        const raw = await runTextModel(
          env,
          [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          undefined,
          360,
          { disableThinking: true, onProvider: (p) => { modelUsed = p; } },
        );
        const scopeText = extractTextString(raw)
          .replace(/\*\*/g, "")
          .replace(/^#+\s*/gm, "")
          .trim()
          .slice(0, 750);

        console.log(JSON.stringify({ event: "ai_quote_scope_ok", provider: modelUsed, chars: scopeText.length }));
        return jsonResponse({ ok: true, scope: scopeText });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ai_quote_scope_error",
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return jsonResponse({ ok: false, error: "Could not draft scope right now." }, 502);
      }
    }

    // 5. POST /api/ai/sanity-check — "What did I miss?" Pre-order BOM verification
    if (url.pathname === "/api/ai/sanity-check") {
      const body = await parseJsonRequest(request, MAX_TEXT_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_sanity_check");
      if (turnstileErr) return turnstileErr;

      const projectName =
        typeof body.data.projectName === "string" ? body.data.projectName.trim().slice(0, 80) : "Project";
      const market = typeof body.data.marketStandard === "string" ? body.data.marketStandard : "us";
      const items = Array.isArray(body.data.items) ? body.data.items.slice(0, 40) : [];
      if (items.length === 0) {
        return jsonResponse({ ok: false, error: "Add at least one item to your BOM first." }, 400);
      }

      const itemList = items
        .map((it) => {
          const o = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
          return `- ${String(o.name ?? "Item").slice(0, 64)} (${String(o.quantity ?? 1)} ${String(o.unitLabel ?? "pcs")}, from ${String(o.sourceTool ?? "manual")})`;
        })
        .join("\n");

      const systemPrompt = [
        "You are a senior jobsite superintendent checking a contractor's material order before they drive to the supply house.",
        `Market standard: ${market.toUpperCase()} (${market === "us" ? "USD" : market === "uk" ? "GBP" : "EUR"}).`,
        "Inspect the BOM items and return 3 to 4 genuinely important MISSING consumables, prep materials, or fasteners that are NOT already listed (e.g., waterproofing membrane for bathroom tile, thinset/grout/spacers, drywall joint tape/compound/screws, primer, silicone caulk, painter's tape).",
        "Do NOT suggest items already present in the BOM. Suggest quantities only. Do not quote or invent prices.",
        "Return ONLY a JSON object in this exact shape:",
        '{"summary":"Found 3 missing prep & setting materials for this scope.","missingItems":[{"title":"Waterproofing Membrane","reason":"Required under bathroom tile in wet zones.","suggestedName":"Liquid Waterproofing Membrane (1 gal)","quantity":1,"unitLabel":"bucket"}]}',
      ].join(" ");

      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason }, 429, { "Retry-After": "3600" });
      }

      try {
        let modelUsed: string = TEXT_MODEL;
        const raw = await runTextModel(
          env,
          [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Project: ${projectName}\nCurrent BOM:\n${itemList}` },
          ],
          { type: "json_object" },
          800,
          { disableThinking: true, onProvider: (p) => { modelUsed = p; } },
        );
        const parsed = extractJsonObject(raw);
        const rawMissing = Array.isArray(parsed?.missingItems) ? parsed.missingItems : [];
        const missingItems = rawMissing.slice(0, 5).map((entry) => {
          const e = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
          return {
            title: String(e.title ?? "Missing Consumable").slice(0, 60),
            reason: String(e.reason ?? "Commonly required on site.").slice(0, 140),
            suggestedName: String(e.suggestedName ?? e.title ?? "Jobsite Consumable").slice(0, 72),
            quantity: Math.round(clampNum(e.quantity, 1, 100, 1)),
            unitLabel: String(e.unitLabel ?? "pcs").slice(0, 20),
            estimatedUnitPrice: 0,
          };
        });

        console.log(JSON.stringify({ event: "ai_sanity_check_ok", provider: modelUsed, suggestions: missingItems.length }));
        return jsonResponse({
          ok: true,
          summary:
            typeof parsed?.summary === "string" && parsed.summary.trim()
              ? parsed.summary.trim().slice(0, 220)
              : "Pre-order review complete.",
          missingItems,
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ai_sanity_check_error",
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return jsonResponse({ ok: false, error: "Pre-order check temporarily unavailable." }, 502);
      }
    }

    // 6. POST /api/ai/price-scan — Photo of store receipt / supplier price list or pasted quote -> Price Book entries
    if (url.pathname === "/api/ai/price-scan") {
      const body = await parseJsonRequest(request, MAX_MEDIA_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_price_scan");
      if (turnstileErr) return turnstileErr;

      const text = typeof body.data.text === "string" ? body.data.text.trim() : "";
      const imageDataUrl = typeof body.data.imageDataUrl === "string" ? body.data.imageDataUrl.trim() : "";
      const market = typeof body.data.marketStandard === "string" ? body.data.marketStandard : "us";
      const currencySymbol = typeof body.data.currencySymbol === "string" ? body.data.currencySymbol : "$";

      const hasImage = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(imageDataUrl);
      if (!hasImage && text.length < 4) {
        return jsonResponse(
          { ok: false, error: "Upload a receipt/quote photo or paste supplier prices." },
          400,
        );
      }

      const systemPrompt = [
        "You are a construction supplier receipt and price-list extractor for Rookberry.",
        `Market=${market}, currency=${currencySymbol}.`,
        "Extract each material line item with its clean product name, UNIT price (price for 1 sheet/box/bag/gallon/roll/piece — divide line total by quantity if only a line total is printed), unit label (sheets, boxes, bags, gal, rolls, pcs, etc.), and integer quantity.",
        "Ignore subtotal, sales tax/VAT, grand total, payment method, and store address lines.",
        "Respond with a valid JSON object containing three top-level keys:",
        "1) supplier (string: store name, e.g. Home Depot),",
        "2) items (array of objects, each with string name, number unitPrice, string unitLabel, integer quantity),",
        "3) notes (short one-sentence summary string).",
      ].join(" ");

      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason }, 429, { "Retry-After": "3600" });
      }

      try {
        let raw: unknown;
        let modelUsed: string = hasImage ? VISION_MODEL : TEXT_MODEL;
        if (hasImage) {
          const userPrompt = text
            ? `Extract all construction material unit prices from this receipt or supplier quote photo as valid JSON. Extra context: ${text.slice(0, 500)}`
            : "Extract all construction material names, unit prices (numbers without currency symbols), unit labels, and quantities from this receipt or supplier price list photo as valid JSON.";
          raw = await runVisionModel(env, systemPrompt, userPrompt, imageDataUrl, (p) => { modelUsed = p; });
        } else {
          raw = await runTextModel(
            env,
            [
              {
                role: "system",
                content:
                  systemPrompt +
                  " Return ONLY raw JSON with no markdown fences and no currency symbols in numeric fields.",
              },
              { role: "user", content: text.slice(0, 3500) },
            ],
            undefined,
            1100,
            { onProvider: (p) => { modelUsed = p; } },
          );
        }

        const parsePriceNumber = (val: unknown): number => {
          if (typeof val === "number") return Number.isFinite(val) ? val : 0;
          if (typeof val === "string") {
            const cleaned = val.replace(/[^0-9.,-]/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "");
            const n = Number(cleaned);
            return Number.isFinite(n) ? n : 0;
          }
          return 0;
        };

        let parsed = extractJsonObject(raw);
        if (parsed && !Array.isArray(parsed.items) && typeof parsed.supplier === "string" && parsed.supplier.includes('"items"')) {
          const repaired = extractJsonObject(`{"supplier":"${parsed.supplier}}`);
          if (repaired && Array.isArray(repaired.items)) {
            parsed = repaired;
          }
        }
        const rawItems = Array.isArray(parsed?.items)
          ? parsed.items
          : Array.isArray(parsed?.line_items)
            ? parsed.line_items
            : Array.isArray(parsed?.materials)
              ? parsed.materials
              : [];
        const sanitizedItems = rawItems
          .slice(0, 40)
          .map((item) => {
            const r = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
            const name =
              typeof r.name === "string"
                ? r.name.trim().slice(0, 80)
                : typeof r.item === "string"
                  ? r.item.trim().slice(0, 80)
                  : "";
            const rawPrice = parsePriceNumber(r.unitPrice ?? r.unit_price ?? r.price);
            const unitPrice = Math.round(clampNum(rawPrice, 0, 50000, 0) * 100) / 100;
            if (!name || unitPrice <= 0) return null;
            const rawUnit = r.unitLabel ?? r.unit_label ?? r.unit;
            const unitLabel =
              typeof rawUnit === "string" && rawUnit.trim()
                ? rawUnit.trim().slice(0, 20)
                : "pcs";
            const quantity = Math.round(clampNum(parsePriceNumber(r.quantity ?? r.qty) || 1, 1, 5000, 1));
            return { name, unitPrice, unitLabel, quantity };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        console.log(
          JSON.stringify({
            event: "ai_price_scan_ok",
            mode: hasImage ? "vision" : "text",
            provider: modelUsed,
            count: sanitizedItems.length,
          }),
        );

        return jsonResponse({
          ok: true,
          supplier:
            typeof parsed?.supplier === "string" && parsed.supplier.trim()
              ? parsed.supplier.trim().slice(0, 60)
              : undefined,
          items: sanitizedItems,
          notes:
            typeof parsed?.notes === "string" && parsed.notes.trim()
              ? parsed.notes.trim().slice(0, 240)
              : sanitizedItems.length > 0
                ? `Extracted ${sanitizedItems.length} unit prices. Review before saving to your local Price Book.`
                : "No material unit prices could be read. Try a sharper photo or paste the supplier quote text.",
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "ai_price_scan_error",
            mode: hasImage ? "vision" : "text",
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return jsonResponse(
          { ok: false, error: "Could not scan receipt right now. Please try again." },
          502,
        );
      }
    }

    // 7. Legacy POST /api/ai-takeoff — Upgraded to Cloudflare Workers AI by default
    if (url.pathname === "/api/ai-takeoff") {
      const body = await parseJsonRequest(request, MAX_TEXT_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_takeoff");
      if (turnstileErr) return turnstileErr;

      const prompt = typeof body.data.prompt === "string" ? body.data.prompt.trim() : "";
      if (!prompt) {
        return jsonResponse({ ok: false, error: "Missing non-empty prompt." }, 400);
      }
      if (prompt.length > 4000) {
        return jsonResponse(
          { ok: false, error: "Prompt exceeds 4,000 characters. Please shorten your project brief." },
          400,
        );
      }

      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason }, 429, { "Retry-After": "3600" });
      }

      const regionHint = typeof body.data.region === "string" ? body.data.region : "us";

      if (env.DEEPSEEK_API_KEY || env.AI) {
        try {
          let modelUsed: string = TEXT_MODEL;
          const raw = await runTextModel(
            env,
            [
              {
                role: "system",
                content: `You are a construction takeoff assistant for Rookberry (market=${regionHint}). Summarize the scope into SI base units (mm, m², m³), list which Rookberry calculators apply (Room Quote, Drywall, Paint, Tile, Baseboard, Concrete, Deck, Framing, Sheet Cut Optimizer), and flag 2–3 key jobsite assumptions. Keep it concise (under 180 words).`,
              },
              { role: "user", content: prompt.slice(0, 2000) },
            ],
            undefined,
            450,
            { disableThinking: true, onProvider: (p) => { modelUsed = p; } },
          );
          const content = extractTextString(raw);
          console.log(JSON.stringify({ event: "ai_takeoff_ok", provider: modelUsed }));
          return jsonResponse(
            {
              ok: true,
              data: {
                choices: [{ message: { content } }],
              },
            },
            200,
            { "X-RateLimit-Limit": String(RATE_MAX_REQUESTS) },
          );
        } catch (err) {
          console.error(
            JSON.stringify({
              event: "ai_takeoff_workers_ai_error",
              message: err instanceof Error ? err.message : String(err),
            }),
          );
          return jsonResponse({ ok: false, error: "AI takeoff refinement temporarily unavailable." }, 502);
        }
      }

      // Optional external OpenAI-compatible AI Gateway fallback
      if (!env.AI_GATEWAY_URL || !env.AI_API_KEY) {
        return jsonResponse({ ok: false, configured: false, error: "AI engine not configured." }, 503);
      }
      const aiHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.AI_API_KEY}`,
      };
      if (env.CF_AIG_TOKEN) {
        aiHeaders["cf-aig-authorization"] = `Bearer ${env.CF_AIG_TOKEN}`;
      }
      const aiRes = await fetch(env.AI_GATEWAY_URL, {
        method: "POST",
        headers: aiHeaders,
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          model: env.AI_MODEL || "gpt-4o-mini",
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content: `You are a construction takeoff assistant. Convert project notes into SI base units (mm, m2, m3, kg, L) and recommend matching Rookberry calculators for market=${regionHint}. Keep responses concise.`,
            },
            { role: "user", content: prompt.slice(0, 2000) },
          ],
        }),
      });
      if (!aiRes.ok) {
        return jsonResponse(
          { ok: false, error: `Upstream AI Gateway returned HTTP ${aiRes.status}.` },
          502,
        );
      }
      const aiData = (await aiRes.json()) as Record<string, unknown>;
      return jsonResponse({ ok: true, data: aiData });
    }

    // Hybrid AI Blueprint Auto-Takeoff: POST /api/ai/plan-detect
    if (url.pathname === "/api/ai/plan-detect" && request.method === "POST") {
      if (!env.AI && !env.DEEPSEEK_API_KEY) {
        return jsonResponse({ ok: false, configured: false, error: "AI vision unavailable." }, 503);
      }
      const body = await parseJsonRequest(request, MAX_MEDIA_BODY_BYTES);
      if (!body.ok) return body.response;
      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_plan_detect");
      if (turnstileErr) return turnstileErr;
      const imageDataUrl = typeof body.data.imageDataUrl === "string" ? body.data.imageDataUrl.trim() : "";
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(imageDataUrl)) {
        return jsonResponse({ ok: false, error: "Invalid blueprint image payload." }, 400);
      }
      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        console.log(JSON.stringify({ event: "ai_quota_exceeded", path: url.pathname }));
        return jsonResponse({ ok: false, error: quota.reason ?? "Daily AI limit reached." }, 429, { "Retry-After": "3600" });
      }
      const market = typeof body.data.marketStandard === "string" ? body.data.marketStandard : "us";
      const canvasW = Math.max(100, Math.min(4000, Number(body.data.canvasWidth) || 960));
      const canvasH = Math.max(100, Math.min(4000, Number(body.data.canvasHeight) || 600));
      const candidates = Array.isArray(body.data.candidateRooms) ? body.data.candidateRooms.slice(0, 12) : [];

      const systemPrompt = `You are an architectural takeoff AI analyzing a floorplan for construction estimating (market=${market}).
Return JSON ONLY matching this schema:
{
  "calibration": { "p1": {"x": 0..1000, "y": 0..1000}, "p2": {"x": 0..1000, "y": 0..1000}, "realLengthMm": number, "label": string } | null,
  "rooms": [
    {
      "label": string,
      "room": string,
      "trade": "flooring" | "tile" | "concrete_slab" | "roofing" | "paint_ceiling" | "drywall_ceiling",
      "polygon": [{"x": 0..1000, "y": 0..1000}, ...]
    }
  ],
  "pins": [
    { "label": string, "room": string, "trade": "door" | "recessed_light" | "outlet" | "post", "points": [{"x": 0..1000, "y": 0..1000}] }
  ],
  "summary": string
}
Rules:
1. All coordinates x,y MUST be normalized in 0..1000 relative to the image width/height.
2. Read written dimensions (e.g. 24'-0", 15'x12', 7,200 mm, 7.20 m) to set realLengthMm accurately (1 ft = 304.8 mm, 1 m = 1000 mm).
3. Candidate boxes from CV are rough hints only (open doors often merge adjacent rooms). Trace each distinct named room separately along interior partition walls—never merge separate rooms into one polygon or trace small fixtures like bathtubs/closets as separate rooms.
4. Identify Bathrooms as "tile" and living/bedrooms/kitchens as "flooring".`;

      const userPrompt = candidates.length > 0
        ? `Analyze this architectural blueprint. Local CV already detected ${candidates.length} enclosed room regions (0..1000 coords): ${JSON.stringify(candidates)}. Label each room cleanly, read calibration scale span in mm, and mark visible doors/fixtures.`
        : `Analyze this architectural blueprint. Read any overall dimension for scale calibration in mm, trace each room polygon (0..1000 coords), and mark visible doors/fixtures.`;

      try {
        let provider: string = VISION_MODEL;
        const raw = await runVisionModel(env, systemPrompt, userPrompt, imageDataUrl, (p) => { provider = p; });
        const parsed = extractJsonObject(raw);
        if (!parsed) {
          return jsonResponse({ ok: false, error: "Could not parse vision plan response." }, 422);
        }
        const toPx = (pt: unknown) => {
          const obj = (pt && typeof pt === "object" ? pt : {}) as Record<string, unknown>;
          const nx = Math.max(0, Math.min(1000, Number(obj.x) || 0));
          const ny = Math.max(0, Math.min(1000, Number(obj.y) || 0));
          return { x: Math.round((nx / 1000) * canvasW), y: Math.round((ny / 1000) * canvasH) };
        };

        let calibration: { p1: { x: number; y: number }; p2: { x: number; y: number }; realLengthMm: number } | null = null;
        if (parsed.calibration && typeof parsed.calibration === "object") {
          const c = parsed.calibration as Record<string, unknown>;
          const mm = Number(c.realLengthMm);
          if (Number.isFinite(mm) && mm >= 300 && mm <= 200000) {
            calibration = {
              p1: toPx(c.p1),
              p2: toPx(c.p2),
              realLengthMm: Math.round(mm),
            };
          }
        }

        const rawRooms = Array.isArray(parsed.rooms) ? parsed.rooms.slice(0, 14) : [];
        const allowedAreaTrades = new Set(["flooring", "tile", "paint_ceiling", "drywall_ceiling", "concrete_slab", "roofing"]);
        const traces: Array<Record<string, unknown>> = [];
        rawRooms.forEach((rm, idx) => {
          if (!rm || typeof rm !== "object") return;
          const r = rm as Record<string, unknown>;
          const pts = Array.isArray(r.polygon) ? r.polygon.map(toPx) : [];
          if (pts.length < 3) return;
          const trade = typeof r.trade === "string" && allowedAreaTrades.has(r.trade) ? r.trade : "flooring";
          const roomName = typeof r.room === "string" && r.room.trim() ? r.room.trim().slice(0, 48) : `Room ${idx + 1}`;
          const label = typeof r.label === "string" && r.label.trim() ? r.label.trim().slice(0, 64) : `${roomName} Floor`;
          traces.push({
            id: `ai-area-${Date.now()}-${idx}`,
            label,
            room: roomName,
            kind: "area",
            trade,
            wastePercent: trade === "tile" ? 12 : 10,
            points: pts,
            closed: true,
          });
        });

        const rawPins = Array.isArray(parsed.pins) ? parsed.pins.slice(0, 8) : [];
        const allowedPinTrades = new Set(["door", "recessed_light", "outlet", "post"]);
        rawPins.forEach((pn, idx) => {
          if (!pn || typeof pn !== "object") return;
          const p = pn as Record<string, unknown>;
          const pts = Array.isArray(p.points) ? p.points.map(toPx) : [];
          if (pts.length === 0) return;
          const trade = typeof p.trade === "string" && allowedPinTrades.has(p.trade) ? p.trade : "door";
          const roomName = typeof p.room === "string" && p.room.trim() ? p.room.trim().slice(0, 48) : "Main Plan";
          const label = typeof p.label === "string" && p.label.trim() ? p.label.trim().slice(0, 64) : trade;
          traces.push({
            id: `ai-pin-${Date.now()}-${idx}`,
            label,
            room: roomName,
            kind: "count",
            trade,
            points: pts,
          });
        });

        console.log(JSON.stringify({ event: "ai_plan_detect_ok", provider, traces: traces.length }));
        await recordKvTelemetry(env.WAITLIST_KV, "ai_plan_detect");
        return jsonResponse({
          ok: true,
          calibration,
          traces,
          summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 240) : `Detected ${traces.length} trace(s)`,
        });
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err instanceof Error ? err.message : "AI blueprint detection failed." },
          502,
        );
      }
    }

    // Pro Preview AI Estimating Agent: POST /api/ai/agent-estimate
    if (url.pathname === "/api/ai/agent-estimate" && request.method === "POST") {
      if (!env.DEEPSEEK_API_KEY && !env.AI) {
        return jsonResponse({ ok: false, configured: false, error: "AI estimating agent unavailable." }, 503);
      }
      const body = await parseJsonRequest(request, MAX_TEXT_BODY_BYTES);
      if (!body.ok) return body.response;

      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "ai_agent_estimate");
      if (turnstileErr) return turnstileErr;

      const prompt = typeof body.data.prompt === "string" ? body.data.prompt.trim() : "";
      if (!prompt) {
        return jsonResponse({ ok: false, error: "Describe your project dimensions or scope first." }, 400);
      }
      const market = body.data.marketStandard ?? "us";
      const unitSystem = body.data.unitSystem ?? "imperial_frac";
      if (prompt.length > 3000 || (market !== "us" && market !== "uk" && market !== "eu") ||
          (unitSystem !== "metric" && unitSystem !== "imperial_frac" && unitSystem !== "imperial_dec")) {
        return jsonResponse({ ok: false, error: "Check the region, units and 3,000 character limit." }, 400);
      }
      if (!env.WAITLIST_KV) return jsonResponse({ ok: false, error: "Usage tracking unavailable." }, 503);

      const day = new Date().toISOString().slice(0, 10);
      const ip = request.headers.get("CF-Connecting-IP") ?? "local";
      const ipHash = await hashIpShort(ip);
      const agentKey = `quota:agent:day:${day}:${ipHash}`;
      let agentUsed: number;
      try {
        agentUsed = Number((await env.WAITLIST_KV.get(agentKey)) ?? "0");
        if (!Number.isSafeInteger(agentUsed) || agentUsed < 0) throw new Error();
      } catch {
        return jsonResponse({ ok: false, error: "Usage tracking unavailable. Try again later." }, 503);
      }
      if (agentUsed >= AGENT_FREE_DAILY_LIMIT) {
        return jsonResponse(
          {
            ok: false,
            quotaExceeded: true,
            freeQuota: { used: agentUsed, limit: AGENT_FREE_DAILY_LIMIT, remaining: 0 },
            error:
              "You used all 3 free Estimating Agent runs today. Instant calculators remain unlimited. Try again after midnight UTC.",
          },
          429,
        );
      }

      const quota = await checkDurableAiQuota(request, env);
      if (!quota.allowed) {
        return jsonResponse({ ok: false, error: quota.reason ?? "Daily AI capacity reached." }, 429);
      }

      const rawHistory = Array.isArray(body.data.history) ? body.data.history.slice(-6) : [];
      const historyMsgs: Array<{ role: "user" | "assistant"; content: string }> = rawHistory.flatMap((h) => {
        if (!h || typeof h !== "object") return [];
        const obj = h as Record<string, unknown>;
        const role = obj.role === "assistant" ? "assistant" : obj.role === "user" ? "user" : null;
        const content = typeof obj.content === "string" ? obj.content.trim().slice(0, 3600) : "";
        return role && content ? [{ role, content }] : [];
      });

      const systemPrompt = `You are the Rookberry Estimating Agent for construction contractors (market=${market}, units=${unitSystem}).
Convert the user's job and follow-ups to a single compact JSON object. Output only the object, no markdown, comments, nulls, undefined values or additional keys.
Example for "4 m by 3 m patio slab 120 mm thick, bags only":
{"projectName":"Patio","summary":"Slab, bagged concrete only.","clarifyingQuestions":[],"tasks":[{"tool":"concrete","room":"Patio","lengthMm":4000,"widthMm":3000,"thicknessMm":120,"supplyMode":"bags"}]}
Example for "pour a slab 4 m by 3 m":
{"projectName":"Slab","summary":"","clarifyingQuestions":["How thick should the slab be?"],"tasks":[]}
Field reference (pick only the relevant task objects):
{
  "projectName": string,
  "clientName": string | undefined,
  "summary": string,
  "clarifyingQuestions": string[],
  "tasks": [
    // Pick up to 8 tasks from these tool objects. ALL DIMENSIONS MUST BE IN MILLIMETERS (mm)!
    // Conversions: 1 ft = 304.8 mm, 1 in = 25.4 mm, 1 m = 1000 mm.
    { "tool": "room_bundle", "room": string, "roomLengthMm": number, "roomWidthMm": number, "ceilingHeightMm": number, "doorCount": number, "windowCount": number, "trades": ["framing"|"drywall"|"insulation"|"paint"|"flooring"|"tile"|"baseboard"|"lighting"] },
    { "tool": "concrete", "room": string, "lengthMm": number, "widthMm": number, "thicknessMm": number, "supplyMode": "ready-mix" | "bags", "includeRebar": boolean, "includeFormwork": boolean, "includeSubBase": boolean },
    { "tool": "drywall", "room": string, "roomLengthMm": number, "roomWidthMm": number, "wallHeightMm": number, "includeCeiling": boolean, "includeFinishing": boolean, "boardType": "standard"|"moisture"|"fire_x", "doorCount": number, "windowCount": number },
    { "tool": "paint", "room": string, "roomLengthMm": number, "roomWidthMm": number, "wallHeightMm": number, "coats": 1 | 2 | 3, "includeCeiling": boolean, "includePrimer": boolean, "ceilingOnly": boolean, "doorCount": number, "windowCount": number },
    { "tool": "tile", "room": string, "roomLengthMm": number, "roomWidthMm": number, "tileLengthMm": number, "tileWidthMm": number, "boxCoverageM2": number, "pattern": "straight" | "offset-half" | "diagonal" },
    { "tool": "linear_cut", "room": string, "stockLengthMm": number, "sawKerfMm": number, "parts": [{ "label": string, "lengthMm": number, "quantity": number }] },
    { "tool": "deck", "room": string, "deckLengthMm": number, "deckWidthMm": number },
    { "tool": "flooring", "room": string, "roomLengthMm": number, "roomWidthMm": number },
    { "tool": "framing", "room": string, "wallLengthMm": number, "wallHeightMm": number },
    { "tool": "roofing", "room": string, "buildingLengthMm": number, "buildingWidthMm": number, "pitchRisePer12": number },
    { "tool": "fence", "room": string, "totalLengthMm": number, "fenceHeightMm": number, "gateCount": number },
    { "tool": "paver", "room": string, "patioLengthMm": number, "patioWidthMm": number },
    { "tool": "insulation", "room": string, "areaLengthMm": number, "areaWidthMm": number, "application": "attic" | "wall" | "floor" }
  ],
  "quoteTerms": {
    "markupPercent": number,
    "taxPercent": number,
    "laborHours": number | undefined,
    "laborRate": number | undefined,
    "laborFlatFee": number | undefined,
    "notes": string
  }
}
Strict Rules:
1. NEVER compute or invent final bag/sheet/box counts — emit ONLY accurate SI mm dimensions so Rookberry's deterministic math engine calculates the quantities.
2. Omit unspecified optional fields, including quote terms. Preserve zeros. Percentages use points (8% = 8). Never invent prices, hours, rates, discounts, openings or dimensions.
3. If required dimensions, affected opening counts or scope are unclear, return tasks: [] and 1-3 short clarifyingQuestions in the user's language. Never quietly drop a trade. Return the complete revised plan on follow-ups, retaining client, dimensions and terms unless changed.
4. Use room_bundle for standard whole-room trades only. Use separate drywall for moisture board, separate tile for each rectangular surface with specified tile size (e.g. floor and four walls), separate paint with ceilingOnly:true for just the ceiling (two coats without primer). Ask before using gross wall tile areas with openings. Box coverage is optional. Keep each surface separately labeled. For drywall, copy the two room sides exactly as for ceiling paint. Never use a perimeter or add wall lengths. All four walls are calculated by the tool. Drywall includes sheets and screws. Set includeFinishing:true only if paint-ready finish (tape, compound and primer) is requested for that drywall. Omit or set false for tiled walls, panels alone, or no primer.
5. Keep projectName under 60 characters. Keep the summary under 180 characters in the user’s language. State assumptions only. Never report prices, costs or totals in prose. Never add material prices. Omit absent quote fields entirely. If the user only requests quantities, omit quoteTerms. Use explicit zero counts for confirmed no openings.`;

      const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: systemPrompt },
        ...historyMsgs,
        { role: "user", content: prompt },
      ];

      const sanitizeAgentPlan = (parsed: Record<string, unknown>) => {
        try {
          const plan = parseAgentPlan(parsed, prompt);
          // Model suggestions are not a source of rates. Only carry numbers from the user's own brief.
          const brief = [...historyMsgs.filter(m => m.role === "user").map(m => m.content), prompt].join(" ");
          const numbers = new Set(Array.from(brief.matchAll(/\d+(?:[.,]\d+)?/g), m => Number(m[0].replace(",", "."))));
          const terms = plan.quoteTerms;
          if (terms) {
            for (const key of ["laborRate", "laborFlatFee", "laborHours", "markupPercent", "taxPercent"] as const) {
              const value = terms[key];
              if (value != null && (!numbers.has(value) ||
                ((key === "taxPercent" || key === "markupPercent") && !/[%％]|percent|процент/i.test(brief)) ||
                ((key === "laborRate" || key === "laborFlatFee") && !/[$£€]|USD|EUR|GBP|hour|labor|labour|rate|работ|ставк|час/i.test(brief)))) {
                delete terms[key];
              }
            }
          }
          return plan;
        } catch (error) {
          // A malformed tool call must never result in a partial estimate.
          return parseAgentPlan({
            projectName: parsed.projectName,
            clarifyingQuestions: [error instanceof Error ? error.message : "Please check the dimensions."],
          });
        }
      };

      const wantsStream = (request.headers.get("Accept") ?? "").includes("text/event-stream");
      if (wantsStream) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            let closed = false;
            const emit = (event: string, data: Record<string, unknown>) => {
              if (closed) return;
              try {
                controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
              } catch {
                closed = true;
              }
            };
            const close = () => {
              if (closed) return;
              closed = true;
              try {
                controller.close();
              } catch {
                // Stream already closed by client abort.
              }
            };

            try {
              emit("stage", { id: "verify", status: "done", label: "Request verified" });
              emit("stage", { id: "parse", status: "active", label: "Parsing brief into SI units" });

              let provider = "cloudflare-workers-ai";
              let parsed: Record<string, unknown> | null = null;
              const seen = new Set<string>();

              if (env.DEEPSEEK_API_KEY) {
                try {
                  const streamed = await callDeepSeekChatStream(
                    env,
                    messages,
                    { jsonObject: true, maxTokens: 4096, planOnly: true },
                    (acc) => scanStreamHighlights(acc, seen, emit),
                  );
                  if (streamed) {
                    const candidate = extractJsonObject(streamed);
                    if (candidate) {
                      parsed = candidate;
                      provider = env.DEEPSEEK_MODEL || DEEPSEEK_DEFAULT_MODEL;
                    }
                  }
                } catch (err) {
                  console.log(
                    JSON.stringify({
                      event: "deepseek_stream_fallback_workers_ai",
                      reason: err instanceof Error ? err.message : String(err),
                    }),
                  );
                }
              }

              if (!parsed && env.AI) {
                emit("stage", { id: "parse", status: "active", label: "Re-verifying project geometry" });
                const backupRaw = await runTextModel(
                  { ...env, DEEPSEEK_API_KEY: undefined },
                  messages,
                  { type: "json_object" },
                  4096,
                  { planOnly: true, onProvider: (name) => { provider = name === TEXT_MODEL ? "cloudflare-workers-ai" : name; } },
                );
                parsed = extractJsonObject(backupRaw);
              }

              if (!parsed) {
                emit("error", {
                  ok: false,
                  error: "The AI service returned an incomplete plan. No estimate was saved. Please retry.",
                });
                return;
              }

              emit("stage", { id: "parse", status: "done", label: "Brief parsed into SI units" });
              emit("stage", { id: "validate", status: "done", label: "Constraints & openings verified" });
              emit("stage", { id: "calc", status: "active", label: "Running SI material calculators" });

              const plan = sanitizeAgentPlan(parsed);
              const execution = plan.tasks.length ? executeAgentEstimatePlan(plan, market, unitSystem) : null;
              if (execution) {
                for (const t of execution.tasks) {
                  emit("task", { room: t.room, title: t.title, headline: t.headline });
                }
              }

              const nextUsed = agentUsed + 1;
              await env.WAITLIST_KV!.put(agentKey, String(nextUsed), { expirationTtl: 90000 });
              await recordKvTelemetry(env.WAITLIST_KV, "agent_estimate_run");
              console.log(JSON.stringify({ event: "agent_estimate_ok", stream: true, provider, tasks: plan.tasks.length }));

              emit("stage", { id: "calc", status: "done", label: "Material quantities computed" });
              emit("stage", { id: "price", status: "active", label: "Matching local Price Book" });
              emit("result", {
                ok: true,
                execution,
                plan,
                freeQuota: {
                  used: nextUsed,
                  limit: AGENT_FREE_DAILY_LIMIT,
                  remaining: Math.max(0, AGENT_FREE_DAILY_LIMIT - nextUsed),
                },
              });
            } catch {
              emit("error", {
                ok: false,
                error: "Estimate unavailable. Check your dimensions or try again later.",
              });
            } finally {
              close();
            }
          },
        });

        return new Response(stream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          },
        });
      }

      try {
        let provider = "cloudflare-workers-ai";
        const raw = await runTextModel(
          env,
          messages,
          { type: "json_object" },
          4096,
          { planOnly: true, onProvider: (name) => { provider = name === TEXT_MODEL ? "cloudflare-workers-ai" : name; } },
        );
        const parsed = extractJsonObject(raw);
        if (!parsed) {
          return jsonResponse({ ok: false, error: "The AI service returned an incomplete plan. No estimate was saved. Please retry." }, 422);
        }

        const plan = sanitizeAgentPlan(parsed);
        const execution = plan.tasks.length ? executeAgentEstimatePlan(plan, market, unitSystem) : null;
        const nextUsed = agentUsed + 1;
        await env.WAITLIST_KV.put(agentKey, String(nextUsed), { expirationTtl: 90000 });
        await recordKvTelemetry(env.WAITLIST_KV, "agent_estimate_run");
        console.log(JSON.stringify({ event: "agent_estimate_ok", stream: false, provider, tasks: plan.tasks.length }));

        return jsonResponse({
          ok: true,
          execution,
          plan,
          freeQuota: {
            used: nextUsed,
            limit: AGENT_FREE_DAILY_LIMIT,
            remaining: Math.max(0, AGENT_FREE_DAILY_LIMIT - nextUsed),
          },
        });
      } catch {
        return jsonResponse(
          { ok: false, error: "Estimate unavailable. Check your dimensions or try again later." },
          502,
        );
      }
    }

    // Hosted Interactive Client Quote Page (/q/:id)
    if (url.pathname.startsWith("/q/") && request.method === "GET") {
      const qId = url.pathname.slice(3).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
      if (!qId || !env.WAITLIST_KV) {
        return new Response("Quote not found.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
      const raw = await env.WAITLIST_KV.get(`quote:${qId}`);
      if (!raw) {
        return new Response("Quote link expired or not found.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
      const record = JSON.parse(raw) as HostedQuoteRecord;
      const ua = request.headers.get("User-Agent") ?? "";
      const isPreview = url.searchParams.get("preview") === "1";
      const isBot = /bot|crawler|spider|preview|lighthouse/i.test(ua);
      if (!isPreview && !isBot) {
        const prevViews = record.viewCount ?? 0;
        const nowIso = new Date().toISOString();
        record.viewCount = prevViews + 1;
        record.firstViewedAt ??= nowIso;
        record.lastViewedAt = nowIso;
        ctx.waitUntil(
          env.WAITLIST_KV.put(`quote:${qId}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 90 }),
        );
        if (prevViews === 0 && record.notifyWebhookUrl) {
          ctx.waitUntil(
            dispatchWebhookAlert(record.notifyWebhookUrl, {
              event: "quote_viewed",
              quoteId: record.id,
              quoteNumber: record.quoteNumber,
              projectName: record.projectName,
              clientName: record.clientName,
              message: `👀 ${record.clientName} opened Quote #${record.quoteNumber} (${record.projectName}) — ${url.origin}/q/${record.id}`,
              quoteUrl: `${url.origin}/q/${record.id}`,
            }),
          );
        }
      }
      return new Response(renderHostedQuoteHtml(record), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
          "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
          "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
          "Content-Security-Policy":
            "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
        },
      });
    }

    // Hosted Quote API: POST /api/quotes
    if (url.pathname === "/api/quotes" && request.method === "POST") {
      if (!env.WAITLIST_KV) {
        return jsonResponse({ ok: false, error: "Quote hosting storage unavailable." }, 503);
      }
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: "Rate limited. Try again shortly." }, 429, {
          "Retry-After": String(rate.retryAfterSec),
        });
      }
      const body = await parseJsonRequest(request, 400 * 1024);
      if (!body.ok) return body.response;
      const d = body.data;
      const rawPhotos = Array.isArray(d.photos) ? d.photos.slice(0, 4) : [];
      const photos = rawPhotos.flatMap((p) => {
        if (!p || typeof p !== "object") return [];
        const rec = p as Record<string, unknown>;
        const dataUrl = typeof rec.dataUrl === "string" ? rec.dataUrl.trim() : "";
        if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl) || dataUrl.length > 95_000) {
          return [];
        }
        const caption = typeof rec.caption === "string" ? rec.caption.trim().slice(0, 140) : "";
        return [{ caption, dataUrl }];
      });
      const rawLines = Array.isArray(d.lines) ? d.lines.slice(0, 120) : [];
      const lines: HostedQuoteLine[] = rawLines.map((l) => {
        const rec = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
        return {
          room: typeof rec.room === "string" ? rec.room.slice(0, 48) : undefined,
          name: typeof rec.name === "string" ? rec.name.slice(0, 120) : "Material",
          quantity: Math.max(0, Number(rec.quantity) || 0),
          unitLabel: typeof rec.unitLabel === "string" ? rec.unitLabel.slice(0, 24) : "pcs",
          clientUnitPrice: Math.max(0, Number(rec.clientUnitPrice) || 0),
          clientLineTotal: Math.max(0, Number(rec.clientLineTotal) || 0),
        };
      });
      const id = randomCode(8);
      const editToken = randomCode(16);
      const safePay = isSafePublicHttpsUrl(d.paymentLinkUrl);
      const safeHook = isSafePublicHttpsUrl(d.notifyWebhookUrl);
      const record: HostedQuoteRecord = {
        id,
        editToken,
        quoteNumber: typeof d.quoteNumber === "string" && d.quoteNumber.trim() ? d.quoteNumber.trim().slice(0, 32) : `Q-${id.slice(0, 4)}`,
        projectName: typeof d.projectName === "string" ? d.projectName.slice(0, 80) : "Project Estimate",
        companyName: typeof d.companyName === "string" ? d.companyName.slice(0, 80) : "Contractor Estimate",
        companyLicense: typeof d.companyLicense === "string" ? d.companyLicense.trim().slice(0, 48) : undefined,
        companyPhone: typeof d.companyPhone === "string" ? d.companyPhone.trim().slice(0, 32) : undefined,
        companyEmail: typeof d.companyEmail === "string" ? d.companyEmail.trim().slice(0, 80) : undefined,
        clientName: typeof d.clientName === "string" ? d.clientName.slice(0, 80) : "Client",
        currencyCode: typeof d.currencyCode === "string" ? d.currencyCode.slice(0, 6) : "USD",
        currencySymbol: typeof d.currencySymbol === "string" ? d.currencySymbol.slice(0, 4) : "$",
        taxLabel: typeof d.taxLabel === "string" ? d.taxLabel.slice(0, 24) : "Tax",
        taxPercent: Math.max(0, Math.min(50, Number(d.taxPercent) || 0)),
        validDays: Math.max(1, Math.min(365, Math.round(Number(d.validDays) || 30))),
        notes: typeof d.notes === "string" ? d.notes.slice(0, 1200) : "",
        locale: typeof d.locale === "string" ? d.locale.slice(0, 10) : "en",
        lines,
        laborTotal: Math.max(0, Number(d.laborTotal) || 0),
        preTaxSubtotal: Math.max(0, Number(d.preTaxSubtotal) || 0),
        taxAmount: Math.max(0, Number(d.taxAmount) || 0),
        grandTotal: Math.max(0, Number(d.grandTotal) || 0),
        depositPercent: Math.max(0, Math.min(100, Math.round(Number(d.depositPercent) || 0))),
        paymentLinkUrl: safePay ?? undefined,
        paymentInstructions: typeof d.paymentInstructions === "string" ? d.paymentInstructions.trim().slice(0, 400) : undefined,
        notifyWebhookUrl: safeHook ?? undefined,
        viewCount: 0,
        changeOrders: [],
        clientComments: [],
        photos: photos.length > 0 ? photos : undefined,
        createdAt: new Date().toISOString(),
        status: "pending",
      };
      await env.WAITLIST_KV.put(`quote:${id}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 90 });
      await recordKvTelemetry(env.WAITLIST_KV, "quote_published");
      return jsonResponse({ ok: true, id, editToken, url: `${url.origin}/q/${id}` });
    }

    // Webhook Alert Self-Test: POST /api/quotes/test-webhook
    if (url.pathname === "/api/quotes/test-webhook" && request.method === "POST") {
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: "Rate limited." }, 429, { "Retry-After": String(rate.retryAfterSec) });
      }
      const body = await parseJsonRequest(request, 8 * 1024);
      if (!body.ok) return body.response;
      const turnstileErr = await verifyTurnstileIfConfigured(request, env, body.data.turnstileToken, "webhook_test");
      if (turnstileErr) return turnstileErr;
      const safeUrl = isSafePublicHttpsUrl(body.data.webhookUrl);
      if (!safeUrl) {
        return jsonResponse({ ok: false, error: "Webhook URL must be a valid public HTTPS endpoint." }, 400);
      }
      const sent = await dispatchWebhookAlert(safeUrl, {
        event: "webhook_test",
        quoteId: "TEST",
        quoteNumber: "Q-TEST",
        projectName: "Rookberry Webhook Test",
        clientName: "Test Client",
        message: "✅ Rookberry Quote Alerts connected! You will be notified when clients view, comment, or sign a quote.",
      });
      return jsonResponse({ ok: sent.delivered, status: sent.status ?? null });
    }

    // Hosted Quote Pipeline API: /api/quotes/:id/...
    if (url.pathname.startsWith("/api/quotes/")) {
      if (!env.WAITLIST_KV) {
        return jsonResponse({ ok: false, error: "Quote storage unavailable." }, 503);
      }
      const rest = url.pathname.slice("/api/quotes/".length);
      const coApproveMatch = /^([A-Za-z0-9_-]+)\/change-order\/([A-Za-z0-9_-]+)\/approve$/.exec(rest);
      if (coApproveMatch && request.method === "POST") {
        const rate = checkRateLimit(request);
        if (!rate.allowed) {
          return jsonResponse({ ok: false, error: "Rate limited." }, 429, { "Retry-After": String(rate.retryAfterSec) });
        }
        const qId = coApproveMatch[1]!.slice(0, 24);
        const coId = coApproveMatch[2]!.slice(0, 24);
        const raw = await env.WAITLIST_KV.get(`quote:${qId}`);
        if (!raw) return jsonResponse({ ok: false, error: "Quote not found." }, 404);
        const body = await parseJsonRequest(request, 8 * 1024);
        if (!body.ok) return body.response;
        const signerName = typeof body.data.signerName === "string" && body.data.signerName.trim().length >= 2
          ? body.data.signerName.trim().slice(0, 80)
          : "Client";
        const record = JSON.parse(raw) as HostedQuoteRecord;
        const list = record.changeOrders ?? [];
        const target = list.find((c) => c.id === coId);
        if (!target) return jsonResponse({ ok: false, error: "Change order not found." }, 404);
        if (target.status === "approved") {
          return jsonResponse({ ok: false, error: "Change order has already been approved." }, 409);
        }
        target.status = "approved";
        target.approvedAt = new Date().toISOString();
        target.signerName = signerName;
        record.changeOrders = list;
        await env.WAITLIST_KV.put(`quote:${qId}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 90 });
        await recordKvTelemetry(env.WAITLIST_KV, "change_order_approved");
        if (record.notifyWebhookUrl) {
          ctx.waitUntil(
            dispatchWebhookAlert(record.notifyWebhookUrl, {
              event: "change_order_approved",
              quoteId: record.id,
              quoteNumber: record.quoteNumber,
              projectName: record.projectName,
              clientName: signerName,
              message: `📝 Change Order "${target.title}" (${record.currencySymbol}${target.amount.toFixed(2)}) APPROVED on Quote #${record.quoteNumber} by ${signerName}`,
              quoteUrl: `${url.origin}/q/${record.id}`,
            }),
          );
        }
        return jsonResponse({ ok: true, changeOrders: record.changeOrders });
      }
      if (rest.endsWith("/approve") && !rest.includes("/change-order/") && request.method === "POST") {
        const rate = checkRateLimit(request);
        if (!rate.allowed) {
          return jsonResponse({ ok: false, error: "Rate limited." }, 429, { "Retry-After": String(rate.retryAfterSec) });
        }
        const qId = rest.slice(0, -"/approve".length).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
        const raw = qId ? await env.WAITLIST_KV.get(`quote:${qId}`) : null;
        if (!raw) return jsonResponse({ ok: false, error: "Quote not found." }, 404);
        const body = await parseJsonRequest(request, 96 * 1024);
        if (!body.ok) return body.response;
        const signerName = typeof body.data.signerName === "string" ? body.data.signerName.trim().slice(0, 100) : "";
        if (signerName.length < 2) {
          return jsonResponse({ ok: false, error: "Please provide signer name (at least 2 characters)." }, 400);
        }
        const sigRaw = typeof body.data.signatureDataUrl === "string" ? body.data.signatureDataUrl : undefined;
        const signatureDataUrl =
          sigRaw && /^data:image\/png;base64,[A-Za-z0-9+/=]{20,85000}$/.test(sigRaw) ? sigRaw : undefined;
        const record = JSON.parse(raw) as HostedQuoteRecord;
        if (record.status === "approved") {
          return jsonResponse({ ok: false, error: "Quote has already been approved." }, 409);
        }
        record.status = "approved";
        record.approval = {
          signerName,
          approvedAt: new Date().toISOString(),
          signatureDataUrl,
        };
        await env.WAITLIST_KV.put(`quote:${qId}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 90 });
        await recordKvTelemetry(env.WAITLIST_KV, "quote_approved");
        if (record.notifyWebhookUrl) {
          ctx.waitUntil(
            dispatchWebhookAlert(record.notifyWebhookUrl, {
              event: "quote_approved",
              quoteId: record.id,
              quoteNumber: record.quoteNumber,
              projectName: record.projectName,
              clientName: signerName,
              message: `✅ Quote #${record.quoteNumber} APPROVED & SIGNED by ${signerName} (${record.currencySymbol}${record.grandTotal.toFixed(2)}) — ${url.origin}/q/${record.id}`,
              quoteUrl: `${url.origin}/q/${record.id}`,
            }),
          );
        }
        return jsonResponse({ ok: true, status: record.status, approval: record.approval });
      }
      if (rest.endsWith("/comment") && request.method === "POST") {
        const rate = checkRateLimit(request);
        if (!rate.allowed) return jsonResponse({ ok: false, error: "Rate limited." }, 429);
        const qId = rest.slice(0, -"/comment".length).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
        const raw = qId ? await env.WAITLIST_KV.get(`quote:${qId}`) : null;
        if (!raw) return jsonResponse({ ok: false, error: "Quote not found." }, 404);
        const body = await parseJsonRequest(request, 12 * 1024);
        if (!body.ok) return body.response;
        const author = typeof body.data.author === "string" ? body.data.author.trim().slice(0, 80) : "";
        const text = typeof body.data.text === "string" ? body.data.text.trim().slice(0, 500) : "";
        if (author.length < 2 || text.length < 2) {
          return jsonResponse({ ok: false, error: "Name and comment note are required." }, 400);
        }
        const record = JSON.parse(raw) as HostedQuoteRecord;
        const comment: HostedQuoteComment = {
          id: randomCode(6),
          author,
          text,
          createdAt: new Date().toISOString(),
        };
        record.clientComments = [...(record.clientComments ?? []).slice(-30), comment];
        await env.WAITLIST_KV.put(`quote:${qId}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 90 });
        if (record.notifyWebhookUrl) {
          ctx.waitUntil(
            dispatchWebhookAlert(record.notifyWebhookUrl, {
              event: "quote_comment",
              quoteId: record.id,
              quoteNumber: record.quoteNumber,
              projectName: record.projectName,
              clientName: author,
              message: `💬 ${author} left a note on Quote #${record.quoteNumber}: "${text.slice(0, 160)}"`,
              quoteUrl: `${url.origin}/q/${record.id}`,
            }),
          );
        }
        return jsonResponse({ ok: true, clientComments: record.clientComments });
      }
      if (rest.endsWith("/change-order") && request.method === "POST") {
        const rate = checkRateLimit(request);
        if (!rate.allowed) {
          return jsonResponse({ ok: false, error: "Rate limited." }, 429, { "Retry-After": String(rate.retryAfterSec) });
        }
        const qId = rest.slice(0, -"/change-order".length).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
        const raw = qId ? await env.WAITLIST_KV.get(`quote:${qId}`) : null;
        if (!raw) return jsonResponse({ ok: false, error: "Quote not found." }, 404);
        const body = await parseJsonRequest(request, 12 * 1024);
        if (!body.ok) return body.response;
        const record = JSON.parse(raw) as HostedQuoteRecord;
        const suppliedToken = typeof body.data.editToken === "string" ? body.data.editToken.trim() : "";
        if (!record.editToken || !suppliedToken || !(await timingSafeStringEqual(suppliedToken, record.editToken))) {
          return jsonResponse({ ok: false, error: "Unauthorized: invalid quote edit token." }, 403);
        }
        const title = typeof body.data.title === "string" ? body.data.title.trim().slice(0, 120) : "";
        const amount = Math.round((Number(body.data.amount) || 0) * 100) / 100;
        if (title.length < 2 || !Number.isFinite(amount) || amount < -100000 || amount > 500000) {
          return jsonResponse({ ok: false, error: "Valid change order title and amount are required." }, 400);
        }
        const co: HostedChangeOrder = {
          id: randomCode(6),
          title,
          amount,
          createdAt: new Date().toISOString(),
          status: "pending",
        };
        record.changeOrders = [...(record.changeOrders ?? []).slice(-24), co];
        await env.WAITLIST_KV.put(`quote:${qId}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 90 });
        return jsonResponse({ ok: true, changeOrder: co, changeOrders: record.changeOrders });
      }
      if (request.method === "GET") {
        const qId = rest.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
        const raw = qId ? await env.WAITLIST_KV.get(`quote:${qId}`) : null;
        if (!raw) return jsonResponse({ ok: false, error: "Quote not found." }, 404);
        const record = JSON.parse(raw) as HostedQuoteRecord;
        return jsonResponse({
          ok: true,
          quote: {
            id: record.id,
            status: record.status,
            approval: record.approval,
            grandTotal: record.grandTotal,
            depositPercent: record.depositPercent ?? 0,
            viewCount: record.viewCount ?? 0,
            firstViewedAt: record.firstViewedAt,
            lastViewedAt: record.lastViewedAt,
            changeOrders: record.changeOrders ?? [],
            clientComments: record.clientComments ?? [],
          },
        });
      }
    }

    // Persistent Cloud Workspace Account API (Email + Passcode on KV, 365-day sliding TTL)
    if ((url.pathname === "/api/workspace/save" || url.pathname === "/api/workspace/load") && request.method === "POST") {
      if (!env.WAITLIST_KV) {
        return jsonResponse({ ok: false, error: "Cloud workspace storage unavailable." }, 503);
      }
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: "Too many workspace requests." }, 429, { "Retry-After": String(rate.retryAfterSec) });
      }
      const body = await parseJsonRequest(request, 550 * 1024);
      if (!body.ok) return body.response;
      const email = typeof body.data.email === "string" ? body.data.email.trim().toLowerCase() : "";
      const passcode = typeof body.data.passcode === "string" ? body.data.passcode.trim() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) {
        return jsonResponse({ ok: false, error: "Enter a valid email address." }, 400);
      }
      if (passcode.length < 6 || passcode.length > 120) {
        return jsonResponse({ ok: false, error: "Passcode must be at least 6 characters." }, 400);
      }
      const kvKey = `ws:${await sha256Hex(`ws-email:${email}`)}`;
      const legacyKvKey = `ws:${await hashIpShort(`ws-email:${email}`)}`;
      let existingKey = kvKey;
      let existingRaw = await env.WAITLIST_KV.get(kvKey);
      if (!existingRaw) {
        const legacyRaw = await env.WAITLIST_KV.get(legacyKvKey);
        if (legacyRaw) {
          existingKey = legacyKvKey;
          existingRaw = legacyRaw;
        }
      }
      interface StoredWorkspaceRecord {
        email?: string;
        salt: string;
        passcodeHash: string;
        hashScheme?: "pbkdf2-v1";
        pbkdf2Iterations?: number;
        updatedAt: string;
        backupJson: string;
      }
      const existing = existingRaw ? (JSON.parse(existingRaw) as StoredWorkspaceRecord) : null;

      const verifyWorkspacePasscode = async (rec: StoredWorkspaceRecord, candidate: string): Promise<boolean> => {
        if (rec.hashScheme === "pbkdf2-v1") {
          const derived = await derivePasscodeHash(
            candidate,
            rec.salt,
            rec.pbkdf2Iterations ?? PBKDF2_ITERATIONS,
          );
          return timingSafeStringEqual(derived, rec.passcodeHash);
        }
        const legacyHash = await hashIpShort(`${rec.salt}:${candidate}`);
        return timingSafeStringEqual(legacyHash, rec.passcodeHash);
      };

      if (url.pathname === "/api/workspace/load") {
        if (!existing) {
          return jsonResponse({ ok: false, error: "No saved cloud workspace found for this email." }, 404);
        }
        if (!(await verifyWorkspacePasscode(existing, passcode))) {
          return jsonResponse({ ok: false, error: "Incorrect passcode for this workspace." }, 401);
        }
        // Transparently upgrade legacy SHA-256 records to PBKDF2 + full SHA-256 KV key
        if (existing.hashScheme !== "pbkdf2-v1" || existingKey !== kvKey) {
          const upgradedHash = await derivePasscodeHash(passcode, existing.salt, PBKDF2_ITERATIONS);
          ctx.waitUntil(
            env.WAITLIST_KV.put(
              kvKey,
              JSON.stringify({
                salt: existing.salt,
                passcodeHash: upgradedHash,
                hashScheme: "pbkdf2-v1",
                pbkdf2Iterations: PBKDF2_ITERATIONS,
                updatedAt: existing.updatedAt,
                backupJson: existing.backupJson,
              }),
              { expirationTtl: 60 * 60 * 24 * 365 },
            ).then(() => (existingKey !== kvKey ? env.WAITLIST_KV!.delete(existingKey) : undefined)),
          );
        }
        return jsonResponse({ ok: true, updatedAt: existing.updatedAt, backupJson: existing.backupJson });
      }

      const backupJson = typeof body.data.backupJson === "string" ? body.data.backupJson : "";
      let parsedBackup: { format?: string; version?: number } | null = null;
      try {
        parsedBackup = JSON.parse(backupJson);
      } catch {
        return jsonResponse({ ok: false, error: "Invalid workspace backup JSON." }, 400);
      }
      if (!parsedBackup || parsedBackup.format !== "rookberry-backup" || parsedBackup.version !== 1) {
        return jsonResponse({ ok: false, error: "Expected rookberry-backup v1 JSON." }, 400);
      }
      if (existing && !(await verifyWorkspacePasscode(existing, passcode))) {
        return jsonResponse({ ok: false, error: "Passcode does not match existing cloud workspace." }, 401);
      }
      const salt = existing?.salt ?? randomCode(24);
      const passcodeHash = await derivePasscodeHash(passcode, salt, PBKDF2_ITERATIONS);
      const updatedAt = new Date().toISOString();
      await env.WAITLIST_KV.put(
        kvKey,
        JSON.stringify({
          salt,
          passcodeHash,
          hashScheme: "pbkdf2-v1",
          pbkdf2Iterations: PBKDF2_ITERATIONS,
          updatedAt,
          backupJson,
        }),
        { expirationTtl: 60 * 60 * 24 * 365 },
      );
      if (existing && existingKey !== kvKey) {
        await env.WAITLIST_KV.delete(existingKey);
      }
      await recordKvTelemetry(env.WAITLIST_KV, "sync_saved");
      return jsonResponse({ ok: true, updatedAt, isNewAccount: !existing });
    }

    // Cross-Device Workspace Sync API: POST /api/sync & GET /api/sync/:code
    if (url.pathname === "/api/sync" && request.method === "POST") {
      if (!env.WAITLIST_KV) {
        return jsonResponse({ ok: false, error: "Sync storage unavailable." }, 503);
      }
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: "Too many sync saves." }, 429, { "Retry-After": String(rate.retryAfterSec) });
      }
      const rawText = await readBoundedText(request, 512 * 1024);
      if (rawText === null) return jsonResponse({ ok: false, error: "Workspace payload exceeds 512 KB." }, 413);
      let parsed: { format?: string; version?: number } | null = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400);
      }
      if (!parsed || parsed.format !== "rookberry-backup" || parsed.version !== 1) {
        return jsonResponse({ ok: false, error: "Expected rookberry-backup v1 JSON." }, 400);
      }
      const code = randomCode(10);
      await env.WAITLIST_KV.put(`sync:${code}`, rawText, { expirationTtl: 60 * 60 * 24 * 7 });
      await recordKvTelemetry(env.WAITLIST_KV, "sync_saved");
      return jsonResponse({ ok: true, code, expiresInDays: 7 });
    }

    if (url.pathname.startsWith("/api/sync/") && request.method === "GET") {
      if (!env.WAITLIST_KV) {
        return jsonResponse({ ok: false, error: "Sync storage unavailable." }, 503);
      }
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: "Too many sync requests." }, 429, { "Retry-After": String(rate.retryAfterSec) });
      }
      const code = url.pathname.slice("/api/sync/".length).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
      const rawText = code ? await env.WAITLIST_KV.get(`sync:${code}`) : null;
      if (!rawText) return jsonResponse({ ok: false, error: "Sync code expired or not found." }, 404);
      return jsonResponse({ ok: true, backupJson: rawText });
    }

    // Privacy-Safe Server Funnel Telemetry: POST /api/telemetry
    if (url.pathname === "/api/telemetry" && request.method === "POST") {
      const rate = checkRateLimit(request);
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: "Rate limited." }, 429, { "Retry-After": String(rate.retryAfterSec) });
      }
      const body = await parseJsonRequest(request, 2048);
      if (!body.ok) return body.response;
      const ev = typeof body.data.event === "string" ? body.data.event.replace(/[^a-z0-9_]/gi, "").slice(0, 32) : "";
      const allowedEvents = new Set(["quote_published", "quote_approved", "pdf_exported", "sync_saved", "widget_copied", "bom_added", "room_takeoff"]);
      if (allowedEvents.has(ev)) {
        await recordKvTelemetry(env.WAITLIST_KV, ev);
      }
      return jsonResponse({ ok: true });
    }

    if (url.pathname.startsWith("/api/")) {
      return jsonResponse({ ok: false, error: "API route not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<AppEnv>;
