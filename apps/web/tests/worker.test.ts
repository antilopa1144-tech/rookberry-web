import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dispatchWebhookAlert,
  escapeHtml,
  isSafePublicHttpsUrl,
  randomCode,
  renderHostedQuoteHtml,
  type HostedQuoteRecord,
} from "../src/worker-quotes";
import {
  derivePasscodeHash,
  hashIpShort,
  mapCountryToRegion,
  PBKDF2_ITERATIONS,
  sha256Hex,
  timingSafeStringEqual,
} from "../src/worker-security";
import worker from "../worker";

afterEach(() => {
  vi.restoreAllMocks();
});

function createMockKv(seed: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(seed));
  return {
    store,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function createMockCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    pending,
    ctx: {
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext,
  };
}

describe("isSafePublicHttpsUrl", () => {
  it("accepts public HTTPS URLs", () => {
    expect(isSafePublicHttpsUrl("https://hooks.slack.com/services/T00/B00/XXX")).toBe(
      "https://hooks.slack.com/services/T00/B00/XXX",
    );
    expect(isSafePublicHttpsUrl("https://discord.com/api/webhooks/123/abc")).toBe(
      "https://discord.com/api/webhooks/123/abc",
    );
    expect(isSafePublicHttpsUrl("https://1.1.1.1/webhook")).toBe("https://1.1.1.1/webhook");
  });

  it("blocks non-HTTPS, credentials, localhost, private IPv4, CGNAT, metadata, and IPv6 special ranges", () => {
    const blocked = [
      "http://example.com/hook",
      "javascript:alert(1)",
      "https://user:pass@example.com/hook",
      "https://localhost/hook",
      "https://localhost./hook",
      "https://sub.localhost/hook",
      "https://printer.local/hook",
      "https://api.internal/hook",
      "https://127.0.0.1/hook",
      "https://127.4.5.6/hook",
      "https://2130706433/hook",
      "https://0x7f000001/hook",
      "https://0.0.0.0/hook",
      "https://10.0.0.5/hook",
      "https://100.64.0.1/hook",
      "https://100.127.255.254/hook",
      "https://169.254.169.254/latest/meta-data/",
      "https://172.16.0.1/hook",
      "https://172.31.255.255/hook",
      "https://192.168.1.1/hook",
      "https://224.0.0.1/hook",
      "https://[::1]/hook",
      "https://[::]/hook",
      "https://[::ffff:127.0.0.1]/hook",
      "https://[fc00::1]/hook",
      "https://[fd12:3456::1]/hook",
      "https://[fe80::1]/hook",
      "https://[ff02::1]/hook",
      "",
      null,
      `https://example.com/${"a".repeat(500)}`,
    ];
    for (const url of blocked) {
      expect(isSafePublicHttpsUrl(url), `expected blocked: ${String(url)}`).toBeNull();
    }
  });
});

describe("dispatchWebhookAlert", () => {
  it("uses redirect: manual and refuses to treat 3xx redirects as delivered", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 302, headers: { Location: "http://127.0.0.1/admin" } }),
    );
    const res = await dispatchWebhookAlert("https://example.com/hook", {
      event: "webhook_test",
      quoteId: "TEST",
      quoteNumber: "Q-TEST",
      projectName: "Test",
      clientName: "Client",
      message: "Test",
    });
    expect(res).toEqual({ delivered: false, status: 302 });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const init = fetchSpy.mock.calls[0]?.[1];
    expect(init?.redirect).toBe("manual");
  });
});

