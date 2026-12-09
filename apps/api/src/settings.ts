import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";

/**
 * Run-time switches the admin screen sets (PRD 3.2 Admin, 6.3). The config file gives the starting value; the
 * admin screen can pause on top of it. A paused platform sends no new seeds and locks no new tasks.
 */
const PAUSE_KEY = "jeda";

export function pauseSwitch(db: Db): boolean {
  const row = db.prepare("select value from settings where key = ?").get(PAUSE_KEY) as { value: string } | undefined;
  return row?.value === "1";
}

export function setPauseSwitch(db: Db, paused: boolean, at: number): void {
  db.prepare("insert into settings (key, value, updated_at) values (?, ?, ?) on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at").run(
    PAUSE_KEY,
    paused ? "1" : "0",
    at,
  );
}

/** Paused when the config file says so or the admin switch is on. */
export function isPaused(db: Db, config: Pick<SesenConfig, "jeda">): boolean {
  return config.jeda || pauseSwitch(db);
}
