import { api } from "./api";

/** What the server says about setting up one more worker from this network now (GET /api/setup/room, ADR 0021). */
export interface Room {
  open: boolean;
  reason: "paused" | "seed_limit_day" | "seed_limit_ip" | null;
  invite: "none" | "usable" | "unusable";
}

/** Asks before the worker types a name or answers the quiz; a failed request lets setup go on (the server checks again). */
export async function askRoom(invite: string): Promise<Room | null> {
  const q = invite.trim() ? `?invite=${encodeURIComponent(invite.trim().slice(0, 32))}` : "";
  try {
    return await api<Room>("GET", `/api/setup/room${q}`);
  } catch {
    return null;
  }
}

/** The locale key under work.room for a closed room, or null when there is room. */
export function roomKey(room: Room | null): string | null {
  if (!room || room.open) return null;
  if (room.reason === "paused") return "paused";
  if (room.reason === "seed_limit_day") return "day";
  return room.invite === "unusable" ? "ipCode" : "ip";
}
