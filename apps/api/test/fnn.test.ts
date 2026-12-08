import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FnnAdapter, FnnRpcError } from "../src/fnn.js";

// Responses below are copied in shape from fnn v0.10.1 on testnet (8 Dec 2026): parse_invoice, get_payment for an
// unknown hash, list_channels. Values are fixtures, not recorded payments.
const HASH = "0x" + "ab".repeat(32);
const PAYEE = "02" + "b5".repeat(32);
const calls: { method: string; params: unknown[] }[] = [];
const answers: Record<string, unknown> = {
  parse_invoice: {
    result: {
      invoice: {
        currency: "Fibt",
        amount: "0x5f5e100",
        signature: "00",
        data: {
          timestamp: "0x1a253aad9d3",
          payment_hash: HASH,
          attrs: [{ description: "x" }, { expiry_time: "0x3c" }, { hash_algorithm: "sha256" }, { payee_public_key: PAYEE }],
        },
      },
    },
  },
  send_payment: { result: { payment_hash: HASH, status: "Inflight", fee: "0x0" } },
  get_payment: { error: { code: -32000, message: `InvalidParameter: Payment session not found: Hash256(${HASH})` } },
  list_channels: {
    result: {
      channels: [
        {
          channel_id: "0xa4",
          channel_outpoint: "0x" + "b7".repeat(32) + "00000000",
          pubkey: "03" + "10".repeat(32),
          state: { state_name: "ChannelReady" },
          local_balance: "0xb984fb200",
          remote_balance: "0x11e1a300",
        },
      ],
    },
  },
  node_info: { result: { status: "weird" } },
};

let server: Server;
let url: string;
beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      const msg = JSON.parse(body) as { id: number; method: string; params: unknown[] };
      calls.push({ method: msg.method, params: msg.params });
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, ...(answers[msg.method] as object) }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("fnn JSON-RPC adapter", () => {
  it("reads amount, hash, payee and currency from parse_invoice", async () => {
    const fnn = new FnnAdapter(url);
    expect(fnn.kind).toBe("fnn");
    expect(await fnn.parseInvoice("fibt1...")).toEqual({ amount: 100_000_000, paymentHash: HASH, payeePubkey: PAYEE, currency: "Fibt" });
    expect(calls.at(-1)).toEqual({ method: "parse_invoice", params: [{ invoice: "fibt1..." }] });
  });

  it("returns the payment status from send_payment", async () => {
    expect(await new FnnAdapter(url).sendPayment("fibt1...")).toEqual({ status: "Inflight" });
  });

  it("treats an unknown payment hash as no payment, not as an error", async () => {
    expect(await new FnnAdapter(url).getPayment(HASH)).toBeNull();
  });

  it("finds the channel with a peer and its funding transaction", async () => {
    const c = await new FnnAdapter(url).channelWith("0x03" + "10".repeat(32));
    expect(calls.at(-1)).toEqual({ method: "list_channels", params: [{ pubkey: "03" + "10".repeat(32) }] });
    expect(c).toEqual({ channelId: "0xa4", state: "ChannelReady", fundingTxHash: "0x" + "b7".repeat(32), localBalance: 0xb984fb200, remoteBalance: 0x11e1a300 });
  });

  it("raises other RPC errors", async () => {
    answers.get_payment = { error: { code: -32602, message: "Invalid params" } };
    await expect(new FnnAdapter(url).getPayment(HASH)).rejects.toBeInstanceOf(FnnRpcError);
  });

  it("rejects a payment status it does not know", async () => {
    answers.send_payment = { result: { status: "Pending" } };
    await expect(new FnnAdapter(url).sendPayment("x")).rejects.toThrow(/unexpected payment status/);
  });
});
