import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultTemplateId, templatesDefaultFirst } from "../apps/web/src/lib/default-template";

// Fixture shaped like the workspace's template list (ids are not the live config's; the order is the point).
const TEMPLATES = [
  { id: "a-one", kind: "T1" },
  { id: "b-two", kind: "T2" },
  { id: "c-three", kind: "T3" },
];

describe("batch form default template (peminta.templat_lalai)", () => {
  it("opens on a kind this browser already passed the practice quiz for, ahead of the configured kind", () => {
    expect(defaultTemplateId(TEMPLATES, ["T3"], "T2")).toBe("c-three");
  });

  it("opens on the configured kind when this browser passed no practice quiz", () => {
    expect(defaultTemplateId(TEMPLATES, [], "T2")).toBe("b-two");
  });

  it("falls back to the first template when the configured kind has no template", () => {
    expect(defaultTemplateId(TEMPLATES, [], "T9")).toBe("a-one");
    expect(defaultTemplateId(TEMPLATES, [], undefined)).toBe("a-one");
    expect(defaultTemplateId([], [], "T2")).toBe("");
  });

  it("lists the default first and keeps the others in order", () => {
    expect(templatesDefaultFirst(TEMPLATES, "b-two").map((x) => x.id)).toEqual(["b-two", "a-one", "c-three"]);
    expect(templatesDefaultFirst(TEMPLATES, "").map((x) => x.id)).toEqual(["a-one", "b-two", "c-three"]);
  });

  it("the shipped config names a kind that has a template file", () => {
    const config = JSON.parse(readFileSync("config/sesen.json", "utf8")) as { peminta: { templat_lalai: string } };
    const kinds = ["t1-terjemahan", "t2-rojak", "t3-niat"].map((f) => (JSON.parse(readFileSync(`config/tugasan/${f}.json`, "utf8")) as { jenis: string }).jenis);
    expect(kinds).toContain(config.peminta.templat_lalai);
  });
});
