import { expect, test, type Page, type Route } from "@playwright/test";
import { en, expectFloor, ms, watch } from "./helpers";

// Seed limits are said on the first screen, before the name and the quiz (ADR 0021). /api/setup/room is stubbed with
// frozen fixtures; the real API serves the page. A closed room must not register the worker (no POST /api/workers).
type Room = { open: boolean; reason: string | null; invite: string };

async function stub(page: Page, answer: (invite: string) => Room) {
  const registered: string[] = [];
  const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/config", async (route) => {
    const c = await (await route.fetch()).json();
    await json(route, 200, { ...c, gerbang_jemputan: true });
  });
  await page.route("**/api/setup/room*", (route) => json(route, 200, answer(new URL(route.request().url()).searchParams.get("invite") ?? "")));
  await page.route("**/api/workers", (route) => {
    registered.push(route.request().method());
    return json(route, 422, { error: "invite_invalid" });
  });
  return registered;
}

const busyUnlessCode = (invite: string): Room =>
  invite === "GOOD01"
    ? { open: true, reason: null, invite: "usable" }
    : { open: false, reason: "seed_limit_ip", invite: invite ? "unusable" : "none" };

test("a busy shared network is said on the first screen, and a usable invite code goes on", async ({ page }) => {
  const seen = watch(page, (url, status) => status === 422 && url.endsWith("/api/workers"));
  const registered = await stub(page, busyUnlessCode);
  await page.goto("/work");
  const note = page.getByRole("alert");
  await expect(note).toHaveText(en.work.room.ip);
  await expectFloor(page);

  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("WRONG1");
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect(note).toHaveText(en.work.room.ipCode);
  await expect(page.getByLabel(/short name/i)).toBeVisible();
  expect(registered).toEqual([]);

  await page.getByLabel(/invite code/i).fill("GOOD01");
  await page.getByRole("button", { name: /start setup/i }).click();
  // The room is open: setup starts and registers the worker (the stub then refuses the code, back to the form).
  await expect.poll(() => registered.length).toBe(1);
  seen.expectClean();
});

test("a full day disables Start setup before anything is typed, in Malay too", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sesen.lang", "ms"));
  const registered = await stub(page, () => ({ open: false, reason: "seed_limit_day", invite: "none" }));
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/work");
  await expect(page.getByRole("alert")).toHaveText(ms.work.room.day);
  await expect(page.getByRole("button", { name: ms.work.start })).toBeDisabled();
  await expectFloor(page);
  expect(registered).toEqual([]);
});
