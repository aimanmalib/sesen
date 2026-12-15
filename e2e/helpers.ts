import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => JSON.parse(readFileSync(join(ROOT, file), "utf8"));
export const en = read("apps/web/src/locales/en.json");
export const ms = read("apps/web/src/locales/ms.json");

/** Collects console errors, page errors, failed requests and HTTP errors; call expectClean() at the end. */
export function watch(page: Page, allowStatus: (url: string, status: number) => boolean = () => false) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // The browser also logs an allowed HTTP error response; that log line is allowed with it.
    const status = /^Failed to load resource: the server responded with a status of (\d+)/.exec(m.text())?.[1];
    if (status && allowStatus(m.location().url, Number(status))) return;
    problems.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ""}`));
  page.on("response", (r) => r.status() >= 400 && !allowStatus(r.url(), r.status()) && problems.push(`http ${r.status()}: ${r.url()}`));
  return { expectClean: () => expect(problems).toEqual([]) };
}

export const TOUCH_MIN = 44;

/**
 * Waits until every web font the current layout asks for has loaded. Layout measured before the fonts arrive is not the
 * layout a person sees, and navigating away while a font is still loading cancels that request (WebKit reports it as a
 * failed request). It first waits until no region is marked aria-busy (its data still loading). Reading offsetHeight
 * forces style and layout first, so fonts needed by newly shown text are requested.
 */
export async function settleFonts(page: Page) {
  // A region still waiting for its first data (aria-busy) will render more text, and may ask for another font, later.
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
  await page.evaluate(async () => {
    void document.body.offsetHeight;
    await document.fonts.ready;
  });
}

/** Visual floor: nothing wider than the viewport, nothing tappable under 44 px, no control in the browser's own
 *  font (WebKit gives <button> the system font unless the style sheet says otherwise). Names the offending elements. */
export async function expectFloor(page: Page) {
  await settleFonts(page);
  const result = await page.evaluate((min) => {
    const root = document.documentElement;
    const small: string[] = [];
    const systemFont: string[] = [];
    const ours = new Set(["--font-display", "--font-body", "--font-mono"].map((v) => getComputedStyle(root).getPropertyValue(v).split(",")[0]?.trim().replace(/"/g, "")));
    document.querySelectorAll("a, button, input:not([type=hidden]), select, textarea, summary").forEach((el) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!box.width || !box.height || style.visibility === "hidden") return;
      const face = style.fontFamily.split(",")[0]?.trim().replace(/"/g, "");
      if (el.matches("button, select, textarea, input:not([type=radio], [type=checkbox], [type=file])") && !ours.has(face) && (!el.matches("button") || el.textContent?.trim())) {
        systemFont.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}" ${face}`);
      }
      if (el.matches("a") && style.display.startsWith("inline") && el.closest("p, li, dd, td")) return;
      // A radio, checkbox or file input inside its label is tapped through the label; the label is the target that must be big.
      const label = el.matches("input[type=radio], input[type=checkbox], input[type=file]") ? el.closest("label") : null;
      if (label) {
        const lb = label.getBoundingClientRect();
        if (lb.height >= min - 0.5 && lb.width >= min - 0.5) return;
      }
      if (box.height < min - 0.5 || box.width < min - 0.5) {
        small.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
    });
    const wide = [...document.querySelectorAll("body *")]
      .map((el) => ({ el, right: el.getBoundingClientRect().right }))
      .filter((x) => x.right > root.clientWidth + 0.5)
      .slice(0, 6)
      .map((x) => `${x.el.tagName.toLowerCase()}.${String(x.el.className)} right=${Math.round(x.right)}`);
    return { overflow: root.scrollWidth - root.clientWidth, wide, small, systemFont };
  }, TOUCH_MIN);
  expect(result.wide, `horizontal overflow of ${result.overflow}px`).toEqual([]);
  expect(result.overflow).toBeLessThanOrEqual(0);
  expect(result.small, "touch targets under 44 px").toEqual([]);
  expect(result.systemFont, "controls in the browser's own font").toEqual([]);
}
