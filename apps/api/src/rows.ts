import { tokenize, type ItemContent, type Template } from "./templates.js";

/**
 * A requester's own items for a batch (PRD 3.2): pasted lines or a CSV file, read against the template's kind.
 *   T1 three fields per item: the English sentence and two Malay translations (pasted lines split on a tab or " | ";
 *      CSV columns en, a, b).
 *   T2 one Malay sentence mixed with English per item (CSV column text).
 *   T3 one customer message per item (CSV column text); the intents come from the template.
 * Problems name the line (1-based, as the requester sees it) so they can be fixed in place.
 */
export type RowFormat = "lines" | "csv";

export interface RowProblem {
  line: number;
  problem: "fields" | "too_long" | "duplicate" | "empty" | "header" | "too_many";
}

export interface ParsedRows {
  items: ItemContent[];
  problems: RowProblem[];
}

/** RFC 4180 CSV: commas, double-quoted fields, doubled quotes inside them, CRLF or LF. Returns rows with their line. */
export function parseCsv(text: string): { line: number; fields: string[] }[] {
  const out: { line: number; fields: string[] }[] = [];
  let fields: string[] = [];
  let field = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const endRow = () => {
    fields.push(field);
    if (fields.some((f) => f.trim() !== "")) out.push({ line: rowLine, fields });
    fields = [];
    field = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else {
        if (c === "\n") line++;
        field += c;
      }
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      fields.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRow();
      line++;
      rowLine = line;
    } else field += c;
  }
  if (field !== "" || fields.length > 0) endRow();
  return out;
}

const COLUMNS: Record<Template["jenis"], readonly string[]> = { T1: ["en", "a", "b"], T2: ["text"], T3: ["text"] };

/** The CSV header a template's kind expects. */
export const csvColumns = (t: Template): readonly string[] => COLUMNS[t.jenis];

function records(format: RowFormat, text: string, t: Template, problems: RowProblem[]): { line: number; fields: string[] }[] {
  const width = COLUMNS[t.jenis].length;
  if (format === "lines") {
    return text.split(/\r?\n/).flatMap((raw, i) => {
      if (raw.trim() === "") return [];
      const fields = width === 1 ? [raw] : raw.split(raw.includes("\t") ? "\t" : " | ");
      return [{ line: i + 1, fields }];
    });
  }
  const rows = parseCsv(text);
  const head = rows.shift();
  const names = head?.fields.map((f) => f.trim().toLowerCase()) ?? [];
  const index = COLUMNS[t.jenis].map((c) => names.indexOf(c));
  if (!head || index.some((i) => i < 0)) {
    problems.push({ line: head?.line ?? 1, problem: "header" });
    return [];
  }
  return rows.map((r) => ({ line: r.line, fields: index.map((i) => r.fields[i] ?? "") }));
}

/** Reads the requester's items; `maxChars` limits each field, `maxItems` the batch (extra lines are a problem). */
export function parseRows(t: Template, format: RowFormat, text: string, maxChars: number, maxItems: number): ParsedRows {
  const problems: RowProblem[] = [];
  const items: ItemContent[] = [];
  const seen = new Set<string>();
  const width = COLUMNS[t.jenis].length;
  for (const { line, fields } of records(format, text, t, problems)) {
    const f = fields.map((x) => x.trim().replace(/\s+/g, " "));
    if (f.length !== width) problems.push({ line, problem: "fields" });
    else if (f.some((x) => x === "") || (t.jenis === "T1" && f[1] === f[2])) problems.push({ line, problem: "empty" });
    else if (f.some((x) => x.length > maxChars)) problems.push({ line, problem: "too_long" });
    else if (seen.has(f.join("\u0000"))) problems.push({ line, problem: "duplicate" });
    else if (items.length >= maxItems) {
      problems.push({ line, problem: "too_many" });
      break;
    }
    else {
      seen.add(f.join("\u0000"));
      const [x = "", a = "", b = ""] = f;
      items.push(t.jenis === "T1" ? { en: x, a, b } : t.jenis === "T2" ? { tokens: tokenize(x) } : { teks: x, niat: t.niat });
    }
  }
  return { items, problems };
}
