import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";

/**
 * Pilot mode (PRD 8.1). A worker who joined with a pilot invite code accepted the consent screen (workers.consent_at)
 * and is asked the five-question survey once, after `pilot.borang_selepas_bayaran` paid tasks. Answers keep the
 * question ids from config; no name, phone or ID number is asked (K-17).
 */
export type SurveyState = "none" | "waiting" | "due" | "done";

export interface PilotStatus {
  member: boolean;
  survey: SurveyState;
  paidTasks: number;
}

export interface SurveyAnswers {
  scale: Record<string, number>;
  open: Record<string, string>;
}

export class SurveyError extends Error {
  override name = "SurveyError";
  constructor(
    readonly code: "not_pilot" | "survey_not_due" | "survey_done" | "survey_invalid",
    message: string,
  ) {
    super(message);
  }
}

export function pilotStatus(db: Db, config: Pick<SesenConfig, "pilot">, workerId: number): PilotStatus {
  const row = db
    .prepare(
      `select coalesce(i.pilot, 0) as pilot,
         (select count(*) from tasks t where t.worker_id = w.id and t.paid_at is not null) as paid,
         exists(select 1 from survey_responses s where s.worker_id = w.id) as done
       from workers w left join invite_codes i on i.code = w.invite_code where w.id = ?`,
    )
    .get(workerId) as { pilot: number; paid: number; done: number } | undefined;
  if (!row || row.pilot !== 1) return { member: false, survey: "none", paidTasks: row?.paid ?? 0 };
  const survey: SurveyState = row.done ? "done" : row.paid >= config.pilot.borang_selepas_bayaran ? "due" : "waiting";
  return { member: true, survey, paidTasks: row.paid };
}

/** Checks the answers against the question ids in config: every scale question answered 1..max, open answers optional. */
export function validateSurvey(config: Pick<SesenConfig, "pilot">, input: SurveyAnswers): SurveyAnswers {
  const p = config.pilot;
  const scale: Record<string, number> = {};
  for (const id of p.soalan_skala) {
    const v = input.scale[id];
    if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > p.skala_maks) {
      throw new SurveyError("survey_invalid", `answer ${id} with a whole number from 1 to ${p.skala_maks}`);
    }
    scale[id] = v as number;
  }
  const extra = [...Object.keys(input.scale), ...Object.keys(input.open)].filter((k) => !p.soalan_skala.includes(k) && !p.soalan_terbuka.includes(k));
  if (extra.length) throw new SurveyError("survey_invalid", `unknown question ${extra[0]}`);
  const open: Record<string, string> = {};
  for (const id of p.soalan_terbuka) {
    const v = (input.open[id] ?? "").trim();
    if (v.length > p.teks_maks_aksara) throw new SurveyError("survey_invalid", `answer ${id} in at most ${p.teks_maks_aksara} characters`);
    if (v) open[id] = v;
  }
  return { scale, open };
}

export function submitSurvey(db: Db, config: Pick<SesenConfig, "pilot">, workerId: number, input: SurveyAnswers, at: number): PilotStatus {
  const answers = validateSurvey(config, input);
  return db.transaction(() => {
    const st = pilotStatus(db, config, workerId);
    if (!st.member) throw new SurveyError("not_pilot", "the survey is for pilot participants");
    if (st.survey === "done") throw new SurveyError("survey_done", "this survey was already answered");
    if (st.survey !== "due") throw new SurveyError("survey_not_due", `the survey opens after ${config.pilot.borang_selepas_bayaran} paid task(s)`);
    db.prepare("insert into survey_responses (worker_id, answers, created_at) values (?, ?, ?)").run(workerId, JSON.stringify(answers), at);
    logEvent(db, "pilot.survey", `worker:${workerId}`, at);
    return pilotStatus(db, config, workerId);
  })();
}
