import { describe, expect, it } from "vitest";
import {
  createQuoteRevisionSnapshot,
  diffQuoteRevisions,
  formatMinorMoney,
  fromMinorUnits,
  toMinorUnits,
} from "../src";

describe("project-model & quote revisions", () => {
  it("converts monetary values safely in integer minor units", () => {
    expect(toMinorUnits(19.99)).toBe(1999);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30);
    expect(fromMinorUnits(1999)).toBe(19.99);
    expect(formatMinorMoney(-1250, "£")).toBe("-£12.50");
  });

  it("flags unpriced items as draft and diffs added/changed/removed lines accurately", () => {
    const rev1 = createQuoteRevisionSnapshot({
      id: "r1",
      projectId: "p1",
      revNumber: 1,
      quoteNumber: "Q-101",
      marketStandard: "us",
      currencyCode: "USD",
      grandTotal: 250,
      lines: [
        { room: "Kitchen", name: "Drywall Sheet", quantity: 10, unitLabel: "sheets", clientUnitPrice: 15, clientLineTotal: 150 },
        { room: "Kitchen", name: "Primer", quantity: 2, unitLabel: "gal", clientUnitPrice: 50, clientLineTotal: 100 },
      ],
    });
    expect(rev1.status).toBe("ready");
    expect(rev1.hasUnpricedItems).toBe(false);

    const rev2 = createQuoteRevisionSnapshot({
      id: "r2",
      projectId: "p1",
      revNumber: 2,
      quoteNumber: "Q-101",
      marketStandard: "us",
      currencyCode: "USD",
      grandTotal: 295,
      lines: [
        { room: "Kitchen", name: "Drywall Sheet", quantity: 13, unitLabel: "sheets", clientUnitPrice: 15, clientLineTotal: 195 },
        { room: "Bath", name: "Silicone Caulk", quantity: 2, unitLabel: "tubes", clientUnitPrice: 0, clientLineTotal: 0 },
      ],
    });
    expect(rev2.status).toBe("draft");
    expect(rev2.hasUnpricedItems).toBe(true);

    const diff = diffQuoteRevisions(rev1, rev2);
    expect(diff.added).toHaveLength(1);
    expect(diff.removed).toHaveLength(1);
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0]?.prevQty).toBe(10);
    expect(diff.changed[0]?.nextQty).toBe(13);
    expect(diff.grandTotalDeltaMinor).toBe(4500);
  });
});
