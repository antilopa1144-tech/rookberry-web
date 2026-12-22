// Exercise the actual Worker entry point with no network, API keys or shared quota.
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../../../apps/web/worker";

let nextClient = 0;
function harness(plan) {
  const client = "192.0.2." + ++nextClient;
  const store = new Map();
  const run = vi.fn(async () => ({ response: JSON.stringify(plan) }));
  const kv = {
    get: async key => store.get(key) ?? null,
    put: async (key, value) => { store.set(key, value); },
  };
  const env = { AI: { run }, WAITLIST_KV: kv };
  async function request(overrides = {}) {
    const res = await worker.fetch(new Request("http://localhost/api/ai/agent-estimate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": client },
      body: JSON.stringify({ prompt: "Estimate my project", marketStandard: "us", unitSystem: "metric", ...overrides }),
    }), env, { waitUntil() {} });
    return { status: res.status, ...await res.json() };
  }
  return { request, run, env };
}

describe("Worker estimating agent", () => {
  const slab = { tool: "concrete", lengthMm: 3100, widthMm: 2000, thicknessMm: 100 };
  afterEach(() => vi.unstubAllGlobals());

  it("requests compact JSON and uses only complete DeepSeek responses", async () => {
    const { request, env, run } = harness({ tasks: [slab] });
    env.DEEPSEEK_API_KEY = "test-only";
    const fetchMock = vi.fn(async () => Response.json({ choices: [{
      finish_reason: "stop", message: { content: JSON.stringify({ tasks: [slab] }) },
    }] }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await request();
    expect(res).toMatchObject({ status: 200 });
    expect(res).not.toHaveProperty("provider");
    expect(res).not.toHaveProperty("model");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      thinking: { type: "disabled" }, max_tokens: 4096, response_format: { type: "json_object" },
    });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([["length", '{"tasks":[]}'], ["stop", '{"tasks":['], ["stop", "   "]])(
    "falls back once for broken JSON and charges one run (%s, %s)", async (finish_reason, content) => {
      const { request, env, run } = harness({ tasks: [slab] });
      env.DEEPSEEK_API_KEY = "test-only";
      vi.stubGlobal("fetch", async () => Response.json({ choices: [{ finish_reason, message: { content } }] }));
      const res = await request();
      expect(res).toMatchObject({
        status: 200, freeQuota: { used: 1 }, plan: { tasks: [slab] },
      });
      expect(res).not.toHaveProperty("provider");
      expect(res).not.toHaveProperty("model");
      expect(run).toHaveBeenCalledTimes(1);
    },
  );

  it("returns core math and respects the daily preview cap even with a client Pro flag", async () => {
    const { request, run } = harness({
      tasks: [slab], quoteTerms: { taxPercent: 8, laborHours: 18, laborRate: 75, markupPercent: 15 },
      grandTotal: 1, clientName: "Ivan",
    });
    for (const remaining of [2, 1, 0]) {
      const data = await request({ prompt: "Slab 3.1 x 2 m, 10 cm thick, 18 hours at $75, 15% markup and 8% tax." });
      expect(data).toMatchObject({
        status: 200, freeQuota: { remaining },
        execution: { quote: { input: { taxPercent: 8, markupPercent: 15 }, laborTotal: 1350 } },
      });
      expect(data).not.toHaveProperty("provider");
      expect(data).not.toHaveProperty("model");
      expect(data.execution.quote.grandTotal).toBe(1350);
    }
    expect(await request({ pro: true })).toMatchObject({ status: 429, quotaExceeded: true });
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("does not mistake the perimeter for one side of a drywall room", async () => {
    const wall = { tool: "drywall", roomLengthMm: 11200, roomWidthMm: 3200, wallHeightMm: 2600,
      boardType: "moisture", doorCount: 0, windowCount: 0 };
    const ceiling = { tool: "paint", ceilingOnly: true, roomLengthMm: 2400, roomWidthMm: 3200, wallHeightMm: 2600 };
    for (const [tasks, prompt] of [
      [[wall, ceiling], "Use the room from earlier"],
      [[wall], "Ванная 2,4 × 3,2 м, листы 600 × 600 мм"],
      [[{ ...wall, roomLengthMm: 3200, roomWidthMm: 11200 }], "2.4 m by 3.2 m"],
    ]) {
      const data = await harness({ tasks }).request({ prompt });
      expect(data.execution).toBeNull();
      expect(data.plan.clarifyingQuestions[0]).toMatch(/периметр|perimeter/i);
    }
    const data = await harness({ tasks: [{ ...wall, roomLengthMm: 2400 }, ceiling] }).request({ prompt: "2.4 × 3.2 m" });
    expect(data.execution.tasks[0]).toMatchObject({ headline: "11 sheets", subMetric: expect.stringContaining("29.12") });
  });

  it("discards invented quote terms and any model-provided material costs", async () => {
    const { request } = harness({ tasks: [slab], prices: [99], quoteTerms: {
      laborRate: 85, laborHours: 24, markupPercent: 15, taxPercent: 8.25,
    } });
    const data = await request({ prompt: "Slab 3.1 x 2 m, 10 cm thick" });
    expect(data.execution.quote.grandTotal).toBe(0);
    expect(data.execution.combinedItems.every(i => !i.priceEntered && i.unitPrice === 0)).toBe(true);
  });

  it("asks before pricing any part of an incomplete or unsupported job", async () => {
    for (const task of [{ tool: "fence", totalLengthMm: 10000 }, { tool: "unknown" }]) {
      const { request } = harness({ tasks: [slab, task] });
      const data = await request();
      expect(data).toMatchObject({ status: 200, execution: null, plan: { tasks: [] } });
      expect(data.plan.clarifyingQuestions).toHaveLength(1);
    }
  });

  it("counts each agent request once against the shared 24-request limit", async () => {
    const { request, run } = harness({ tasks: [slab] });
    for (let i = 0; i < 24; i++) expect((await request({ prompt: "" })).status).toBe(400);
    expect((await request({ prompt: "" })).status).toBe(429);
    expect(run).not.toHaveBeenCalled();
  });

  it("does not invoke the model on invalid requests or missing quota storage", async () => {
    const { request, env, run } = harness({ tasks: [slab] });
    for (const bad of [{ prompt: " " }, { unitSystem: "feet" }, { marketStandard: "x" }, { prompt: "x".repeat(3001) }]) {
      expect((await request(bad)).status).toBe(400);
    }
    env.WAITLIST_KV = undefined;
    expect((await request()).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });
});
