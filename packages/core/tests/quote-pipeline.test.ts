import { describe, expect, it } from "vitest";
import {
  computeDepositBreakdown,
  isSafeHttpsWebhookUrl,
  isSafePaymentUrl,
} from "../src/engine/quote-pipeline";

describe("Quote Pipeline 2.0 helpers", () => {
  it("computes adjusted totals with approved vs pending change orders and 30% deposit schedule", () => {
    const res = computeDepositBreakdown(
      4000,
      [
        { id: "co1", title: "Extra recessed lights", amount: 500, status: "approved" },
        { id: "co2", title: "Upgraded baseboard", amount: 300, status: "pending" },
      ],
      30,
    );

    expect(res.baseGrandTotal).toBe(4000);
    expect(res.approvedChangeOrdersTotal).toBe(500);
    expect(res.pendingChangeOrdersTotal).toBe(300);
    expect(res.adjustedGrandTotal).toBe(4500);
    expect(res.depositDue).toBe(1350);
    expect(res.balanceDue).toBe(3150);
  });

  it("enforces HTTPS payment URLs and blocks private/loopback webhook SSRF targets", () => {
    expect(isSafePaymentUrl("https://buy.stripe.com/test_123")).toBe("https://buy.stripe.com/test_123");
    expect(isSafePaymentUrl("javascript:alert(1)")).toBeNull();
    expect(isSafePaymentUrl("http://example.com/pay")).toBeNull();

    expect(isSafeHttpsWebhookUrl("https://hooks.slack.com/services/T00/B00/XXX")).toBe(
      "https://hooks.slack.com/services/T00/B00/XXX",
    );
    expect(isSafeHttpsWebhookUrl("https://localhost:3000/hook")).toBeNull();
    expect(isSafeHttpsWebhookUrl("https://127.0.0.1/hook")).toBeNull();
    expect(isSafeHttpsWebhookUrl("https://192.168.1.10/hook")).toBeNull();
    expect(isSafeHttpsWebhookUrl("https://169.254.169.254/latest")).toBeNull();
  });
});
