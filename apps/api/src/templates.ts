import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REPO_ROOT } from "./config.js";

/**
 * Task templates (PRD 7) live in config/tugasan/*.json, one file per batch of the team's first data set:
 *   T1 an English sentence and two Malay translations; the worker picks the more natural one (a, b or same).
 *   T2 a Malay sentence mixed with English; the worker taps every English word (answer = word positions).
 *   T3 a short customer message; the worker picks one of the template's intents.
 * `kuiz` holds the four practice items shown before a worker's first task of that type; `emas` the hidden gold items.
 */
export const TEMPLATE_DIR = resolve(REPO_ROOT, "config", "tugasan");
export const QUIZ_ITEMS = 4;
export const KINDS = ["T1", "T2", "T3"] as const;
export type Kind = (typeof KINDS)[number];
export const T1_CHOICES = ["a", "b", "same"] as const;

export interface MarkedSentence {
  teks: string;
  /** The English words in the sentence, as written in it. */
  inggeris: string[];
}
export interface TranslationPair {
  en: string;
  a: string;
  b: string;
}
export interface TranslationGold extends TranslationPair {
  /** Gold and practice items have one clearly broken option, so the answer is never "same". */
  jawapan: "a" | "b";
}
export interface IntentMessage {
  teks: string;
  niat: string;
}

interface Base {
  id: string;
  kelompok: string;
  peminta: string;
  sumber: string;
}
export interface T1Template extends Base {
  jenis: "T1";
  kuiz: TranslationGold[];
  emas: TranslationGold[];
  butir: TranslationPair[];
}
export interface T2Template extends Base {
  jenis: "T2";
  kuiz: MarkedSentence[];
  emas: MarkedSentence[];
  butir: string[];
}
export interface T3Template extends Base {
  jenis: "T3";
  /** Intent ids in the order shown; their labels live in the two language files. */
  niat: string[];
  kuiz: IntentMessage[];
  emas: IntentMessage[];
  butir: string[];
}
export type Template = T1Template | T2Template | T3Template;

/** What one item looks like to the worker, per kind. */
export type ItemContent = { en: string; a: string; b: string } | { tokens: string[] } | { teks: string; niat: string[] };

export interface TemplateRow {
  content: ItemContent;
  /** JSON of the right answer; null for ordinary items. */
  goldAnswer: string | null;
}

export const tokenize = (teks: string): string[] => teks.trim().split(/\s+/);

/** Word positions of the English words; every listed word must occur in the sentence. */
export function englishPositions(s: MarkedSentence): number[] {
  const tokens = tokenize(s.teks);
  const want = new Set(s.inggeris);
  for (const w of want) if (!tokens.includes(w)) throw new Error(`"${w}" is not a word of "${s.teks}"`);
  return tokens.flatMap((t, i) => (want.has(t) ? [i] : []));
}

const text = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isMarked = (v: unknown): v is MarkedSentence => {
  const m = v as MarkedSentence;
  return text(m?.teks) && Array.isArray(m.inggeris) && m.inggeris.every(text);
};
const isPair = (v: unknown): v is TranslationPair => {
  const p = v as TranslationPair;
  return text(p?.en) && text(p.a) && text(p.b) && p.a.trim() !== p.b.trim();
};
const isPairGold = (v: unknown): v is TranslationGold => isPair(v) && ((v as TranslationGold).jawapan === "a" || (v as TranslationGold).jawapan === "b");
const list = (v: unknown, ok: (x: unknown) => boolean, min: number, exact?: number) =>
  Array.isArray(v) && v.length >= min && (exact === undefined || v.length === exact) && v.every(ok);

