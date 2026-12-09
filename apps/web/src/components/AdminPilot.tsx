import type { AdminStatus } from "../lib/admin";
import { useT } from "../lib/i18n";

/** Pilot block of /admin (PRD 8.1): who joined with a pilot code, consented, was paid and answered the survey. */
export function AdminPilot({ pilot }: { pilot: AdminStatus["pilot"] }) {
  const { t } = useT();
  const c = pilot.cohort;
  const rows: [string, string][] = [
    [t("admin.pilot.joined"), t("admin.pilot.joinedValue", { joined: pilot.joined, consented: pilot.consented })],
    [t("admin.pilot.paid"), t("admin.pilot.paidValue", { workers: c.workersPaid, tasks: c.reliability.paid })],
    [t("admin.pilot.judgments"), String(c.judgments)],
    [t("admin.pilot.surveys"), String(pilot.surveys)],
    [t("admin.pilot.release"), c.release.medianMs === null ? t("admin.pilot.none") : t("admin.pilot.releaseValue", { ms: Math.round(c.release.medianMs), n: c.release.n })],
  ];
  return (
    <div className="admin-block">
      <h2>{t("admin.pilot.title")}</h2>
      <p className="small quiet">{t("admin.pilot.lead")}</p>
      <dl className="admin-facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="mono">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
