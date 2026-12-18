/**
 * The check a judge can run on the proof wall (ADR 0037): a paid task's preimage is 32 bytes whose sha256 is its
 * payment hash. Computed in the browser with Web Crypto, so the answer does not come from Sesen's server.
 */
const HEX = /^0x([0-9a-f]{2})+$/i;

function bytesOf(hex: string): Uint8Array<ArrayBuffer> {
  if (!HEX.test(hex)) throw new Error("not a 0x-prefixed hex string");
  const out = new Uint8Array(new ArrayBuffer((hex.length - 2) / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(2 + i * 2, 4 + i * 2), 16);
  return out;
}

export async function sha256Hex(hex: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytesOf(hex));
  return "0x" + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** True when sha256(preimage) equals the payment hash; false for any mismatch or a value that is not hex. */
export async function preimageMatches(preimage: string, paymentHash: string): Promise<boolean> {
  try {
    return (await sha256Hex(preimage)) === paymentHash.toLowerCase();
  } catch {
    return false;
  }
}
