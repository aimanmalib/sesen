import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { useT } from "../lib/i18n";

interface Text {
  ms: string;
  en: string;
}
interface Question extends Text {
  id: string;
  pilihan: Text[];
}
interface Result {
  correct: number;
  required: number;
  passed: boolean;
}

/** Eligibility quiz (PRD 3.1 step 2): Malay questions with an English gloss, graded by the API. Runs beside the setup. */
export function EligibilityQuiz({
  alreadyPassed,
  canSend,
  total,
  need,
  onPassed,
}: {
  alreadyPassed: boolean;
  /** False until the worker is registered (the node has started); answers can be chosen before that. */
  canSend: boolean;
  total: number;
  need: number;
  /** Called once the API reports a pass, so paid tasks can open. */
  onPassed?: () => void;
}) {
  const { t } = useT();
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<Result | null>(alreadyPassed ? { correct: total, required: need, passed: true } : null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (alreadyPassed) return;
    let live = true;
    api<{ soalan: Question[] }>("GET", "/api/quiz")
      .then((q) => live && setQuestions(q.soalan))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [alreadyPassed]);

  if (result?.passed) {
    return (
      <section className="quiz quiz-done" aria-labelledby="quiz-title">
        <h2 id="quiz-title">{t("quiz.title")}</h2>
        <p role="status">{t("quiz.passed", { correct: result.correct, total })}</p>
      </section>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<Result>("POST", "/api/workers/me/quiz", { answers });
      setResult(r);
      if (r.passed) onPassed?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const complete = questions !== null && questions.every((q) => answers[q.id] !== undefined);

  return (
    <section className="quiz" aria-labelledby="quiz-title">
      <h2 id="quiz-title">{t("quiz.title")}</h2>
      <p className="quiet">{t("quiz.lead", { need, total })}</p>
      {failed && (
        <p className="quiz-note" role="alert">
          {t("quiz.unavailable")}
        </p>
      )}
      {questions && (
        <form onSubmit={submit} className="quiz-form">
          {questions.map((q) => (
            <fieldset key={q.id} className="quiz-q">
              <legend>
                <span lang="ms" className="q-ms">
                  {q.ms}
                </span>
                <span lang="en" className="q-en quiet small">
                  {q.en}
                </span>
              </legend>
              {q.pilihan.map((o, i) => (
                <label key={i} className="quiz-opt">
                  <input type="radio" name={q.id} checked={answers[q.id] === i} onChange={() => setAnswers({ ...answers, [q.id]: i })} />
                  <span>
                    <span lang="ms">{o.ms}</span>
                    <span lang="en" className="quiet small">
                      {o.en}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          {result && !result.passed && (
            <p className="quiz-note" role="status">
              {t("quiz.failed", { correct: result.correct, total, need })}
            </p>
          )}
          <button type="submit" className="btn btn-secondary" disabled={!complete || busy || !canSend}>
            {t("quiz.check")}
          </button>
        </form>
      )}
    </section>
  );
}
