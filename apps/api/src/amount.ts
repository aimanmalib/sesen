/** 1 CKB = 100,000,000 shannons. Config holds CKB; the ledger and Fiber hold whole shannons. */
export const SHANNONS_PER_CKB = 100_000_000;

export function ckbToShannons(ckb: number): number {
  const s = Math.round(ckb * SHANNONS_PER_CKB);
  if (!Number.isSafeInteger(s) || s < 0) throw new RangeError(`not a valid CKB amount: ${ckb}`);
  return s;
}

/** Platform fee on a task payment, rounded to whole shannons. */
export function feeFor(payShannons: number, feePercent: number): number {
  return Math.round((payShannons * feePercent) / 100);
}
