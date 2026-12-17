// Exercise the actual Worker entry point with no network, API keys or shared quota.
import { describe, expect, it, vi } from "vitest";
import worker from "../../../apps/web/worker";

function harness(plan) {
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
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.12" },
      body: JSON.stringify({ prompt: "Estimate my project", marketStandard: "us", unitSystem: "metric", ...overrides }),
    }), env, { waitUntil() {} });
    return { status: res.status, ...await res.json() };
  }
  return { request, run, env };
}

describe("Worker estimating agent", () => {
  const slab = { tool: "concrete", lengthMm: 3100, widthMm: 2000, thicknessMm: 100 };
  it("returns core math and respects the daily preview cap even with a client Pro flag", async () => {
    const { request, run } = harness({
      tasks: [slab], quoteTerms: { taxPercent: 8, laborHours: 18, laborRate: 75, markupPercent: 15 },
      grandTotal: 1, clientName: "Ivan",
    });
    for (const remaining of [2, 1, 0]) {
      const data = await request({ prompt: "Slab 3.1 x 2 m, 10 cm thick, 18 hours at $75, 15% markup and 8% tax." });
      expect(data).toMatchObject({
        status: 200, provider: "cloudflare-workers-ai", freeQuota: { remaining },
        execution: { quote: { input: { taxPercent: 8, markupPercent: 15 }, laborTotal: 1350 } },
      });
      expect(data.execution.quote.grandTotal).toBe(1350);
    }
    expect(await request({ pro: true })).toMatchObject({ status: 429, quotaExceeded: true });
    expect(run).toHaveBeenCalledTimes(3);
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
