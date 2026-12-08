import type { WorkerNode } from "./types";

let node: Promise<WorkerNode> | null = null;

/** The node code (WASM, several MB) loads only on the worker page, and one node runs per page. */
export function loadWorkerNode(): Promise<WorkerNode> {
  node ??= import("@sesen/worker-node").then((m) => m.createWorkerNode());
  return node;
}

/** The in-browser node needs cross-origin isolation (SharedArrayBuffer) and IndexedDB (PRD K-12). */
export function nodeSupported(): boolean {
  return globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer === "function" && typeof indexedDB === "object";
}