describe("worker-security helpers", () => {
  it("maps FR to fr locale while preserving other regional mappings", () => {
    expect(mapCountryToRegion("FR")).toEqual({
      marketStandard: "eu",
      unitSystem: "metric",
      locale: "fr",
    });
    expect(mapCountryToRegion("fr")).toEqual({
      marketStandard: "eu",
      unitSystem: "metric",
      locale: "fr",
    });
    expect(mapCountryToRegion("DE").locale).toBe("de");
    expect(mapCountryToRegion("ES").locale).toBe("es");
    expect(mapCountryToRegion("PL").locale).toBe("pl");
    expect(mapCountryToRegion("GB").locale).toBe("en-GB");
    expect(mapCountryToRegion("US").locale).toBe("en-US");
  });

  it("produces full 64-hex SHA-256 digests and PBKDF2 hashes", async () => {
    const full = await sha256Hex("ws-email:test@example.com");
    expect(full).toMatch(/^[0-9a-f]{64}$/);
    const short = await hashIpShort("192.0.2.1");
    expect(short).toMatch(/^[0-9a-f]{12}$/);

    const h1 = await derivePasscodeHash("secret-123", "salt-a", PBKDF2_ITERATIONS);
    const h2 = await derivePasscodeHash("secret-123", "salt-a", PBKDF2_ITERATIONS);
    const h3 = await derivePasscodeHash("secret-124", "salt-a", PBKDF2_ITERATIONS);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it("compares strings in constant time", async () => {
    expect(await timingSafeStringEqual("abc123", "abc123")).toBe(true);
    expect(await timingSafeStringEqual("abc123", "abc124")).toBe(false);
    expect(await timingSafeStringEqual("abc123", "abc1234")).toBe(false);
  });
});

describe("renderHostedQuoteHtml & randomCode", () => {
  it("escapes user-controlled strings and script JSON", () => {
    expect(escapeHtml(`<script>"x"&'y'`)).toBe("&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;");
    const quote: HostedQuoteRecord = {
      id: "AB12</script>",
      quoteNumber: "Q-1",
      projectName: "<img src=x onerror=alert(1)>",
      companyName: "ACME",
      clientName: "Bob",
      currencyCode: "USD",
      currencySymbol: "$",
      taxLabel: "Tax",
      taxPercent: 8,
      validDays: 30,
      notes: "",
      locale: "fr",
      lines: [{ name: "Drywall", quantity: 10, unitLabel: "sheets", clientUnitPrice: 15, clientLineTotal: 150 }],
      laborTotal: 0,
      preTaxSubtotal: 150,
      taxAmount: 12,
      grandTotal: 162,
      createdAt: "2026-12-23T00:00:00.000Z",
      status: "pending",
    };
    const html = renderHostedQuoteHtml(quote);
    expect(html).toContain('<html lang="fr">');
    expect(html).not.toContain("<img src=x onerror=alert(1)>");
    expect(html).toContain("AB12\\u003c/script>");
    expect(randomCode(10)).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/);
  });
});

describe("worker endpoints", () => {
  it("trims /api/health without leaking internal models or gateway IDs", async () => {
    const { ctx } = createMockCtx();
    const env = {
      AI: {} as Ai,
      WAITLIST_KV: createMockKv() as unknown as KVNamespace,
      AI_GATEWAY_ID: "secret-gateway-id",
      DEEPSEEK_API_KEY: "sk-test",
      TURNSTILE_SITE_KEY: "0x123",
    } as unknown as Parameters<typeof worker.fetch>[1];
    const res = await worker.fetch(new Request("https://rookberry.com/api/health"), env, ctx);
    expect(res.status).toBe(200);
    const data = (await res.json()) as Record<string, unknown>;
    expect(data.ok).toBe(true);
    expect(data.aiConfigured).toBe(true);
    expect(data).not.toHaveProperty("aiGatewayId");
    expect(data).not.toHaveProperty("aiModels");
    expect(data).not.toHaveProperty("aiProvider");
    expect(data).not.toHaveProperty("turnstileConfigured");
    expect(data).not.toHaveProperty("colo");
  });

  it("charges durable AI quota exactly once on /api/ai/plan-detect and /api/ai/agent-estimate", async () => {
    const kv = createMockKv();
    const { ctx } = createMockCtx();
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({
                  projectName: "Patio",
                  summary: "Concrete slab",
                  clarifyingQuestions: [],
                  tasks: [
                    {
                      tool: "concrete",
                      room: "Patio",
                      lengthMm: 4000,
                      widthMm: 3000,
                      thicknessMm: 100,
                      supplyMode: "bags",
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const env = {
      WAITLIST_KV: kv as unknown as KVNamespace,
      DEEPSEEK_API_KEY: "sk-test",
    } as unknown as Parameters<typeof worker.fetch>[1];

    const req = new Request("https://rookberry.com/api/ai/agent-estimate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": "198.51.100.10",
      },
      body: JSON.stringify({
        prompt: "4m by 3m concrete slab 100mm thick bags",
        marketStandard: "eu",
        unitSystem: "metric",
      }),
    });
    const res = await worker.fetch(req, env, ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty("provider");
    expect(body).not.toHaveProperty("model");

    const day = new Date().toISOString().slice(0, 10);
    expect(kv.store.get(`quota:ai:day:${day}`)).toBe("1");
    expect(kv.store.get(`quota:agent:day:${day}:${await hashIpShort("198.51.100.10")}`)).toBe("1");

    const planReq = new Request("https://rookberry.com/api/ai/plan-detect", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": "198.51.100.10",
      },
      body: JSON.stringify({
        imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
        canvasWidth: 800,
        canvasHeight: 600,
      }),
    });
    const planRes = await worker.fetch(planReq, env, ctx);
    expect(planRes.status).toBe(200);
    const planBody = (await planRes.json()) as Record<string, unknown>;
    expect(planBody.ok).toBe(true);
    expect(planBody).not.toHaveProperty("provider");
    expect(planBody).not.toHaveProperty("model");
    expect(kv.store.get(`quota:ai:day:${day}`)).toBe("2");
  });

  it("does not burn AI quota when Turnstile fails on /api/ai/agent-estimate", async () => {
    const kv = createMockKv();
    const { ctx } = createMockCtx();
    const env = {
      WAITLIST_KV: kv as unknown as KVNamespace,
      DEEPSEEK_API_KEY: "sk-test",
      TURNSTILE_SECRET_KEY: "secret",
    } as unknown as Parameters<typeof worker.fetch>[1];
    const res = await worker.fetch(
      new Request("https://rookberry.com/api/ai/agent-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.20" },
        body: JSON.stringify({ prompt: "4m by 3m slab", marketStandard: "eu", unitSystem: "metric" }),
      }),
      env,
      ctx,
    );
    expect(res.status).toBe(403);
    const day = new Date().toISOString().slice(0, 10);
    expect(kv.store.get(`quota:ai:day:${day}`)).toBeUndefined();

    // Fail closed with 403 on oversized token and on siteverify network errors
    const bigRes = await worker.fetch(
      new Request("https://rookberry.com/api/ai/agent-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.21" },
        body: JSON.stringify({
          prompt: "4m by 3m slab",
          marketStandard: "eu",
          unitSystem: "metric",
          turnstileToken: "x".repeat(2049),
        }),
      }),
      env,
      ctx,
    );
    expect(bigRes.status).toBe(403);

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("network down"));
    const errRes = await worker.fetch(
      new Request("https://rookberry.com/api/ai/agent-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.22" },
        body: JSON.stringify({
          prompt: "4m by 3m slab",
          marketStandard: "eu",
          unitSystem: "metric",
          turnstileToken: "valid-token",
        }),
      }),
      env,
      ctx,
    );
    expect(errRes.status).toBe(403);
    expect(kv.store.get(`quota:ai:day:${day}`)).toBeUndefined();

    // Reject action mismatch and hostname mismatch
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, hostname: "rookberry.com", action: "waitlist" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const wrongAction = await worker.fetch(
      new Request("https://rookberry.com/api/ai/agent-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.23" },
        body: JSON.stringify({
          prompt: "4m by 3m slab",
          marketStandard: "eu",
          unitSystem: "metric",
          turnstileToken: "valid-token",
        }),
      }),
      env,
      ctx,
    );
    expect(wrongAction.status).toBe(403);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, hostname: "evil.example", action: "ai_agent_estimate" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const wrongHost = await worker.fetch(
      new Request("https://rookberry.com/api/ai/agent-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.24" },
        body: JSON.stringify({
          prompt: "4m by 3m slab",
          marketStandard: "eu",
          unitSystem: "metric",
          turnstileToken: "valid-token",
        }),
      }),
      env,
      ctx,
    );
    expect(wrongHost.status).toBe(403);
    expect(kv.store.get(`quota:ai:day:${day}`)).toBeUndefined();
  });

  it("adds CSP and HSTS headers to /q/:id and prevents re-approving an approved quote", async () => {
    const quote: HostedQuoteRecord = {
      id: "Q1234567",
      editToken: "EDITTOKENTEST123",
      quoteNumber: "Q-100",
      projectName: "Kitchen",
      companyName: "Builder Co",
      clientName: "Alice",
      currencyCode: "USD",
      currencySymbol: "$",
      taxLabel: "Tax",
      taxPercent: 8,
      validDays: 30,
      notes: "Test",
      locale: "en",
      lines: [{ name: "Paint", quantity: 2, unitLabel: "gal", clientUnitPrice: 40, clientLineTotal: 80 }],
      laborTotal: 0,
      preTaxSubtotal: 80,
      taxAmount: 6.4,
      grandTotal: 86.4,
      createdAt: "2026-12-23T00:00:00.000Z",
      status: "pending",
      changeOrders: [{ id: "CO1", title: "Trim", amount: 50, createdAt: "2026-12-23T00:00:00.000Z", status: "pending" }],
    };
    const kv = createMockKv({ "quote:Q1234567": JSON.stringify(quote) });
    const { ctx } = createMockCtx();
    const env = { WAITLIST_KV: kv as unknown as KVNamespace } as unknown as Parameters<typeof worker.fetch>[1];

    const pageRes = await worker.fetch(new Request("https://rookberry.com/q/Q1234567?preview=1"), env, ctx);
    expect(pageRes.status).toBe(200);
    expect(pageRes.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'self'");
    expect(pageRes.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(pageRes.headers.get("Strict-Transport-Security")).toContain("max-age=31536000");

    const approve1 = await worker.fetch(
      new Request("https://rookberry.com/api/quotes/Q1234567/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.30" },
        body: JSON.stringify({ signerName: "Alice Smith" }),
      }),
      env,
      ctx,
    );
    expect(approve1.status).toBe(200);

    const approve2 = await worker.fetch(
      new Request("https://rookberry.com/api/quotes/Q1234567/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.31" },
        body: JSON.stringify({ signerName: "Eve" }),
      }),
      env,
      ctx,
    );
    expect(approve2.status).toBe(409);

    const co1 = await worker.fetch(
      new Request("https://rookberry.com/api/quotes/Q1234567/change-order/CO1/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.32" },
        body: JSON.stringify({ signerName: "Alice Smith" }),
      }),
      env,
      ctx,
    );
    expect(co1.status).toBe(200);
    const co2 = await worker.fetch(
      new Request("https://rookberry.com/api/quotes/Q1234567/change-order/CO1/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.33" },
        body: JSON.stringify({ signerName: "Eve" }),
      }),
      env,
      ctx,
    );
    expect(co2.status).toBe(409);
  });

  it("upgrades legacy SHA-256 cloud workspace accounts to PBKDF2 + full SHA-256 key and issues 10-char sync codes", async () => {
    const email = "builder@example.com";
    const legacyKey = `ws:${await hashIpShort(`ws-email:${email}`)}`;
    const newKey = `ws:${await sha256Hex(`ws-email:${email}`)}`;
    const backupJson = JSON.stringify({ format: "rookberry-backup", version: 1, projects: [] });
    const legacyPassHash = await hashIpShort(`OLDSALT12345:mypassword`);
    const kv = createMockKv({
      [legacyKey]: JSON.stringify({
        email,
        salt: "OLDSALT12345",
        passcodeHash: legacyPassHash,
        updatedAt: "2026-12-01T00:00:00.000Z",
        backupJson,
      }),
    });
    const { ctx, pending } = createMockCtx();
    const env = { WAITLIST_KV: kv as unknown as KVNamespace } as unknown as Parameters<typeof worker.fetch>[1];

    const badLoad = await worker.fetch(
      new Request("https://rookberry.com/api/workspace/load", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.40" },
        body: JSON.stringify({ email, passcode: "wrongpass" }),
      }),
      env,
      ctx,
    );
    expect(badLoad.status).toBe(401);

    const goodLoad = await worker.fetch(
      new Request("https://rookberry.com/api/workspace/load", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.41" },
        body: JSON.stringify({ email, passcode: "mypassword" }),
      }),
      env,
      ctx,
    );
    expect(goodLoad.status).toBe(200);
    await Promise.all(pending);

    expect(kv.store.get(legacyKey)).toBeUndefined();
    const upgradedRaw = kv.store.get(newKey);
    expect(upgradedRaw).toBeDefined();
    const upgraded = JSON.parse(upgradedRaw!) as Record<string, unknown>;
    expect(upgraded.hashScheme).toBe("pbkdf2-v1");
    expect(upgraded).not.toHaveProperty("email");

    const syncRes = await worker.fetch(
      new Request("https://rookberry.com/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.42" },
        body: backupJson,
      }),
      env,
      ctx,
    );
    expect(syncRes.status).toBe(200);
    const syncBody = (await syncRes.json()) as { ok: boolean; code: string };
    expect(syncBody.code).toHaveLength(10);
  });

  it("streams real SSE stage, parsed, task, and result events without leaking provider/model names", async () => {
    const kv = createMockKv();
    const { ctx } = createMockCtx();
    const enc = new TextEncoder();
    const jsonContent = JSON.stringify({
      projectName: "Patio Slab",
      summary: "4x3m concrete slab",
      clarifyingQuestions: [],
      tasks: [
        {
          tool: "concrete",
          room: "Patio",
          lengthMm: 4000,
          widthMm: 3000,
          thicknessMm: 120,
          supplyMode: "bags",
        },
      ],
      quoteTerms: { markupPercent: 15 },
    });
    const partA = JSON.stringify({ choices: [{ delta: { content: jsonContent.slice(0, 60) } }] });
    const partB = JSON.stringify({ choices: [{ finish_reason: "stop", delta: { content: jsonContent.slice(60) } }] });
    const upstream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Split across arbitrary chunk boundaries to exercise line buffering
        const raw = `data: ${partA}\n\ndata: ${partB}\n\ndata: [DONE]\n\n`;
        controller.enqueue(enc.encode(raw.slice(0, 28)));
        controller.enqueue(enc.encode(raw.slice(28, 120)));
        controller.enqueue(enc.encode(raw.slice(120)));
        controller.close();
      },
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(upstream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      }),
    );

    const env = {
      WAITLIST_KV: kv as unknown as KVNamespace,
      DEEPSEEK_API_KEY: "sk-test",
    } as unknown as Parameters<typeof worker.fetch>[1];

    const res = await worker.fetch(
      new Request("https://rookberry.com/api/ai/agent-estimate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
          "CF-Connecting-IP": "198.51.100.77",
        },
        body: JSON.stringify({
          prompt: "4m by 3m patio slab 120mm thick bags only, 15% markup",
          marketStandard: "eu",
          unitSystem: "metric",
        }),
      }),
      env,
      ctx,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    const rawSse = await res.text();
    expect(rawSse).not.toMatch(/deepseek|llama|cloudflare-workers-ai/i);
    expect(rawSse).toContain("event: stage");
    expect(rawSse).toContain("event: parsed");
    expect(rawSse).toContain("Project: Patio Slab");
    expect(rawSse).toContain("Detected trade: Concrete slab & foundation");
    expect(rawSse).toContain("event: task");
    expect(rawSse).toContain("event: result");
    expect(rawSse).not.toContain('"provider"');
    expect(rawSse).not.toContain('"model"');

    const day = new Date().toISOString().slice(0, 10);
    expect(kv.store.get(`quota:agent:day:${day}:${await hashIpShort("198.51.100.77")}`)).toBe("1");
  });
});
