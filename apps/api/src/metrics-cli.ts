import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { computeMetrics, openSurveyAnswers } from "./metrics.js";
import { metricsMarkdown } from "./metrics-report.js";

/**
 * H2-H4 numbers from the database (PRD 2, 8.1). Run inside the app container (scripts/pilot-metrics.sh does this):
 *   node apps/api/dist/metrics-cli.js            markdown tables per cohort (pilot / automated / other) + survey
 *   node apps/api/dist/metrics-cli.js --json     the same as JSON
 *   node apps/api/dist/metrics-cli.js --open     open survey answers, without pseudonyms
 */
const arg = process.argv[2];
if (arg !== undefined && !["--json", "--open"].includes(arg)) {
  console.error("usage: metrics-cli.js [--json | --open]");
  process.exit(2);
}
const db = openDb();
if (arg === "--open") console.log(JSON.stringify(openSurveyAnswers(db), null, 2));
else {
  const m = computeMetrics(db, loadConfig());
  console.log(arg === "--json" ? JSON.stringify(m, null, 2) : metricsMarkdown(m));
}
db.close();
