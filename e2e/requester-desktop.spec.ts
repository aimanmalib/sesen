import { expect, test, type Page, type Route } from "@playwright/test";
import { en, expectFloor, TOUCH_MIN } from "./helpers";
import { INTENTS } from "./stub-worker";

// The requester workspace on a desktop reads at body size: base text >= 16 px and answer rows >= 44 px tall with room
// between columns (from 1024 px up). Phones keep their stacked table and never scroll sideways at 390 or 320 px.
// The workspace and batch are the real API on its in-memory database; only the results endpoint is a frozen fixture.
const R = en.request;
const DESKTOP = 1024;
const BODY_MIN = 16;

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir)
    await page.screenshot({
      path: `${dir}/requester-desktop-${test.info().project.name}-${name}.png`,
      fullPage: true,
    });
};

async function openResults(page: Page) {
  await page.goto("/request");
  await page.getByLabel(R.name).fill("Lab");
  await page.getByRole("button", { name: R.create }).click();
  await page.getByRole("radio", { name: en.task.kinds.T3 }).click();
  await page
    .getByRole("button", { name: /^Load \d+ sample sentences$/ })
    .click();
  await page.getByRole("button", { name: R.form.create }).click();
  const row = page.locator(".req-batch").first();
  const id = Number(
    /batch=(\d+)/.exec(
      (await row.locator(".req-share .req-link-text").textContent()) ?? "",
    )?.[1],
  );
  const items = [
    {
      itemId: 1,
      content: { teks: "Ayat ujian pertama", niat: INTENTS },
      votes: [{ worker: 1, value: "harga", scripted: true }],
      majority: null,
      agreement: null,
    },
    {
      itemId: 2,
      content: { teks: "Ayat kedua", niat: INTENTS },
      votes: [
        { worker: 2, value: "aduan", scripted: false },
        { worker: 3, value: "aduan", scripted: false },
      ],
      majority: "aduan",
      agreement: 1,
    },
    {
      itemId: 3,
      content: { teks: "Ayat ketiga", niat: INTENTS },
      votes: [],
      majority: null,
      agreement: null,
    },
  ];
  await page.route(`**/api/requester/batches/${id}/results`, (route) =>
    json(route, { items }),
  );
  await row.getByRole("button", { name: R.results.show }).click();
  await expect(row.locator(".req-table tbody tr")).toHaveCount(items.length);
  return row;
}

/** Elements in the workspace whose text is drawn below `min` px, and table rows shorter than `rowMin` px. */
const measure = (page: Page) =>
  page.evaluate(
    ({ min, rowMin }) => {
      const smallText: string[] = [];
      const sel =
        ".req-table th, .req-table td, .req-figures dt, .req-figures dd, .req-status, .req-voter, .req .small, .req .job-kind";
      document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (el.getBoundingClientRect().width && size < min - 0.01)
          smallText.push(`${el.className || el.tagName} ${size}px`);
      });
      const shortRows = [
        ...document.querySelectorAll<HTMLElement>(".req-table tbody tr"),
      ]
        .map((tr) => tr.getBoundingClientRect().height)
        .filter((h) => h < rowMin - 0.5);
      const gaps = [
        ...document.querySelectorAll<HTMLElement>(
          ".req-table tbody tr > :not(:last-child)",
        ),
      ].map((c) => parseFloat(getComputedStyle(c).paddingInlineEnd));
      return { smallText, shortRows, minGap: Math.min(...gaps) };
    },
    { min: BODY_MIN, rowMin: TOUCH_MIN },
  );

const overflow = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test("the requester workspace reads at body size on a desktop and stays inside a phone screen", async ({
  page,
}) => {
  const row = await openResults(page);
  const width = page.viewportSize()?.width ?? 0;
  if (width >= DESKTOP) {
    const m = await measure(page);
    expect(m.smallText, "workspace text below 16 px on a desktop").toEqual([]);
    expect(m.shortRows, "answer rows shorter than 44 px").toEqual([]);
    expect(m.minGap, "space between answer columns").toBeGreaterThanOrEqual(
      BODY_MIN,
    );
    await row.locator(".req-table").scrollIntoViewIfNeeded();
    await evidence(page, "answers");
  }
  // Phones (WebKit iPhone 13 at 390 px, then 320 px on every project): no sideways scroll, the table stays a stack.
  for (const w of width >= DESKTOP ? [320] : [width, 320]) {
    await page.setViewportSize({ width: w, height: 800 });
    expect(
      await overflow(page),
      `sideways scroll at ${w} px`,
    ).toBeLessThanOrEqual(0);
    await expect(row.locator(".req-table thead")).toHaveCSS(
      "position",
      "absolute",
    );
  }
  await expectFloor(page);
  await evidence(page, "answers-320");
});
