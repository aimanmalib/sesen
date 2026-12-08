/**
 * The worker's recovery file (PRD 3.1 step 4, 5.1): the two node keys and the session of this device, as JSON the
 * worker downloads and keeps. It is made and read in the browser only; nothing here is sent to the server.
 * The file does not hold the channel's state: an open channel's balance needs this browser's data, so the wallet
 * says so and offers withdraw (closing the channel pays the balance on-chain to an address the worker controls).
 */
export const RECOVERY_FORMAT = "sesen-recovery";
export const RECOVERY_VERSION = 1;

export interface RecoveryKeys {
  fiberKey: Uint8Array;
  ckbKey: Uint8Array;
}

export interface RecoveryFile {
  format: typeof RECOVERY_FORMAT;
  version: number;
  network: string;
  nodePubkey: string;
  createdAt: string;
  fiberKey: string;
  ckbKey: string;
  session: string | null;
}

export type RecoveryError = "not_json" | "not_recovery" | "wrong_network" | "bad_key";

const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
function fromHex(s: unknown): Uint8Array | null {
  if (typeof s !== "string" || !/^[0-9a-f]{64}$/.test(s)) return null;
  return Uint8Array.from(s.match(/../g) as string[], (x) => parseInt(x, 16));
}

export function makeRecoveryFile(keys: RecoveryKeys, meta: { network: string; nodePubkey: string; session: string | null; now: Date }): RecoveryFile {
  return {
    format: RECOVERY_FORMAT,
    version: RECOVERY_VERSION,
    network: meta.network,
    nodePubkey: meta.nodePubkey,
    createdAt: meta.now.toISOString(),
    fiberKey: toHex(keys.fiberKey),
    ckbKey: toHex(keys.ckbKey),
    session: meta.session,
  };
}

export function readRecoveryFile(text: string, network: string): { keys: RecoveryKeys; file: RecoveryFile } | { error: RecoveryError } {
  let raw: Partial<RecoveryFile>;
  try {
    raw = JSON.parse(text) as Partial<RecoveryFile>;
  } catch {
    return { error: "not_json" };
  }
  if (raw?.format !== RECOVERY_FORMAT || raw.version !== RECOVERY_VERSION) return { error: "not_recovery" };
  if (raw.network !== network) return { error: "wrong_network" };
  const fiberKey = fromHex(raw.fiberKey);
  const ckbKey = fromHex(raw.ckbKey);
  if (!fiberKey || !ckbKey) return { error: "bad_key" };
  return { keys: { fiberKey, ckbKey }, file: raw as RecoveryFile };
}

export const recoveryFileName = (nodePubkey: string, now: Date) => `sesen-recovery-${nodePubkey.slice(0, 8)}-${now.toISOString().slice(0, 10)}.json`;
