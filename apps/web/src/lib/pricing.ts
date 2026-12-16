/**
 * The example evaluation batch on the landing page, worked out from config (ADR 0020). Amounts are in sen and the
 * price is the mainnet working price, an assumption; testnet amounts elsewhere stay in CKB (PRD K-15).
 */
export interface PriceInputs {
  sen_setiap_tugasan: number;
  contoh_butir: number;
  contoh_pertimbangan: number;
  pertimbangan_setiap_tugasan: number;
  yuran_platform_peratus: number;
}

export interface Batch {
  items: number;
  judgments: number;
  /** Paid judgments in one task. */
  perTask: number;
  /** Items in one task, the hidden check included. */
  itemsPerTask: number;
  tasks: number;
  senPerTask: number;
  workersSen: number;
  feePercent: number;
  feeSen: number;
  totalSen: number;
}

/**
 * One of every `pertimbangan_setiap_tugasan` items in a task is Sesen's hidden check, so a task carries one fewer paid
 * judgment. Same sum as the server's `costPreview` (apps/api/src/requesters.ts), which a test holds equal.
 */
export function paidPerTask(pertimbanganSetiapTugasan: number): number {
  return Math.max(1, pertimbanganSetiapTugasan - 1);
}

export function exampleBatch(c: PriceInputs): Batch {
  const perTask = paidPerTask(c.pertimbangan_setiap_tugasan);
  const tasks = Math.ceil((c.contoh_butir * c.contoh_pertimbangan) / perTask);
  const workersSen = tasks * c.sen_setiap_tugasan;
  const feeSen = Math.round((workersSen * c.yuran_platform_peratus) / 100);
  return {
    items: c.contoh_butir,
    judgments: c.contoh_pertimbangan,
    perTask,
    itemsPerTask: c.pertimbangan_setiap_tugasan,
    tasks,
    senPerTask: c.sen_setiap_tugasan,
    workersSen,
    feePercent: c.yuran_platform_peratus,
    feeSen,
    totalSen: workersSen + feeSen,
  };
}

/** RM with no decimals for whole ringgit, two otherwise: 49500 → «RM 495», 33 → «RM 0.33». */
export function formatRinggit(sen: number, lang: string): string {
  const whole = sen % 100 === 0;
  const n = new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(sen / 100);
  return `RM ${n}`;
}
