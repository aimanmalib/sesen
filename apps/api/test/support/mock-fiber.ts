import { createHash } from "node:crypto";
import type { ChannelInfo, FiberAdapter, ParsedInvoice, PaymentStatus } from "../../src/fiber.js";

/**
 * Test stand-in for both ends of a hold invoice: the worker's browser node (newInvoice / settle / cancel) and the
 * platform node the API talks to (parseInvoice / sendPayment / getPayment). It enforces the one rule that matters:
 * an invoice settles only with the preimage whose sha256 is its payment hash.
 */
interface Inv extends ParsedInvoice {
  state: "Open" | "Received" | "Paid" | "Cancelled";
}

export class MockFiber implements FiberAdapter {
  readonly kind = "mock";
  readonly invoices = new Map<string, Inv>();
  readonly payments = new Map<string, PaymentStatus>();
  /**
   * Set to make the next sendPayment report this status. The default is "Created": fnn v0.10.1 answers send_payment
   * with Created while it starts routing (measured, spike/p0/results), not Inflight.
   */
  nextSendStatus: PaymentStatus | null = null;
  /** Milliseconds sendPayment waits before answering, like a real node routing a payment. */
  sendDelayMs = 0;

  newInvoice(p: { amount: number; paymentHash: string; payeePubkey: string; currency?: string }): string {
    const inv: Inv = { amount: p.amount, paymentHash: p.paymentHash, payeePubkey: p.payeePubkey, currency: p.currency ?? "Fibt", state: "Open" };
    this.invoices.set(p.paymentHash, inv);
    return "mockinv:" + Buffer.from(JSON.stringify({ h: p.paymentHash })).toString("base64url");
  }

  settle(paymentHash: string, preimage: string): void {
    const inv = this.invoices.get(paymentHash);
    if (!inv || inv.state !== "Received") throw new Error(`cannot settle invoice in state ${inv?.state ?? "missing"}`);
    const h = "0x" + createHash("sha256").update(Buffer.from(preimage.replace(/^0x/, ""), "hex")).digest("hex");
    if (h !== paymentHash) throw new Error("preimage does not match payment hash");
    inv.state = "Paid";
    this.payments.set(paymentHash, "Success");
  }

  cancel(paymentHash: string): void {
    const inv = this.invoices.get(paymentHash);
    if (!inv || inv.state === "Paid") throw new Error("cannot cancel");
    inv.state = "Cancelled";
    if (this.payments.has(paymentHash)) this.payments.set(paymentHash, "Failed");
  }

  async parseInvoice(invoice: string): Promise<ParsedInvoice> {
    const m = /^mockinv:(.+)$/.exec(invoice);
    if (!m?.[1]) throw new Error("not an invoice");
    const { h } = JSON.parse(Buffer.from(m[1], "base64url").toString()) as { h: string };
    const inv = this.invoices.get(h);
    if (!inv) throw new Error("unknown invoice");
    return { amount: inv.amount, paymentHash: inv.paymentHash, payeePubkey: inv.payeePubkey, currency: inv.currency };
  }

  async sendPayment(invoice: string): Promise<{ status: PaymentStatus }> {
    const { paymentHash } = await this.parseInvoice(invoice);
    if (this.sendDelayMs > 0) await new Promise((r) => setTimeout(r, this.sendDelayMs));
    const inv = this.invoices.get(paymentHash) as Inv;
    const status = this.nextSendStatus ?? "Created";
    this.nextSendStatus = null;
    if (status === "Created" || status === "Inflight") inv.state = "Received";
    this.payments.set(paymentHash, status);
    return { status };
  }

  async getPayment(paymentHash: string): Promise<{ status: PaymentStatus } | null> {
    const s = this.payments.get(paymentHash);
    return s ? { status: s } : null;
  }

  /** Channels the platform node has, keyed by the peer's pubkey (no 0x). */
  readonly channels = new Map<string, ChannelInfo>();

  async channelWith(peerPubkey: string): Promise<ChannelInfo | null> {
    return this.channels.get(peerPubkey.toLowerCase().replace(/^0x/, "")) ?? null;
  }
}
