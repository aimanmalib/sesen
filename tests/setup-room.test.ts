import { describe, expect, it } from "vitest";
import en from "../apps/web/src/locales/en.json";
import ms from "../apps/web/src/locales/ms.json";
import { roomKey, type Room } from "../apps/web/src/lib/room";

// The first screen of /work names why setup cannot go on (ADR 0021): every closed room maps to a sentence in both languages.
const closed: Room[] = [
  { open: false, reason: "paused", invite: "none" },
  { open: false, reason: "seed_limit_day", invite: "usable" },
  { open: false, reason: "seed_limit_ip", invite: "none" },
  { open: false, reason: "seed_limit_ip", invite: "unusable" },
];

describe("roomKey", () => {
  it("is null when there is room or the server did not answer", () => {
    expect(roomKey(null)).toBeNull();
    expect(roomKey({ open: true, reason: null, invite: "usable" })).toBeNull();
  });

  it("names a different sentence for each reason, in English and Malay", () => {
    const keys = closed.map(roomKey);
    expect(keys).toEqual(["paused", "day", "ip", "ipCode"]);
    for (const k of keys) {
      expect((en.work.room as Record<string, string>)[k as string]).toBeTruthy();
      expect((ms.work.room as Record<string, string>)[k as string]).toBeTruthy();
    }
  });
});
