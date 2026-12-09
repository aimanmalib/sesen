/**
 * Calls to the admin API under /admin/api. The browser already holds the basic auth credentials it was asked for
 * when /admin opened, so these requests carry no Authorization header of their own (a worker's bearer token would
 * replace the browser's credentials).
 */
export interface AdminStatus {
  node: { reachable: boolean; info: { version: string; channelCount: number; peersCount: number } | null };
  seedWallet: { balance: string | null };
  channels: { ready: number; total: number };
  seeds: { lastDay: number; limit: number };
  pause: { config: boolean; switch: boolean; paused: boolean };
  config: Record<string, unknown>;
  workers: { id: number; pseudonym: string; createdAt: number; guest: number; invite: string; pilot: number; consentAt: number | null; survey: number; paid: number; notPaid: number; skills: string | null }[];
  invites: { code: string; label: string; usesLeft: number; pilot: boolean; createdAt: number }[];
  /** Pilot summary (PRD 8.1); the full H2-H4 tables come from scripts/pilot-metrics.sh. */
  pilot: {
    invites: number;
    joined: number;
    consented: number;
    surveys: number;
    cohort: { workersPaid: number; judgments: number; release: { n: number; medianMs: number | null }; reliability: { paid: number } };
  };
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/admin/api/${path}`, {
    method,
    credentials: "same-origin",
    ...(body !== undefined ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

export const adminStatus = () => call<AdminStatus>("GET", "status");
export const setPause = (paused: boolean) => call<{ switch: boolean; paused: boolean }>("POST", "pause", { paused });
export const newInvite = (uses: number, label: string, pilot: boolean) => call<{ code: string }>("POST", "invites", { uses, label, pilot });
