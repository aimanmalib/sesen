import type { FastifyInstance, FastifyReply } from "fastify";
import { batchBoards, exportCsv, exportJsonl, itemResults } from "./board.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import type { FiberAdapter } from "./fiber.js";
import { issueFundingInvoice, refreshFundingInvoices } from "./funding.js";
import { account, balance } from "./ledger.js";
import {
  batchTerms,
  costPreview,
  createBatch,
  createRequester,
  grantDemoCredit,
  REQUESTER_STATUS,
  RequesterError,
  requesterAuth,
  setBatchStatus,
  type BatchAction,
} from "./requesters.js";
import { csvColumns, parseRows, type RowFormat } from "./rows.js";
import { sampleLines, type Template } from "./templates.js";
import { refreshWithdrawals, startWithdrawal, withdrawable } from "./withdrawals.js";

export interface RequesterRouteDeps {
  config: SesenConfig;
  db: Db;
  templates: ReadonlyMap<string, Template>;
  fiber?: FiberAdapter | undefined;
  now?: () => number;
}

/** Text a batch may carry: the item limit times the longest allowed item, with room for separators. */
const bodyLimit = (c: SesenConfig) => Math.max(1_048_576, c.kelompok_butir_maks * (c.peminta.teks_maks_aksara * 3 + 16));

const batchBody = {
  type: "object",
  required: ["template", "format", "text", "payCkb", "redundancy"],
  additionalProperties: false,
  properties: {
    name: { type: "string" },
    template: { type: "string" },
    format: { type: "string", enum: ["lines", "csv"] },
    text: { type: "string" },
    payCkb: { type: "number" },
    redundancy: { type: "integer" },
  },
} as const;

interface BatchBody {
  name?: string;
  template: string;
  format: RowFormat;
  text: string;
  payCkb: number;
  redundancy: number;
}

