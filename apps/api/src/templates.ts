import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REPO_ROOT } from "./config.js";

/**
 * Task templates (PRD 7) live in config/tugasan/*.json. Only T2 exists so far: a code-switched sentence where the
 * worker taps every English word. A sentence is split on spaces; an answer is the list of tapped word positions.
 */
export const TEMPLATE_DIR = resolve(REPO_ROOT, "config", "tugasan");
export const QUIZ_ITEMS = 4;

export interface MarkedSentence {
  teks: string;
  /** The English words in the sentence, as written in it. */
  inggeris: string[];
}

export interface Template {
  id: string;
  jenis: "T2";
  kelompok: string;
  peminta: string;
  sumber: string;
  kuiz: MarkedSentence[];
  emas: MarkedSentence[];
  butir: string[];
}

/** What one item looks like to the worker. */
export interface ItemContent {
  tokens: string[];
}

export const tokenize = (teks: string): string[] => teks.trim().split(/\s+/);

/** Word positions of the English words; every listed word must occur in the sentence. */
export function englishPositions(s: MarkedSentence): number[] {
  const tokens = tokenize(s.teks);
  const want = new Set(s.inggeris);
  for (const w of want) if (!tokens.includes(w)) throw new Error(`"${w}" is not a word of "${s.teks}"`);
  return tokens.flatMap((t, i) => (want.has(t) ? [i] : []));
}

const isMarked = (v: unknown): v is MarkedSentence =>
  typeof (v as MarkedSentence)?.teks === "string" &&
  (v as MarkedSentence).teks.trim() !== "" &&
  Array.isArray((v as MarkedSentence).inggeris) &&
  (v as MarkedSentence).inggeris.every((w) => typeof w === "string" && w !== "");

/** Reads and checks one template file; throws with the first problem found. */
export function loadTemplate(path: string): Template {
  const t = JSON.parse(readFileSync(path, "utf8")) as Template;
  const fail = (why: string): never => {
    throw new Error(`${path}: ${why}`);
  };
  for (const k of ["id", "kelompok", "peminta", "sumber"] as const) if (typeof t[k] !== "string" || !t[k]) fail(`${k} is required`);
  if (t.jenis !== "T2") fail(`jenis ${String(t.jenis)} is not supported yet`);
  if (!Array.isArray(t.kuiz) || t.kuiz.length !== QUIZ_ITEMS || !t.kuiz.every(isMarked)) fail(`kuiz must hold ${QUIZ_ITEMS} marked sentences`);
  if (!Array.isArray(t.emas) || t.emas.length === 0 || !t.emas.every(isMarked)) fail("emas must hold at least one marked sentence");
  if (!Array.isArray(t.butir) || t.butir.length === 0 || !t.butir.every((b) => typeof b === "string" && b.trim() !== "")) fail("butir must be non-empty sentences");
  const all = [...t.butir, ...t.emas.map((e) => e.teks), ...t.kuiz.map((k) => k.teks)];
  if (new Set(all).size !== all.length) fail("a sentence appears twice");
  for (const s of [...t.emas, ...t.kuiz]) englishPositions(s);
  return t;
}

export function loadTemplates(dir = TEMPLATE_DIR): Map<string, Template> {
  const out = new Map<string, Template>();
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
    const t = loadTemplate(resolve(dir, f));
    if (out.has(t.id)) throw new Error(`${f}: template id ${t.id} repeated`);
    out.set(t.id, t);
  }
  return out;
}

/** Batch rows for a template: ordinary items first, then gold items with their answer (JSON list of positions). */
export function templateItems(t: Template): { content: ItemContent; goldAnswer: string | null }[] {
  return [
    ...t.butir.map((teks) => ({ content: { tokens: tokenize(teks) }, goldAnswer: null })),
    ...t.emas.map((e) => ({ content: { tokens: tokenize(e.teks) }, goldAnswer: JSON.stringify(englishPositions(e)) })),
  ];
}
