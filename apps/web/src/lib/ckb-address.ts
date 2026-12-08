/**
 * CKB full-format address (RFC 0021, bech32m, format type 0x00) to the lock script it names. The withdraw step
 * closes the worker's channel to this script. Only the full format is accepted: the short and deprecated formats
 * need a table of known scripts and are refused with a clear reason instead.
 */
export interface LockScript {
  code_hash: string;
  hash_type: "data" | "type" | "data1" | "data2";
  args: string;
}

export type AddressError = "not_bech32m" | "wrong_network" | "not_full_format" | "bad_length";

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32M_CONST = 0x2bc830a3;
const HASH_TYPES: Record<number, LockScript["hash_type"]> = { 0: "data", 1: "type", 2: "data1", 4: "data2" };

function polymod(values: number[]): number {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= gen[i] as number;
  }
  return chk >>> 0;
}

const hrpExpand = (hrp: string) => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];

/** 5-bit groups to bytes; null when the padding is not zero. */
function toBytes(words: number[]): number[] | null {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  for (const w of words) {
    acc = (acc << 5) | w;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  if (bits >= 5 || (acc & ((1 << bits) - 1)) !== 0) return null;
  return out;
}

const hex = (b: number[]) => "0x" + b.map((x) => x.toString(16).padStart(2, "0")).join("");

/** Parses a typed address for the given network ("testnet" = ckt, "mainnet" = ckb). */
export function parseCkbAddress(input: string, network: string): { script: LockScript } | { error: AddressError } {
  const s = input.trim();
  if (s !== s.toLowerCase() && s !== s.toUpperCase()) return { error: "not_bech32m" };
  const lower = s.toLowerCase();
  const sep = lower.lastIndexOf("1");
  if (sep < 1 || lower.length - sep < 7) return { error: "not_bech32m" };
  const hrp = lower.slice(0, sep);
  const data = [...lower.slice(sep + 1)].map((c) => CHARSET.indexOf(c));
  if (data.some((d) => d < 0) || polymod([...hrpExpand(hrp), ...data]) !== BECH32M_CONST) return { error: "not_bech32m" };
  if (hrp !== (network === "mainnet" ? "ckb" : "ckt")) return { error: "wrong_network" };
  const bytes = toBytes(data.slice(0, -6));
  if (!bytes) return { error: "not_bech32m" };
  if (bytes[0] !== 0x00) return { error: "not_full_format" };
  const hashType = HASH_TYPES[bytes[33] ?? -1];
  if (bytes.length < 34 || !hashType) return { error: "bad_length" };
  return { script: { code_hash: hex(bytes.slice(1, 33)), hash_type: hashType, args: hex(bytes.slice(34)) } };
}
