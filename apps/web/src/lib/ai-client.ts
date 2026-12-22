import type { AgentEstimatePlan, AgentExecutionResult, MarketStandard, PlanScaleCalibration, PlanTrace, RoomProjectInput, UnitSystem } from "@kerfkit/core";
import { getTurnstileToken, type TurnstileAction } from "./turnstile";

export interface AiRoomParseResponse {
  ok: true;
  model: string;
  parsed: Partial<RoomProjectInput>;
  summary: string;
}

export interface AiExtractedPart {
  label: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  edgeBanding: "none" | "two_long" | "all_four";
  canRotate: boolean;
}

export interface AiCutListResponse {
  ok: true;
  model: string;
  parts: AiExtractedPart[];
  notes: string;
}

export interface AiSanitySuggestion {
  title: string;
  reason: string;
  suggestedName: string;
  quantity: number;
  unitLabel: string;
  estimatedUnitPrice: number;
}

export interface AiSanityCheckResponse {
  ok: true;
  model: string;
  summary: string;
  missingItems: AiSanitySuggestion[];
}

export interface AiScannedPriceItem {
  name: string;
  unitPrice: number;
  unitLabel: string;
  quantity: number;
}

export interface AiPriceScanResponse {
  ok: true;
  model: string;
  supplier?: string;
  items: AiScannedPriceItem[];
  notes: string;
}

async function postAiJson<T>(
  url: string,
  payload: Record<string, unknown>,
  timeoutMs = 45000,
  action: TurnstileAction,
): Promise<T> {
  const turnstileToken = await getTurnstileToken(action);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, turnstileToken }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `Request failed (HTTP ${res.status})`);
    }
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("AI request timed out. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function parseRoomNotesWithAi(params: {
  text?: string;
  imageDataUrl?: string;
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
}): Promise<AiRoomParseResponse> {
  return postAiJson<AiRoomParseResponse>(
    "/api/ai/room-parse",
    params,
    params.imageDataUrl ? 55000 : 35000,
    "ai_room_parse",
  );
}

export async function transcribeAudioBlobWithAi(blob: Blob): Promise<{ ok: true; text: string; model: string }> {
  const base64 = await blobToBase64(blob);
  return postAiJson<{ ok: true; text: string; model: string }>(
    "/api/ai/transcribe",
    { audioBase64: base64, mimeType: blob.type || "audio/webm" },
    45000,
    "ai_transcribe",
  );
}

export function extractCutListWithAi(params: {
  text?: string;
  imageDataUrl?: string;
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
}): Promise<AiCutListResponse> {
  return postAiJson<AiCutListResponse>("/api/ai/cut-list", params, 55000, "ai_cut_list");
}

export function draftQuoteScopeWithAi(params: {
  projectName: string;
  clientName?: string;
  marketStandard: MarketStandard;
  currencySymbol: string;
  validDays: number;
  laborTotal: number;
  grandTotal: number;
  lines: Array<{ name: string; quantity: number; unitLabel: string; total: number }>;
}): Promise<{ ok: true; scope: string; model: string }> {
  return postAiJson<{ ok: true; scope: string; model: string }>(
    "/api/ai/quote-scope",
    params,
    35000,
    "ai_quote_scope",
  );
}

export function runBomSanityCheckWithAi(params: {
  projectName: string;
  marketStandard: MarketStandard;
  items: Array<{ name: string; quantity: number; unitLabel: string; sourceTool: string }>;
}): Promise<AiSanityCheckResponse> {
  return postAiJson<AiSanityCheckResponse>(
    "/api/ai/sanity-check",
    params,
    35000,
    "ai_sanity_check",
  );
}

export function scanSupplierPricesWithAi(params: {
  text?: string;
  imageDataUrl?: string;
  marketStandard: MarketStandard;
  currencySymbol: string;
}): Promise<AiPriceScanResponse> {
  return postAiJson<AiPriceScanResponse>(
    "/api/ai/price-scan",
    params,
    55000,
    "ai_price_scan",
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("Could not read audio recording."));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error("Failed to read audio recording."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Downscales and JPEG-compresses any phone photo or screenshot in the browser
 * so Vision AI requests stay fast (~150-350 KB) even over jobsite cellular.
 */
export async function compressImageToDataUrl(file: File, maxDimension = 1400, quality = 0.82): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Unsupported image format. Please use JPG, PNG, or WebP."));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas image processing unavailable.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Downscales a contractor company logo into a compact PNG (preserving transparency)
 * suitable for IndexedDB storage, .rookberry.json backups, and pdf-lib embedding.
 */
export async function compressLogoToPngDataUrl(file: File, maxDimension = 260): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Unsupported image format. Please use PNG, JPG, or WebP."));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas image processing unavailable.");
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface AiPlanDetectResponse {
  ok: true;
  provider: string;
  calibration: PlanScaleCalibration | null;
  traces: PlanTrace[];
  summary: string;
}

export async function detectPlanWithAi(params: {
  imageDataUrl: string;
  canvasWidth: number;
  canvasHeight: number;
  marketStandard: MarketStandard;
  candidateRooms?: Array<{ id: string; bounds: { minX: number; minY: number; maxX: number; maxY: number } }>;
}): Promise<AiPlanDetectResponse> {
  const turnstileToken = await getTurnstileToken("ai_plan_detect");
  const res = await fetch("/api/ai/plan-detect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...params, turnstileToken }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    provider?: string;
    calibration?: PlanScaleCalibration | null;
    traces?: PlanTrace[];
    summary?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error ?? "AI blueprint detection failed.");
  }
  return {
    ok: true,
    provider: data.provider ?? "ai",
    calibration: data.calibration ?? null,
    traces: Array.isArray(data.traces) ? data.traces : [],
    summary: data.summary ?? "Blueprint analyzed",
  };
}

export class AgentQuotaError extends Error {}

export interface AiAgentEstimateResponse {
  ok: true;
  provider: string;
  plan: AgentEstimatePlan;
  execution: AgentExecutionResult | null;
  freeQuota: { used: number; limit: number; remaining: number };
}

export async function runEstimatingAgentWithAi(params: {
  prompt: string;
  marketStandard: MarketStandard;
  unitSystem: UnitSystem;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<AiAgentEstimateResponse> {
  const turnstileToken = await getTurnstileToken("ai_agent_estimate");
  const res = await fetch("/api/ai/agent-estimate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...params, turnstileToken }),
  });
  if (!res.headers.get("content-type")?.includes("application/json")) {
    throw new Error("The agent requires an online connection to the estimating service.");
  }
  const data = (await res.json()) as {
    execution?: AgentExecutionResult | null;
    ok?: boolean;
    provider?: string;
    plan?: AgentEstimatePlan;
    freeQuota?: { used: number; limit: number; remaining: number };
    error?: string;
  };
  if (res.status === 429 && data.freeQuota?.remaining === 0) throw new AgentQuotaError(data.error);
  if (!res.ok || !data.ok || !data.plan || !data.freeQuota ||
      (!!data.plan.tasks.length !== !!data.execution) ||
      (data.execution && (data.execution.marketStandard !== params.marketStandard || data.execution.unitSystem !== params.unitSystem))) {
    throw new Error(data.error ?? "AI Estimating Agent request failed.");
  }
  return {
    ok: true,
    provider: data.provider ?? "AI",
    execution: data.execution ?? null,
    plan: data.plan,
    freeQuota: data.freeQuota,
  };
}
