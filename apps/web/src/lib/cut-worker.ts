import {
  calculateLinearCutLayout,
  calculatePanelCutLayout,
  type LinearCutLayoutInput,
  type LinearCutLayoutResult,
  type PanelCutInput,
  type PanelCutResult,
} from "@kerfkit/core";

export type CutWorkerRequest =
  | { id: number; kind: "panel"; input: PanelCutInput }
  | { id: number; kind: "linear"; input: LinearCutLayoutInput };

export type CutWorkerResponse =
  | { id: number; kind: "panel"; ok: true; result: PanelCutResult }
  | { id: number; kind: "linear"; ok: true; result: LinearCutLayoutResult }
  | { id: number; kind: "panel" | "linear"; ok: false; error: string };

self.addEventListener("message", (event: MessageEvent<CutWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.kind === "panel") {
      const result = calculatePanelCutLayout(msg.input);
      const reply: CutWorkerResponse = { id: msg.id, kind: "panel", ok: true, result };
      self.postMessage(reply);
      return;
    }

    const result = calculateLinearCutLayout(msg.input);
    const reply: CutWorkerResponse = { id: msg.id, kind: "linear", ok: true, result };
    self.postMessage(reply);
  } catch (err) {
    const reply: CutWorkerResponse = {
      id: msg.id,
      kind: msg.kind,
      ok: false,
      error: err instanceof Error ? err.message : "Cut calculation failed",
    };
    self.postMessage(reply);
  }
});