/** Requester endpoints (/api/requesters, /api/requester/...). Every route but creation needs the workspace token. */
export function registerRequesterRoutes(app: FastifyInstance, { config, db, templates, fiber, now = Date.now }: RequesterRouteDeps): void {
  const auth = requesterAuth(db);
  const fail = (reply: FastifyReply, e: unknown) => {
    if (e instanceof RequesterError) return reply.code(REQUESTER_STATUS[e.code]).send({ error: e.code, message: e.message });
    throw e;
  };
  const template = (id: string): Template => {
    const t = templates.get(id);
    if (!t) throw new RequesterError("unknown_template", `no template ${id}`);
    return t;
  };
  const rowsOf = (b: BatchBody) => {
    const t = template(b.template);
    return { t, ...parseRows(t, b.format, b.text, config.peminta.teks_maks_aksara, config.kelompok_butir_maks) };
  };

  app.post<{ Body: { name: string } }>(
    "/api/requesters",
    { schema: { body: { type: "object", required: ["name"], additionalProperties: false, properties: { name: { type: "string" } } } } },
    async (req, reply) => {
      try {
        const r = createRequester(db, req.body.name, now());
        return reply.code(201).send({ token: r.token, name: r.name });
      } catch (e) {
        return fail(reply, e);
      }
    },
  );

  app.get("/api/requester", async (req, reply) => {
    const r = auth(req, reply);
    if (!r) return reply;
    const p = config.peminta;
    return {
      name: r.name,
      balance: balance(db, account.requester(r.id)),
      withdrawable: withdrawable(db, r.id),
      batches: batchBoards(db, r.id),
      templates: [...templates.values()].map((t) => ({ id: t.id, kind: t.jenis, columns: csvColumns(t), gold: t.emas.length, samples: sampleLines(t, p.contoh_butir) })),
      defaultKind: p.templat_lalai,
      limits: {
        payMinCkb: p.bayaran_min_ckb,
        payMaxCkb: p.bayaran_maks_ckb,
        payDefaultCkb: config.bayaran_tugasan_ckb,
        redundancyMax: p.lebihan_maks,
        redundancyDefault: config.lebihan_lalai,
        sampleRedundancy: Math.min(p.contoh_lebihan, p.lebihan_maks),
        itemsMax: config.kelompok_butir_maks,
        charsMax: p.teks_maks_aksara,
        feePercent: config.yuran_platform_peratus,
        taskSize: config.pertimbangan_setiap_tugasan,
        demoCreditCkb: config.kredit_demo_ckb,
        invoiceMinCkb: p.invois_min_ckb,
        invoiceMaxCkb: p.invois_maks_ckb,
        withdrawMinCkb: p.keluar_min_ckb,
      },
      fiber: !!fiber,
    };
  });

  app.post("/api/requester/demo-credit", async (req, reply) => {
    const r = auth(req, reply);
    if (!r) return reply;
    try {
      return { balance: grantDemoCredit(db, config, r.id, now()) };
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.get("/api/requester/invoices", async (req, reply) => {
    const r = auth(req, reply);
    if (!r) return reply;
    const invoices = await refreshFundingInvoices(db, fiber, r.id, now());
    return { invoices, balance: balance(db, account.requester(r.id)) };
  });

  app.post<{ Body: { ckb: number } }>(
    "/api/requester/invoices",
    { schema: { body: { type: "object", required: ["ckb"], additionalProperties: false, properties: { ckb: { type: "number" } } } } },
    async (req, reply) => {
      const r = auth(req, reply);
      if (!r) return reply;
      if (!fiber) return reply.code(503).send({ error: "fiber_unavailable", message: "the platform Fiber node is not connected" });
      try {
        return reply.code(201).send(await issueFundingInvoice(db, config, fiber, r.id, req.body.ckb, now()));
      } catch (e) {
        return fail(reply, e);
      }
    },
  );

  app.get("/api/requester/withdrawals", async (req, reply) => {
    const r = auth(req, reply);
    if (!r) return reply;
    const withdrawals = await refreshWithdrawals(db, config, fiber, r.id, now());
    return { withdrawals, balance: balance(db, account.requester(r.id)), withdrawable: withdrawable(db, r.id) };
  });

  app.post<{ Body: { invoice: string } }>(
    "/api/requester/withdrawals",
    { schema: { body: { type: "object", required: ["invoice"], additionalProperties: false, properties: { invoice: { type: "string", maxLength: 4096 } } } } },
    async (req, reply) => {
      const r = auth(req, reply);
      if (!r) return reply;
      if (!fiber) return reply.code(503).send({ error: "fiber_unavailable", message: "the platform Fiber node is not connected" });
      try {
        const w = await startWithdrawal(db, config, fiber, r.id, req.body.invoice, now());
        return reply.code(201).send({ withdrawal: w, balance: balance(db, account.requester(r.id)), withdrawable: withdrawable(db, r.id) });
      } catch (e) {
        return fail(reply, e);
      }
    },
  );

  app.post<{ Body: BatchBody }>("/api/requester/preview", { bodyLimit: bodyLimit(config), schema: { body: batchBody } }, async (req, reply) => {
    const r = auth(req, reply);
    if (!r) return reply;
    try {
      const { items, problems } = rowsOf(req.body);
      const { pay, redundancy } = batchTerms(config, req.body);
      return { ...costPreview(config, items.length, pay, redundancy), problems: problems.slice(0, 20), problemCount: problems.length, sample: items.slice(0, 3) };
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.post<{ Body: BatchBody }>("/api/requester/batches", { bodyLimit: bodyLimit(config), schema: { body: batchBody } }, async (req, reply) => {
    const r = auth(req, reply);
    if (!r) return reply;
    try {
      const { t, items, problems } = rowsOf(req.body);
      if (problems.length) return reply.code(422).send({ error: "rows_invalid", problems: problems.slice(0, 20), problemCount: problems.length });
      const id = createBatch(db, config, r.id, t, { name: req.body.name, payCkb: req.body.payCkb, redundancy: req.body.redundancy }, items, now());
      return reply.code(201).send(batchBoards(db, r.id).find((b) => b.id === id));
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.post<{ Params: { id: number }; Body: { action: BatchAction } }>(
    "/api/requester/batches/:id/status",
    {
      schema: {
        params: { type: "object", required: ["id"], properties: { id: { type: "integer", minimum: 1 } } },
        body: { type: "object", required: ["action"], additionalProperties: false, properties: { action: { type: "string", enum: ["launch", "pause", "end"] } } },
      },
    },
    async (req, reply) => {
      const r = auth(req, reply);
      if (!r) return reply;
      try {
        setBatchStatus(db, config, r.id, req.params.id, req.body.action, now());
        return batchBoards(db, r.id).find((b) => b.id === req.params.id);
      } catch (e) {
        return fail(reply, e);
      }
    },
  );

  // The on-screen results table: the export's rows plus the scripted live check's votes, marked (never in the export).
  app.get<{ Params: { id: number } }>(
    "/api/requester/batches/:id/results",
    { schema: { params: { type: "object", required: ["id"], properties: { id: { type: "integer", minimum: 1 } } } } },
    async (req, reply) => {
      const r = auth(req, reply);
      if (!r) return reply;
      const b = db.prepare("select id from batches where id = ? and requester_id = ?").get(req.params.id, r.id);
      if (!b) return reply.code(404).send({ error: "not_found" });
      return reply.header("cache-control", "no-store").send({ items: itemResults(db, req.params.id, { scripted: true }) });
    },
  );

  app.get<{ Params: { id: number }; Querystring: { format?: "jsonl" | "csv" } }>(
    "/api/requester/batches/:id/export",
    {
      schema: {
        params: { type: "object", required: ["id"], properties: { id: { type: "integer", minimum: 1 } } },
        querystring: { type: "object", additionalProperties: false, properties: { format: { type: "string", enum: ["jsonl", "csv"] } } },
      },
    },
    async (req, reply) => {
      const r = auth(req, reply);
      if (!r) return reply;
      const b = db.prepare("select id from batches where id = ? and requester_id = ?").get(req.params.id, r.id);
      if (!b) return reply.code(404).send({ error: "not_found" });
      const results = itemResults(db, req.params.id);
      const csv = req.query.format === "csv";
      return reply
        .header("content-disposition", `attachment; filename="sesen-batch-${req.params.id}.${csv ? "csv" : "jsonl"}"`)
        .type(csv ? "text/csv; charset=utf-8" : "application/x-ndjson; charset=utf-8")
        .send(csv ? exportCsv(results) : exportJsonl(results));
    },
  );
}
