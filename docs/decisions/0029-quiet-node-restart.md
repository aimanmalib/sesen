# 0029. Restart Sesen's node at a quiet hour, never under a task

Date: 2026-12-17. Status: accepted.

## Why

On 16 December Sesen's node filled its memory limit after 8 days and dropped every peer while it still answered RPC
(TEST-RESULTS, 2026-12-16). The watch added then (`scripts/node-watch.sh`, every 10 minutes) restarts the node at
`pantau.nod_mula_semula_peratus` memory. Two gaps were left: that restart did not look at tasks, so it could cut a
worker's payment in the middle of a task, and the 10-minute log showed the node's memory rising for hours after each
restart, so the restart would come at whatever hour the limit was reached.

## Decision

- `scripts/node-watch.sh --quiet-restart` runs once a day at 22:20 UTC (06:20 in Malaysia, before the 22:37 UTC daily
  check). It counts the tasks still in progress (`requested`, `locked`, `submitted`) in the app's database, read only.
  None: it restarts the node and waits up to `pantau.nod_rakan_had_s` for a peer. Some: it checks again
  `pantau.nod_senyap_cuba` times, `pantau.nod_senyap_jarak_s` apart, then skips until the next day and exits 0.
- The 10-minute watch also counts tasks before a memory restart; with tasks in progress it alerts and tries again on
  the next check. A node that does not answer, or has had no peers in two checks, is restarted at once: it cannot
  finish a payment in that state anyway.
- When the tasks cannot be counted, neither path restarts for memory; both alert.
- Both runs hold the same lock file, so they never restart the node at the same moment.

## How to undo

Remove the cron line tagged `SESEN-NOD-SENYAP` and revert `scripts/node-watch.sh`; the 10-minute watch keeps working
with the earlier rules.
