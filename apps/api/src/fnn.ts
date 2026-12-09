import { randomBytes } from "node:crypto";
import type { ChannelInfo, FiberAdapter, InvoiceStatus, NodeSummary, ParsedInvoice, PaymentStatus } from "./fiber.js";

/**
 * The real Fiber adapter: JSON-RPC to the platform's fnn v0.10.1 over the private docker network (PRD 5.1).
 * Amounts arrive as 0x-hex shannons and are returned as numbers; a testnet amount fits easily in a double.
 */
export class FnnRpcError extends Error {
  override name = "FnnRpcError";
  constructor(
    readonly method: string,
    readonly code: number | null,
    message: string,
  ) {
    super(`${method}: ${message}`);
  }
}

interface RawInvoice {
  currency: string;
  amount?: string | null;
  data: { payment_hash: string; attrs: Record<string, unknown>[] };
}

interface RawChannel {
  channel_id: string;
  channel_outpoint: string | null;
  pubkey: string;
  state: { state_name: string };
  local_balance: string;
  remote_balance: string;
}

const INVOICE_STATUSES: readonly InvoiceStatus[] = ["Open", "Received", "Paid", "Cancelled", "Expired"];
const STATUSES: readonly PaymentStatus[] = ["Created", "Inflight", "Success", "Failed"];

function hexToNumber(hex: string | null | undefined): number {
  return hex ? Number(BigInt(hex)) : 0;
}

function payeeOf(attrs: Record<string, unknown>[]): string {
  for (const a of attrs) {
    if (typeof a.payee_public_key === "string") return a.payee_public_key.toLowerCase().replace(/^0x/, "");
  }
  return "";
}

function statusOf(method: string, raw: unknown): PaymentStatus {
  if (typeof raw === "string" && (STATUSES as readonly string[]).includes(raw)) return raw as PaymentStatus;
  throw new FnnRpcError(method, null, `unexpected payment status ${JSON.stringify(raw)}`);
}

export class FnnAdapter implements FiberAdapter {
  readonly kind = "fnn";
  private nextId = 1;

  constructor(
    private readonly url: string,
    private readonly timeoutMs = 30_000,
  ) {}

  async call<T>(method: string, params: unknown[]): Promise<T> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: this.nextId++, method, params }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new FnnRpcError(method, null, `HTTP ${res.status}`);
    const msg = (await res.json()) as { result?: T; error?: { code?: number; message?: string } };
    if (msg.error) throw new FnnRpcError(method, msg.error.code ?? null, msg.error.message ?? "error");
    return msg.result as T;
  }

  async parseInvoice(invoice: string): Promise<ParsedInvoice> {
    const r = await this.call<{ invoice: RawInvoice }>("parse_invoice", [{ invoice }]);
    return {
      amount: hexToNumber(r.invoice.amount),
      paymentHash: r.invoice.data.payment_hash.toLowerCase(),
      payeePubkey: payeeOf(r.invoice.data.attrs),
      currency: r.invoice.currency,
    };
  }

  async sendPayment(invoice: string): Promise<{ status: PaymentStatus }> {
    const r = await this.call<{ status: unknown }>("send_payment", [{ invoice }]);
    return { status: statusOf("send_payment", r.status) };
  }

  async getPayment(paymentHash: string): Promise<{ status: PaymentStatus } | null> {
    try {
      const r = await this.call<{ status: unknown }>("get_payment", [{ payment_hash: paymentHash }]);
      return { status: statusOf("get_payment", r.status) };
    } catch (e) {
      // fnn answers an unknown hash with an error, not an empty result.
      if (e instanceof FnnRpcError && /not found/i.test(e.message)) return null;
      throw e;
    }
  }

  async channelWith(peerPubkey: string): Promise<ChannelInfo | null> {
    const pubkey = peerPubkey.toLowerCase().replace(/^0x/, "");
    const r = await this.call<{ channels: RawChannel[] }>("list_channels", [{ pubkey }]);
    const ready = r.channels.find((c) => c.state.state_name === "ChannelReady") ?? r.channels[0];
    if (!ready) return null;
    return {
      channelId: ready.channel_id,
      state: ready.state.state_name,
      // channel_outpoint = 32-byte funding tx hash + 4-byte output index.
      fundingTxHash: ready.channel_outpoint ? ready.channel_outpoint.slice(0, 66) : null,
      localBalance: hexToNumber(ready.local_balance),
      remoteBalance: hexToNumber(ready.remote_balance),
    };
  }

  async issueInvoice(p: { amount: number; description: string; expirySeconds: number }): Promise<{ invoice: string; paymentHash: string }> {
    // The node keeps the preimage and settles by itself when paid; this process never needs it.
    const preimage = "0x" + randomBytes(32).toString("hex");
    const r = await this.call<{ invoice_address: string; invoice: RawInvoice }>("new_invoice", [
      {
        amount: "0x" + BigInt(p.amount).toString(16),
        currency: "Fibt",
        description: p.description,
        expiry: "0x" + BigInt(p.expirySeconds).toString(16),
        payment_preimage: preimage,
        hash_algorithm: "sha256",
      },
    ]);
    return { invoice: r.invoice_address, paymentHash: r.invoice.data.payment_hash.toLowerCase() };
  }

  async nodeInfo(): Promise<NodeSummary> {
    const r = await this.call<{ version?: unknown; channel_count?: unknown; peers_count?: unknown }>("node_info", []);
    return { version: String(r.version ?? ""), channelCount: countOf(r.channel_count), peersCount: countOf(r.peers_count) };
  }

  async invoiceStatus(paymentHash: string): Promise<InvoiceStatus | null> {
    try {
      const r = await this.call<{ status: unknown }>("get_invoice", [{ payment_hash: paymentHash }]);
      if (typeof r.status === "string" && (INVOICE_STATUSES as readonly string[]).includes(r.status)) return r.status as InvoiceStatus;
      throw new FnnRpcError("get_invoice", null, `unexpected invoice status ${JSON.stringify(r.status)}`);
    } catch (e) {
      if (e instanceof FnnRpcError && /not found/i.test(e.message)) return null;
      throw e;
    }
  }
}

/** fnn reports counts as 0x-hex strings; accepts a plain number too. */
function countOf(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string" && /^0x[0-9a-f]+$/i.test(v)) return Number.parseInt(v, 16);
  return 0;
}