/** Reads and checks one template file; throws with the first problem found. */
export function loadTemplate(path: string): Template {
  const t = JSON.parse(readFileSync(path, "utf8")) as Template;
  const fail = (why: string): never => {
    throw new Error(`${path}: ${why}`);
  };
  for (const k of ["id", "kelompok", "peminta", "sumber"] as const) if (!text(t[k])) fail(`${k} is required`);
  let sentences: string[] = [];
  if (t.jenis === "T1") {
    if (!list(t.kuiz, isPairGold, 0, QUIZ_ITEMS)) fail(`kuiz must hold ${QUIZ_ITEMS} pairs with jawapan a or b`);
    if (!list(t.emas, isPairGold, 1)) fail("emas must hold at least one pair with jawapan a or b");
    if (!list(t.butir, isPair, 1)) fail("butir must be pairs with en, a and b (a different from b)");
    sentences = [...t.butir, ...t.emas, ...t.kuiz].map((p) => p.en);
  } else if (t.jenis === "T2") {
    if (!list(t.kuiz, isMarked, 0, QUIZ_ITEMS)) fail(`kuiz must hold ${QUIZ_ITEMS} marked sentences`);
    if (!list(t.emas, isMarked, 1)) fail("emas must hold at least one marked sentence");
    if (!list(t.butir, text, 1)) fail("butir must be non-empty sentences");
    for (const s of [...t.emas, ...t.kuiz]) englishPositions(s);
    sentences = [...t.butir, ...t.emas.map((e) => e.teks), ...t.kuiz.map((k) => k.teks)];
  } else if (t.jenis === "T3") {
    if (!list(t.niat, text, 2) || new Set(t.niat).size !== t.niat.length) fail("niat must list at least two different intent ids");
    const isMsg = (v: unknown) => text((v as IntentMessage)?.teks) && t.niat.includes((v as IntentMessage).niat);
    if (!list(t.kuiz, isMsg, 0, QUIZ_ITEMS)) fail(`kuiz must hold ${QUIZ_ITEMS} messages with an intent from niat`);
    if (!list(t.emas, isMsg, 1)) fail("emas must hold at least one message with an intent from niat");
    if (!list(t.butir, text, 1)) fail("butir must be non-empty messages");
    sentences = [...t.butir, ...t.emas.map((e) => e.teks), ...t.kuiz.map((k) => k.teks)];
  } else {
    fail(`jenis ${String((t as { jenis?: unknown }).jenis)} is not one of ${KINDS.join(", ")}`);
  }
  if (new Set(sentences).size !== sentences.length) fail("a sentence appears twice");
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

const pair = ({ en, a, b }: TranslationPair): ItemContent => ({ en, a, b });

function rows(t: Template, set: "batch" | "practice"): TemplateRow[] {
  const answer = (v: unknown) => JSON.stringify(v);
  switch (t.jenis) {
    case "T1":
      return set === "practice"
        ? t.kuiz.map((k) => ({ content: pair(k), goldAnswer: answer(k.jawapan) }))
        : [...t.butir.map((b) => ({ content: pair(b), goldAnswer: null })), ...t.emas.map((e) => ({ content: pair(e), goldAnswer: answer(e.jawapan) }))];
    case "T2": {
      const marked = (s: MarkedSentence) => ({ content: { tokens: tokenize(s.teks) }, goldAnswer: answer(englishPositions(s)) });
      return set === "practice" ? t.kuiz.map(marked) : [...t.butir.map((teks) => ({ content: { tokens: tokenize(teks) }, goldAnswer: null })), ...t.emas.map(marked)];
    }
    case "T3": {
      const msg = (m: IntentMessage) => ({ content: { teks: m.teks, niat: t.niat }, goldAnswer: answer(m.niat) });
      return set === "practice" ? t.kuiz.map(msg) : [...t.butir.map((teks) => ({ content: { teks, niat: t.niat }, goldAnswer: null })), ...t.emas.map(msg)];
    }
  }
}

/** Batch rows for a template: ordinary items first, then gold items with their answer as JSON. */
export const templateItems = (t: Template): TemplateRow[] => rows(t, "batch");

/** The four practice items of a template, each with its answer as JSON. */
export const practiceItems = (t: Template): TemplateRow[] => rows(t, "practice");

/**
 * The first `n` ordinary items of a template as lines in the pasted-lines format (T1: English | A | B), for the batch
 * form's «Load sample sentences». They are the Sesen team's own sentences (docs/DATA-SOURCES.md), not owner data.
 */
export function sampleLines(t: Template, n: number): string[] {
  return t.jenis === "T1" ? t.butir.slice(0, n).map((p) => `${p.en} | ${p.a} | ${p.b}`) : t.butir.slice(0, n);
}

/** The template that holds the practice items for a kind (the first by id, as templates load sorted by file). */
export function practiceTemplate(templates: ReadonlyMap<string, Template>, kind: string): Template | undefined {
  return [...templates.values()].find((t) => t.jenis === kind);
}
