import { COHORTS, type Metrics } from "./metrics.js";

const pct = (x: number | null) => (x === null ? "none" : `${(x * 100).toFixed(1)} %`);
const ms = (x: number | null) => (x === null ? "none" : `${Math.round(x)} ms`);
const num = (x: number | null, d = 2) => (x === null ? "none" : x.toFixed(d));

/** Markdown tables of computeMetrics(), ready to paste into docs/TEST-RESULTS.md and docs/research/PILOT.md. */
export function metricsMarkdown(m: Metrics): string {
  const out: string[] = [`Generated ${new Date(m.generatedAt).toISOString()} from the production database.`, ""];
  out.push("| Cohort | Workers | Paid workers | H2 n | H2 median | H2 p95 | H2 max | H3 passed | H3 paid | H3 paid share | Not passed | Lock returned | Still locked | Judgments | Items with 2+ votes | Mean agreement |");
  out.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const c of COHORTS) {
    const x = m.cohorts[c];
    const r = x.reliability;
    out.push(
      `| ${c} | ${x.workers} | ${x.workersPaid} | ${x.release.n} | ${ms(x.release.medianMs)} | ${ms(x.release.p95Ms)} | ${ms(x.release.maxMs)} | ${r.passed} | ${r.paid} | ${pct(r.paidShare)} | ${r.notPassed} | ${r.refunded} | ${r.stillLocked} | ${x.judgments} | ${x.agreement.items} | ${pct(x.agreement.mean)} |`,
    );
  }
  const p = m.pilot;
  out.push("", `Pilot: ${p.invites} pilot invite code(s), ${p.joined} joined, ${p.consented} accepted the consent screen, ${p.surveys} survey(s).`, "");
  out.push("| Survey question | n | Mean | Median | Answers 1..max |", "|---|---|---|---|---|");
  for (const [id, s] of Object.entries(p.scale)) out.push(`| ${id} | ${s.n} | ${num(s.mean)} | ${num(s.median, 1)} | ${s.counts.join(" / ")} |`);
  for (const [id, n] of Object.entries(p.openAnswers)) out.push(`| ${id} (open) | ${n} | | | |`);
  return out.join("\n") + "\n";
}
