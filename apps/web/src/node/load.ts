import type { WorkerNode } from "./types";

let node: Promise<WorkerNode> | null = null;

/** The node code (WASM, several MB) loads only on the worker page, and one node runs per page. */
export function loadWorkerNode(): Promise<WorkerNode> {
  // A failed load is forgotten, so "Try again" loads the node again instead of getting the old failure back.
  node ??= import("@sesen/worker-node")
    .then((m) => m.createWorkerNode())
    .catch((e: unknown) => {
      node = null;
      throw e;
    });
  return node;
}

/** The in-browser node needs cross-origin isolation (SharedArrayBuffer) and IndexedDB (PRD K-12). */
export function nodeSupported(): boolean {
  return globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer === "function" && typeof indexedDB === "object";
}
