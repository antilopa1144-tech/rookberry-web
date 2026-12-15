import {
  calculateLinearCutLayout,
  calculatePanelCutLayout,
  type LinearCutLayoutInput,
  type LinearCutLayoutResult,
  type PanelCutInput,
  type PanelCutResult,
} from "@kerfkit/core";
import type { CutWorkerRequest, CutWorkerResponse } from "./cut-worker";

type PendingJob = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
};

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
const pending = new Map<number, PendingJob>();

function getWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined" || workerFailed) {
    return null;
  }
  if (!workerInstance) {
    try {
      const w = new Worker(new URL("./cut-worker.ts", import.meta.url), { type: "module" });
      w.addEventListener("message", (event: MessageEvent<CutWorkerResponse>) => {
        const msg = event.data;
        const job = pending.get(msg.id);
        if (!job) return;
        pending.delete(msg.id);
        if (msg.ok) {
          job.resolve(msg.result);
        } else {
          job.reject(new Error(msg.error));
        }
      });
      w.addEventListener("error", () => {
        workerFailed = true;
        workerInstance = null;
        for (const [id, job] of pending) {
          pending.delete(id);
          job.reject(new Error("Cut worker crashed"));
        }
      });
      workerInstance = w;
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return workerInstance;
}

/**
 * Runs 2D panel nesting off the main thread in a Web Worker when available,
 * with automatic synchronous fallback for SSR or restricted environments.
 */
export async function runPanelCutAsync(input: PanelCutInput): Promise<PanelCutResult> {
  const worker = getWorker();
  if (!worker) {
    return calculatePanelCutLayout(input);
  }
  const id = nextRequestId++;
  // Plain clone strips Svelte 5 $state proxies so structuredClone succeeds cleanly.
  const payload: CutWorkerRequest = {
    id,
    kind: "panel",
    input: {
      ...input,
      parts: input.parts.map((p) => ({
        id: p.id,
        label: p.label,
        widthMm: p.widthMm,
        heightMm: p.heightMm,
        quantity: p.quantity,
        canRotate: p.canRotate,
      })),
    },
  };
  try {
    return (await new Promise<PanelCutResult>((resolve, reject) => {
      pending.set(id, {
        resolve: (v) => resolve(v as PanelCutResult),
        reject,
      });
      worker.postMessage(payload);
    })) as PanelCutResult;
  } catch {
    return calculatePanelCutLayout(input);
  }
}

/**
 * Runs 1D linear cut optimization off the main thread in a Web Worker when available,
 * with automatic synchronous fallback.
 */
export async function runLinearCutAsync(
  input: LinearCutLayoutInput,
): Promise<LinearCutLayoutResult> {
  const worker = getWorker();
  if (!worker) {
    return calculateLinearCutLayout(input);
  }
  const id = nextRequestId++;
  const payload: CutWorkerRequest = {
    id,
    kind: "linear",
    input: {
      ...input,
      parts: input.parts.map((p) => ({
        id: p.id,
        label: p.label,
        lengthMm: p.lengthMm,
        quantity: p.quantity,
      })),
    },
  };
  try {
    return (await new Promise<LinearCutLayoutResult>((resolve, reject) => {
      pending.set(id, {
        resolve: (v) => resolve(v as LinearCutLayoutResult),
        reject,
      });
      worker.postMessage(payload);
    })) as LinearCutLayoutResult;
  } catch {
    return calculateLinearCutLayout(input);
  }
}
