import { expect, test, type Page, type Route } from "@playwright/test";
import { E2E_ADMIN } from "./admin-login";
import { en, expectFloor, watch } from "./helpers";
import { stubWorker } from "./stub-worker";

// Pilot mode (PRD 8.1): the consent screen before setup, and the five-question survey after a paid task. The real
// API serves the page and /api/config (question ids come from config); every other endpoint is a frozen stub.
const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/pilot-${test.info().project.name}-${name}.png`, fullPage: true });
};

/** Sign-up stub: a pilot code without consent gets 422 consent_required, as the API does. Records every body. */
async function stubSignup(page: Page, pilotCode: string) {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/config", async (route) => json(route, 200, { ...(await (await route.fetch()).json()), gerbang_jemputan: true }));
  await page.route("**/api/workers", (route) => {
    const b = route.request().postDataJSON() as Record<string, unknown>;
    bodies.push(b);
    if (b.inviteCode === pilotCode && b.consent !== true) return json(route, 422, { error: "consent_required" });
    // Stop right after sign-up: the rest of setup is covered by onboarding.spec.ts.
    return json(route, 422, { error: "invite_invalid" });
  });
  return bodies;
}

const consentBox = (page: Page) => page.getByRole("checkbox", { name: /agree to take part/i });

test("a pilot link shows the consent screen first and cannot start setup until it is accepted", async ({ page }) => {
  const bodies = await stubSignup(page, "PILOT7");
  await page.goto("/work?pilot=PILOT7");
  await expect(page.getByRole("heading", { name: "Before you take part" })).toBeVisible();
  await expect(page.getByLabel(/invite code/i)).toHaveValue("PILOT7");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByRole("button", { name: /start setup/i }).click();
  expect(await consentBox(page).evaluate((el) => (el as HTMLInputElement).validity.valueMissing)).toBe(true);
  expect(bodies).toEqual([]);
  await evidence(page, "consent");
  await consentBox(page).check();
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect.poll(() => bodies.length, { timeout: 20_000 }).toBe(1);
  expect(bodies[0]).toMatchObject({ pseudonym: "Kancil", inviteCode: "PILOT7", consent: true });
});

test("a pilot code typed by hand brings the consent screen back with the reason", async ({ page }) => {
  const bodies = await stubSignup(page, "PILOT7");
  await page.goto("/work");
  await expect(consentBox(page)).toHaveCount(0);
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT7");
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect(page.getByRole("alert")).toContainText("This invite is for the Sesen pilot", { timeout: 20_000 });
  await expect(consentBox(page)).toBeVisible();
  expect(bodies[0]).not.toHaveProperty("consent");
});

async function stubSurvey(page: Page) {
  const sent: Record<string, unknown>[] = [];
  let survey = "due";
  await page.route("**/api/workers/me/pilot", (route) => json(route, 200, { member: true, survey, paidTasks: 1 }));
  await page.route("**/api/workers/me/survey", (route) => {
    sent.push(route.request().postDataJSON() as Record<string, unknown>);
    survey = "done";
    return json(route, 201, { member: true, survey, paidTasks: 1 });
  });
  return sent;
}

test("a pilot worker answers the five questions once, under the task card", async ({ page }) => {
  const sent = await stubSurvey(page);
  await stubWorker(page, { practised: ["T2"], ownPilot: true });
  const w = watch(page);
  const form = page.locator(".survey");
  await expect(form.getByRole("heading", { name: "Five questions about the pilot" })).toBeVisible();
  const questions = form.locator(".survey-q");
  await expect(questions).toHaveCount(4);
  for (let i = 0; i < 4; i++) await questions.nth(i).locator(".scale-cell").nth(i + 1).click();
  await form.getByLabel("What was the most confusing part?").fill("The word channel");
  await expectFloor(page);
  await evidence(page, "survey");
  await form.getByRole("button", { name: "Send my answers" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your pilot answers are saved" })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(Object.values(sent[0]?.scale as Record<string, number>)).toEqual([2, 3, 4, 5]);
  expect(Object.values(sent[0]?.open as Record<string, string>)).toEqual(["The word channel"]);
  w.expectClean();
});

test("workers outside the pilot see no survey", async ({ page }) => {
  await stubWorker(page, { practised: ["T2"] });
  await expect(page.locator(".wallet")).toBeVisible();
  await expect(page.locator(".survey")).toHaveCount(0);
});

test("consent and survey fit a 320 px screen in Malay", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => localStorage.setItem("sesen.lang", "ms"));
  await stubSignup(page, "PILOT7");
  await page.goto("/work?pilot=PILOT7");
  await expect(page.getByRole("heading", { name: "Sebelum anda menyertai" })).toBeVisible();
  await expectFloor(page);
  await evidence(page, "consent-320-ms");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await stubSurvey(page);
  await stubWorker(page, { practised: ["T2"], ownPilot: true });
  await page.locator(".survey").scrollIntoViewIfNeeded();
  await expect(page.getByRole("heading", { name: "Lima soalan tentang pilot" })).toBeVisible();
  await expectFloor(page);
  await evidence(page, "survey-320-ms");
});

test("admin makes a pilot code with its link, and the pilot block shows the counts", async ({ browser }) => {
  const ctx = await browser.newContext({ httpCredentials: { username: E2E_ADMIN.user, password: E2E_ADMIN.password } });
  const admin = await ctx.newPage();
  const log = watch(admin);
  await admin.goto("/admin");
  // The e2e server is shared by both browser projects, so the label names the project.
  const label = `campus pilot ${test.info().project.name}`;
  await admin.getByLabel(en.admin.invites.label).fill(label);
  await admin.getByLabel(en.admin.invites.pilot).check();
  await admin.getByRole("button", { name: en.admin.invites.create }).click();
  await expect(admin.locator(".admin-code")).toHaveText(/New code: ([A-Z0-9]{6}) +http:\/\/127\.0\.0\.1:\d+\/work\?pilot=\1/);
  await expect(admin.locator(".admin-rows li").filter({ hasText: label })).toContainText(en.admin.invites.pilotTag);
  await expect(admin.getByRole("heading", { name: en.admin.pilot.title })).toBeVisible();
  await expect(admin.getByText(en.admin.pilot.surveys)).toBeVisible();
  await expectFloor(admin);
  await evidence(admin, "admin");
  log.expectClean();
  await ctx.close();
});
