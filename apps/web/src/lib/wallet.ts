import { readKeys, saveKeys } from "../node/keystore";
import { api, saveSession, session } from "./api";
import { makeRecoveryFile, readRecoveryFile, recoveryFileName, type RecoveryError } from "./recovery";
import type { Kind } from "./task";

/** One paid task in the wallet history; the hash is the public proof, the preimage is never listed. */
export interface Payment {
  taskId: number;
  kind: Kind;
  amount: number;
  paymentHash: string;
  lockedAt: number | null;
  decidedAt: number | null;
  paidAt: number;
}
export interface PaymentList {
  payments: Payment[];
  count: number;
  totalShannons: number;
}

export const loadPayments = () => api<PaymentList>("GET", "/api/workers/me/payments");

const BACKED_UP = "sesen.backedUp";
export function backedUp(): boolean {
  try {
    return localStorage.getItem(BACKED_UP) !== null;
  } catch {
    return false;
  }
}

/** Builds the recovery file from this device's keys and hands it to the browser as a download. */
export async function downloadRecovery(network: string): Promise<void> {
  const keys = await readKeys();
  if (!keys) throw new Error("no_keys");
  const { nodePubkey } = await api<{ nodePubkey: string }>("GET", "/api/workers/me");
  const now = new Date();
  const file = makeRecoveryFile(keys, { network, nodePubkey, session: session(), now });
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = recoveryFileName(nodePubkey, now);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  try {
    localStorage.setItem(BACKED_UP, now.toISOString());
  } catch {
    /* the reminder shows again next visit */
  }
}

/** Puts a recovery file's keys and session on this device; the page reloads so the node starts with them. */
export async function restoreRecovery(text: string, network: string): Promise<RecoveryError | null> {
  const r = readRecoveryFile(text, network);
  if ("error" in r) return r.error;
  await saveKeys(r.keys);
  if (r.file.session) saveSession(r.file.session);
  return null;
}
