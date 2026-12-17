import type { Page, Route } from "@playwright/test";

// The onboarding endpoints of a new worker, stubbed; the real API still serves the page and /api/config. Frozen fixtures.
export const SEED_TX = "0x" + "5e".repeat(32);
const QUIZ = {
  soalan: ["a", "b", "c", "d"].map((id) => ({
    id,
    ms: `Soalan ujian ${id}`,
    en: `Test question ${id}`,
    pilihan: [
      { ms: "Betul", en: "Right" },
      { ms: "Salah", en: "Wrong" },
    ],
  })),
};

export const FUNDING_TX = "0x" + "fd".repeat(32);

/** `direct`: the platform offers direct channel funding (S2); otherwise it sends the worker to the separate seed. */
export async function stubApi(page: Page, opts: { invite?: "ok" | "bad"; direct?: boolean; onboarding?: Record<string, number> } = {}) {
  let seedPolls = 0;
  const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/config", async (route) => {
    const res = await route.fetch();
    const c = await res.json();
    await json(route, 200, { ...c, gerbang_jemputan: true, onboarding: { ...c.onboarding, semak_ms: 100, sabar_s: 30, ...opts.onboarding } });
  });
  await page.route("**/api/quiz", (route) => json(route, 200, QUIZ));
  await page.route("**/api/workers", (route) =>
    opts.invite === "bad" ? json(route, 422, { error: "invite_invalid" }) : json(route, 201, { token: "t-test", workerId: 1 }),
  );
  await page.route("**/api/workers/me", (route) => json(route, 200, { pseudonym: "x", quizPassed: false, seed: null, channel: null }));
  await page.route("**/api/workers/me/seed", (route) => {
    if (route.request().method() === "POST") return json(route, 201, { status: "sent", txHash: SEED_TX, amountCkb: 1, address: "ckt1q" });
    seedPolls += 1;
    return json(route, 200, { status: seedPolls >= 2 ? "confirmed" : "sent", txHash: SEED_TX, amountCkb: 1, address: "ckt1q" });
  });
  await page.route("**/api/workers/me/funding", (route) =>
    json(route, 200, opts.direct ? { mode: "direct", fundingCkb: 101, fundingLock: { code_hash: "0x" + "9b".repeat(32), hash_type: "type", args: "0x" + "5e".repeat(20) } } : { mode: "seed", reason: "off" }),
  );
  await page.route("**/api/workers/me/funding/sign", (route) => json(route, 200, { txHash: FUNDING_TX, signedTx: { inputs: [], witnesses: ["0x01"] } }));
  await page.route("**/api/workers/me/channel", (route) => json(route, 200, { ready: true, state: "ChannelReady", channelId: "0xc4", fundingTxHash: "0x" + "fd".repeat(32) }));
  await page.route("**/api/tasks/current", (route) => json(route, 200, { task: null }));
  await page.route("**/api/workers/me/payments", (route) => json(route, 200, { payments: [], count: 0, totalShannons: 0 }));
  await page.route("**/api/workers/me/quiz", async (route) => {
    const { answers } = route.request().postDataJSON() as { answers: Record<string, number> };
    const correct = Object.values(answers).filter((v) => v === 0).length;
    await json(route, 200, { correct, required: 3, passed: correct >= 3 });
  });
}
