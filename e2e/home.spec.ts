import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { en, expectFloor, ms, watch } from "./helpers";

const measured = JSON.parse(readFileSync(new URL("../apps/web/src/content/measured.json", import.meta.url), "utf8")) as {
  paid: { value: number };
  passed: { value: number };
  howMeasured: string;
  film: string;
  poster: string;
  evidence: string;
};

const QUESTIONS: string[] = Object.keys(en.faq.items);

test("the landing page shows the measured row, the film, the requester price and the FAQ", async ({ page, request }) => {
  const log = watch(page);
  const config = await (await request.get("/api/config")).json();
  await page.goto("/");

  const facts = page.getByRole("definition");
  await expect(facts).toHaveCount(3);
  await expect(facts.nth(0)).toHaveText(`${measured.paid.value} / ${measured.passed.value}`);
  await expect(page.getByRole("link", { name: en.facts.how })).toHaveAttribute("href", measured.howMeasured);

  const film = page.locator("video.film-video");
  await expect(film).toHaveAttribute("preload", "none");
  await expect(film).toHaveAttribute("poster", measured.poster);
  for (const url of [measured.film, measured.poster]) expect((await request.head(url)).status(), url).toBe(200);
  const evidence = await request.get(measured.evidence);
  expect(await evidence.text()).toContain("Judging criteria");

  // The batch total is worked out from the served config, not written into the page.
  const h = config.harga_kerja;
  // One item of each task is the hidden check, so a task carries one fewer paid judgment (ADR 0020 amendment).
  const tasks = Math.ceil((h.contoh_butir * h.contoh_pertimbangan) / Math.max(1, config.pertimbangan_setiap_tugasan - 1));
  const workers = tasks * h.sen_setiap_tugasan;
  const total = workers + Math.round((workers * config.yuran_platform_peratus) / 100);
  await expect(page.locator(".price-total")).toHaveText(new RegExp(`^RM ${(total / 100).toLocaleString("en-GB", { maximumFractionDigits: 2 })}$`));
  await expect(page.getByText(en.buy.assumption)).toBeVisible();
  await expect(page.locator(".price")).toContainText(`hidden check`);
  await expect(page.locator(".price")).toContainText(`up to ${config.kelompok_butir_maks} items`);
  await expect(page.getByRole("link", { name: en.buy.try })).toHaveAttribute("href", "/request");

  const faq = page.locator("#faq details");
  // JR11 (R5): a section titled FAQ with at least five questions, one of them from a data team.
  await expect(page.getByRole("heading", { name: en.faq.title })).toContainText("FAQ");
  expect(QUESTIONS.length).toBeGreaterThanOrEqual(5);
  expect(QUESTIONS).toContain("data");
  await expect(faq).toHaveCount(QUESTIONS.length);
  for (const q of QUESTIONS) {
    await page.getByText(en.faq.items[q].q).click();
    await expect(page.locator("#faq details[open] p").last()).toBeVisible();
  }
  await expect(page.locator("#faq details[open]")).toHaveCount(QUESTIONS.length);
  // Opened answers and all: still no sideways scroll and every target 44 px, in the wide and the 320 px view.
  await expectFloor(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectFloor(page);

  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.getByRole("heading", { name: ms.faq.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: ms.buy.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: ms.film.title })).toBeVisible();
  log.expectClean();
});

test("the invite screen tells a judge where the judge code is", async ({ page }) => {
  await page.goto("/work");
  await expect(page.getByText(en.work.judgeHint)).toBeVisible();
});
