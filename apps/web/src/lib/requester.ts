import { ApiError } from "./api";

/**
 * The requester workspace in the browser (PRD 3.2). The secret link is `/request#rq_…`: the token sits in the URL
 * fragment, which browsers never send to a server, and this browser keeps a copy in localStorage.
 */
const KEY = "sesen.requester";

export function requesterToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveRequesterToken(token: string): void {
  try {
    localStorage.setItem(KEY, token);
  } catch {
    /* private mode: the workspace opens from its link only */
  }
}

export function forgetRequesterToken(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing saved */
  }
}

/** A token in the page's fragment (a secret link just opened); null when there is none. */
export function tokenFromHash(hash: string): string | null {
  const m = /^#(rq_[A-Za-z0-9_-]{20,})$/.exec(hash);
  return m?.[1] ?? null;
}

export const secretLink = (origin: string, token: string) => `${origin}/request#${token}`;

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<Response> {
  const token = requesterToken();
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(path, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ApiError(res.status, typeof data.error === "string" ? data.error : "unknown", data);
  }
  return res;
}

export const rq = async <T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> => (await (await call(method, path, body)).json()) as T;

export type Kind = "T1" | "T2" | "T3";
export type RowFormat = "lines" | "csv";

/** One batch on the board, as the API sends it (fields this page reads). Amounts in shannons. */
export interface Board {
  id: number;
  name: string;
  kind: Kind;
  status: "draft" | "running" | "paused" | "ended";
  pay: number;
  redundancy: number;
  /** Judgments asked for (items × redundancy) and done in passed tasks. */
  wanted: number;
  done: number;
  passRate: number | null;
  agreement: number | null;
  spent: number;
  locked: number;
}

export interface Limits {
  payMinCkb: number;
  payMaxCkb: number;
  payDefaultCkb: number;
  redundancyMax: number;
  redundancyDefault: number;
  /** Workers per item that «Load sample sentences» sets. */
  sampleRedundancy: number;
  itemsMax: number;
  charsMax: number;
  feePercent: number;
  taskSize: number;
  demoCreditCkb: number;
  invoiceMinCkb: number;
  invoiceMaxCkb: number;
  withdrawMinCkb: number;
}

export interface Workspace {
  name: string;
  balance: number;
  /** Shannons that can go back out to the requester's own Fiber node (Fiber money in, not yet spent or withdrawn). */
  withdrawable: number;
  batches: Board[];
  /** `samples`: the template's own sentences as pasted lines, for «Load sample sentences». */
  templates: { id: string; kind: Kind; columns: string[]; gold: number; samples: string[] }[];
  /** Task kind the batch form opens on when this browser has passed no practice quiz (config peminta.templat_lalai). */
  defaultKind?: string;
  limits: Limits;
  fiber: boolean;
}

export interface Preview {
  items: number;
  redundancy: number;
  tasks: number;
  pay: number;
  fee: number;
  total: number;
  problems: { line: number; problem: string }[];
  problemCount: number;
}

export interface FundingInvoice {
  paymentHash: string;
  invoice: string;
  amount: number;
  status: "open" | "paid" | "closed";
  expiresAt: number;
}

export interface Withdrawal {
  id: number;
  paymentHash: string;
  amount: number;
  status: "pending" | "paid" | "failed";
}

/** One row of the on-screen results table. `scripted` marks a vote from the scripted live check (never in the export). */
export interface ItemResult {
  itemId: number;
  content: unknown;
  votes: { worker: number; value: unknown; scripted: boolean }[];
  majority: unknown;
  agreement: number | null;
}

/** The worker link a requester shares: a worker who opens it gets this batch's tasks first (`kind` picks the task type). */
export const batchLink = (origin: string, b: { id: number; kind: Kind }) => `${origin}/work?batch=${b.id}&kind=${b.kind}`;

export interface BatchDraft {
  name: string;
  template: string;
  format: RowFormat;
  text: string;
  payCkb: number;
  redundancy: number;
}

/** Downloads a batch export (the request carries the workspace token, so it is fetched, then saved as a file). */
export async function downloadExport(batchId: number, format: "jsonl" | "csv"): Promise<void> {
  const res = await call("GET", `/api/requester/batches/${batchId}/export?format=${format}`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `sesen-batch-${batchId}.${format}`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Shannons as a CKB number for display. */
export const toCkb = (shannons: number) => shannons / 1e8;
