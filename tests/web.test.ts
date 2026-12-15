import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../apps/web/src/locales/en.json";
import ms from "../apps/web/src/locales/ms.json";
import realStatus from "../apps/web/src/content/real-status.json";
import { detectLang, translate } from "../apps/web/src/lib/i18n";

type Tree = { [k: string]: string | Tree };
const keys = (t: Tree, p = ""): Map<string, string> => {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(t)) {
    const q = p ? `${p}.${k}` : k;
    if (typeof v === "string") out.set(q, v);
    else for (const [a, b] of keys(v, q)) out.set(a, b);
  }
  return out;
};
const SRC = join(__dirname, "..", "apps", "web", "src");
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : [join(dir, d.name)]));

describe("languages", () => {
  const e = keys(en as Tree);
  const m = keys(ms as Tree);

  it("Malay and English carry the same keys, none empty", () => {
    expect([...m.keys()].sort()).toEqual([...e.keys()].sort());
    for (const [k, v] of [...e, ...m]) expect(v.trim(), k).not.toBe("");
  });

  it("every key the code asks for exists in both languages", () => {
    const used = new Set<string>();
    for (const f of files(SRC).filter((f) => /\.tsx?$/.test(f))) {
      for (const match of readFileSync(f, "utf8").matchAll(/\bt\(\s*["'`]([a-zA-Z.]+)["'`]/g)) used.add(match[1] ?? "");
    }
    expect(used.size).toBeGreaterThan(5);
    for (const k of used) {
      expect(e.has(k), `en.json missing ${k}`).toBe(true);
      expect(m.has(k), `ms.json missing ${k}`).toBe(true);
    }
  });

  it("every state of the task card has a title in both languages", () => {
    const src = readFileSync(join(SRC, "components", "TaskPanel.tsx"), "utf8");
    const states = [...(/type Phase = ([^;]+);/.exec(src)?.[1] ?? "").matchAll(/"(\w+)"/g)].map((x) => x[1]);
    expect(states).toContain("practice");
    for (const s of states) {
      expect(e.has(`task.state.${s}`), `en.json missing task.state.${s}`).toBe(true);
      expect(m.has(`task.state.${s}`), `ms.json missing task.state.${s}`).toBe(true);
    }
  });

  it("every pilot survey question in config has words in both languages", () => {
    const pilot = (JSON.parse(readFileSync(new URL("../config/sesen.json", import.meta.url), "utf8")) as { pilot: { soalan_skala: string[]; soalan_terbuka: string[] } }).pilot;
    for (const id of [...pilot.soalan_skala, ...pilot.soalan_terbuka]) {
      expect(e.has(`survey.q.${id}`), `en.json missing survey.q.${id}`).toBe(true);
      expect(m.has(`survey.q.${id}`), `ms.json missing survey.q.${id}`).toBe(true);
    }
  });

  it("placeholders match between languages", () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort();
    for (const [k, v] of e) expect(ph(m.get(k) ?? ""), k).toEqual(ph(v));
  });

  it("picks Malay only for browsers that ask for it first, and a saved choice wins", () => {
    expect(detectLang(null, ["ms-MY", "en"])).toBe("ms");
    expect(detectLang(null, ["en-US", "ms"])).toBe("en");
    expect(detectLang(null, [])).toBe("en");
    expect(detectLang("ms", ["en-US"])).toBe("ms");
    expect(detectLang("xx", ["ms"])).toBe("ms");
  });

  it("fills placeholders and shows the key when one is missing", () => {
    expect(translate("en", "phone.answering", { done: 2, total: 5 })).toBe("Judgment 2 of 5");
    expect(translate("ms", "no.such.key")).toBe("no.such.key");
  });
});

describe("design tokens", () => {
  it("components and page styles hold no colour literals: colours live in styles/tokens.css", () => {
    const offenders = files(SRC)
      .filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith("tokens.css"))
      .filter((f) => /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("no animated blur or backdrop filter anywhere (crashes WebKit)", () => {
    const css = files(SRC).filter((f) => f.endsWith(".css")).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(css).not.toMatch(/backdrop-filter|filter:\s*blur/);
  });
});

describe("what-is-real table data", () => {
  it("every row is a boolean and has part and state text in both languages", () => {
    const rows = Object.entries(realStatus.rows);
    expect(rows.length).toBeGreaterThan(0);
    const e = keys(en as Tree);
    const m = keys(ms as Tree);
    for (const [row, on] of rows) {
      expect(typeof on).toBe("boolean");
      for (const f of ["part", "state"]) {
        expect(e.get(`real.rows.${row}.${f}`), `${row}.${f} en`).toBeTruthy();
        expect(m.get(`real.rows.${row}.${f}`), `${row}.${f} ms`).toBeTruthy();
      }
    }
  });

  it("a row is marked working in the data exactly when its state text says it works, in both languages", () => {
    const e = keys(en as Tree);
    const m = keys(ms as Tree);
    const saysWorking = /^(Working|Running)\b/;
    const saysBerfungsi = /^(Berfungsi|Berjalan)\b/;
    for (const [row, on] of Object.entries(realStatus.rows)) {
      const se = e.get(`real.rows.${row}.state`) ?? "";
      const sm = m.get(`real.rows.${row}.state`) ?? "";
      expect(saysWorking.test(se), `${row} en "${se}" vs data ${on}`).toBe(on);
      expect(saysBerfungsi.test(sm), `${row} ms "${sm}" vs data ${on}`).toBe(on);
    }
  });
});
