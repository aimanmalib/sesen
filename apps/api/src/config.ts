import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Repository root, found from this file's location (works from src/ under tsx and from dist/ after build). */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const DEFAULT_CONFIG_PATH = resolve(REPO_ROOT, "config", "sesen.json");

export const FIBER_LEVELS = ["unmeasured", "L1", "L2", "L3"] as const;
export type FiberLevel = (typeof FIBER_LEVELS)[number];
/** Smallest CKB cell with the default lock (61 CKB): the seed must leave change of at least this after channel funding. */
export const MIN_CELL_CKB = 61;

export interface SesenConfig {
  mod: FiberLevel;
  aset: string;
  rangkaian: "testnet";
  benih_ckb: number;
  dana_pekerja_ckb: number;
  /** Part of the worker's channel funding kept as the opener's reserve; it returns to the worker on close (ADR 0002). */
  rizab_saluran_ckb: number;
  auto_terima: {
    open_channel_auto_accept_min_ckb_funding_amount: number;
    auto_accept_channel_ckb_funding_amount: number;
  };
  bayaran_tugasan_ckb: number;
  yuran_platform_peratus: number;
  lebihan_lalai: number;
  pertimbangan_setiap_tugasan: number;
  had_masa_tugasan_s: number;
  /** Seconds left on a task when the worker is warned that its time is running out. */
  amaran_masa_tugasan_s: number;
  masa_minimum_tugasan_s: number;
  kuiz: { soalan: number; ambang_lulus: number };
  benih_had_sehari: number;
  benih_had_setiap_ip_sehari: number;
  kredit_demo_ckb: number;
  kredit_demo_had_sejam: number;
  kelompok_butir_maks: number;
  /** Working price for mainnet the landing page shows requesters, an assumption (ADR 0020): sen per task and the example batch. */
  harga_kerja: { sen_setiap_tugasan: number; contoh_butir: number; contoh_pertimbangan: number };
  /** Requester workspace limits (/request): pay per task, redundancy, item length, and Fiber funding invoices. */
  peminta: {
    bayaran_min_ckb: number;
    bayaran_maks_ckb: number;
    lebihan_maks: number;
    teks_maks_aksara: number;
    invois_min_ckb: number;
    invois_maks_ckb: number;
    invois_tamat_s: number;
    /** Smallest withdrawal of unused Fiber-funded money, and how long a payment the node never saw may stay pending. */
    keluar_min_ckb: number;
    keluar_sabar_s: number;
    /** «Load sample sentences» on the batch form: how many of the template's own items, and workers per item. */
    contoh_butir: number;
    contoh_lebihan: number;
    /** Task kind (T1, T2, T3) the batch form opens on unless this browser already passed another kind's practice quiz. */
    templat_lalai: string;
  };
  /** Fee rate the worker's node offers when it closes its channel to withdraw (shannons per 1000 bytes). */
  pengeluaran_kadar_yuran: number;
  nod: { pubkey: string; alamat_wss: string; alamat_ckb: string };
  /** Onboarding in the browser: how often it polls and how long it waits for the seed and the channel. */
  /**
   * `langkah_s`: typical seconds per setup step (measured, ADR 0025), for the remaining-time estimate; `macet_s`: a step
   * running longer than this starts setup again by itself, at most `cuba_semula_maks` times, `cuba_semula_s` apart.
   */
  onboarding: {
    semak_ms: number;
    sabar_s: number;
    langkah_s: { node: number; seed: number; channel: number; ready: number };
    macet_s: number;
    /** How long the in-browser node may take to start before setup says so and tries a new one (ADR 0027). */
    nod_sabar_s: number;
    cuba_semula_maks: number;
    cuba_semula_s: number;
  };
  /**
   * Direct channel funding (PRD 3.4 S2): the worker's node funds its channel straight from the seed wallet, so seed and
   * channel open are one transaction. `aktif` switches it on; `yuran_maks_ckb` caps the fee the seed wallet pays on top
   * of dana_pekerja_ckb; `sabar_s` is how long one worker may hold the turn, and how long a signed transaction may stay
   * unseen on chain before it counts as failed. A worker who cannot get the turn gets the separate seed instead.
   */
  dana_luar: { aktif: boolean; yuran_maks_ckb: number; sabar_s: number };
  /** One task in the browser: how often it polls its invoice and the platform, and how long it waits for a lock or a release. */
  /** sapu_kunci_s: how often the server looks again at decided tasks that still hold locked funds (ADR 0022). */
  tugasan: { semak_ms: number; sabar_s: number; sapu_kunci_s: number };
  /** Public proof wall /live (PRD 3.1 step 5): refresh period and how many rows it lists. */
  dinding: { semak_ms: number; bayaran_maks: number; saluran_maks: number; papar_baris: number };
  /** Worker wallet: how many of the worker's latest payments its history lists (the count and total cover all of them). */
  dompet: { bayaran_maks: number };
  /**
   * Daily check (scripts/daily-check.mjs): balances and seed share that raise an alert, and the live smoke's time limit
   * and tries. nod_status_cache_s: how long GET /api/health reuses its last reading of the platform node.
   */
  pantau: {
    dompet_benih_min_ckb: number;
    perbendaharaan_min_ckb: number;
    benih_amaran_peratus: number;
    asap_had_s: number;
    asap_cuba: number;
    nod_status_cache_s: number;
  };
  /**
   * Pilot survey (PRD 8.1): ids of the 1..skala_maks questions and of the open questions (their text lives in the two
   * language files under survey.q.<id>), the open answer length, and how many paid tasks come before the form.
   */
  pilot: { soalan_skala: string[]; soalan_terbuka: string[]; skala_maks: number; teks_maks_aksara: number; borang_selepas_bayaran: number };
  ckb_rpc_url: string;
  penjelajah_tx_url: string;
  penjelajah_alamat_url: string;
  gerbang_jemputan: boolean;
  pelancaran_awam: boolean;
  jeda: boolean;
}

export class ConfigError extends Error {
  override name = "ConfigError";
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function num(o: Obj, key: string, where: string, min = 0): number {
  const v = o[key];
  if (typeof v !== "number" || !Number.isFinite(v) || v < min) {
    throw new ConfigError(`${where}${key} must be a number >= ${min}`);
  }
  return v;
}
function bool(o: Obj, key: string): boolean {
  if (typeof o[key] !== "boolean") throw new ConfigError(`${key} must be true or false`);
  return o[key] as boolean;
}
function str(o: Obj, key: string, where = ""): string {
  if (typeof o[key] !== "string") throw new ConfigError(`${where}${key} must be a string`);
  return o[key] as string;
}
function onboardingConfig(onb: Obj): SesenConfig["onboarding"] {
  const st = obj(onb, "langkah_s");
  const step = (k: string) => num(st, k, "onboarding.langkah_s.");
  return {
    semak_ms: num(onb, "semak_ms", "onboarding.", 250),
    sabar_s: num(onb, "sabar_s", "onboarding.", 30),
    langkah_s: { node: step("node"), seed: step("seed"), channel: step("channel"), ready: step("ready") },
    macet_s: num(onb, "macet_s", "onboarding.", 30),
    nod_sabar_s: num(onb, "nod_sabar_s", "onboarding.", 10),
    cuba_semula_maks: num(onb, "cuba_semula_maks", "onboarding."),
    cuba_semula_s: num(onb, "cuba_semula_s", "onboarding.", 1),
  };
}

function obj(o: Obj, key: string): Obj {
  const v = o[key];
  if (!isObj(v)) throw new ConfigError(`${key} must be an object`);
  return v;
}
const ID_RE = /^[a-z][A-Za-z0-9]{0,39}$/;
function ids(o: Obj, key: string, where: string, min: number): string[] {
  const v = o[key];
  if (!Array.isArray(v) || v.length < min || v.some((x) => typeof x !== "string" || !ID_RE.test(x))) {
    throw new ConfigError(`${where}${key} must list at least ${min} ids (letters and digits, starting lower case)`);
  }
  if (new Set(v).size !== v.length) throw new ConfigError(`${where}${key} has a repeated id`);
  return v as string[];
}
function url(o: Obj, key: string): string {
  const v = str(o, key);
  if (!/^https:\/\//.test(v)) throw new ConfigError(`${key} must be an https URL`);
  return v;
}

/** Validates a parsed config object. Throws ConfigError naming the first bad key. */
export function parseConfig(raw: unknown): SesenConfig {
  if (!isObj(raw)) throw new ConfigError("config must be a JSON object");
  const mod = raw.mod;
  if (!FIBER_LEVELS.includes(mod as FiberLevel)) {
    throw new ConfigError(`mod must be one of ${FIBER_LEVELS.join(", ")}`);
  }
  if (raw.rangkaian !== "testnet") throw new ConfigError("rangkaian must be testnet (no mainnet in this build)");
  const auto = obj(raw, "auto_terima");
  const kuiz = obj(raw, "kuiz");
  const nod = obj(raw, "nod");
  const onb = obj(raw, "onboarding");
  const tug = obj(raw, "tugasan");
  const pem = obj(raw, "peminta");
  const din = obj(raw, "dinding");
  const pil = obj(raw, "pilot");
  const dom = obj(raw, "dompet");
  const pan = obj(raw, "pantau");
  const hk = obj(raw, "harga_kerja");
  const dl = obj(raw, "dana_luar");
  const cfg: SesenConfig = {
    mod: mod as FiberLevel,
    aset: str(raw, "aset"),
    rangkaian: "testnet",
    benih_ckb: num(raw, "benih_ckb", ""),
    dana_pekerja_ckb: num(raw, "dana_pekerja_ckb", ""),
    rizab_saluran_ckb: num(raw, "rizab_saluran_ckb", ""),
    auto_terima: {
      open_channel_auto_accept_min_ckb_funding_amount: num(auto, "open_channel_auto_accept_min_ckb_funding_amount", "auto_terima."),
      auto_accept_channel_ckb_funding_amount: num(auto, "auto_accept_channel_ckb_funding_amount", "auto_terima."),
    },
    bayaran_tugasan_ckb: num(raw, "bayaran_tugasan_ckb", "", Number.MIN_VALUE),
    yuran_platform_peratus: num(raw, "yuran_platform_peratus", ""),
    lebihan_lalai: num(raw, "lebihan_lalai", "", 1),
    pertimbangan_setiap_tugasan: num(raw, "pertimbangan_setiap_tugasan", "", 1),
    had_masa_tugasan_s: num(raw, "had_masa_tugasan_s", "", 1),
    amaran_masa_tugasan_s: num(raw, "amaran_masa_tugasan_s", "", 1),
    masa_minimum_tugasan_s: num(raw, "masa_minimum_tugasan_s", ""),
    kuiz: { soalan: num(kuiz, "soalan", "kuiz.", 1), ambang_lulus: num(kuiz, "ambang_lulus", "kuiz.", 1) },
    benih_had_sehari: num(raw, "benih_had_sehari", ""),
    benih_had_setiap_ip_sehari: num(raw, "benih_had_setiap_ip_sehari", ""),
    kredit_demo_ckb: num(raw, "kredit_demo_ckb", ""),
    kredit_demo_had_sejam: num(raw, "kredit_demo_had_sejam", ""),
    kelompok_butir_maks: num(raw, "kelompok_butir_maks", "", 1),
    harga_kerja: {
      sen_setiap_tugasan: num(hk, "sen_setiap_tugasan", "harga_kerja.", 1),
      contoh_butir: num(hk, "contoh_butir", "harga_kerja.", 1),
      contoh_pertimbangan: num(hk, "contoh_pertimbangan", "harga_kerja.", 1),
    },
    peminta: {
      bayaran_min_ckb: num(pem, "bayaran_min_ckb", "peminta.", Number.MIN_VALUE),
      bayaran_maks_ckb: num(pem, "bayaran_maks_ckb", "peminta.", Number.MIN_VALUE),
      lebihan_maks: num(pem, "lebihan_maks", "peminta.", 1),
      teks_maks_aksara: num(pem, "teks_maks_aksara", "peminta.", 1),
      invois_min_ckb: num(pem, "invois_min_ckb", "peminta.", Number.MIN_VALUE),
      invois_maks_ckb: num(pem, "invois_maks_ckb", "peminta.", Number.MIN_VALUE),
      invois_tamat_s: num(pem, "invois_tamat_s", "peminta.", 60),
      keluar_min_ckb: num(pem, "keluar_min_ckb", "peminta.", Number.MIN_VALUE),
      keluar_sabar_s: num(pem, "keluar_sabar_s", "peminta.", 30),
      contoh_butir: num(pem, "contoh_butir", "peminta.", 1),
      contoh_lebihan: num(pem, "contoh_lebihan", "peminta.", 1),
      templat_lalai: str(pem, "templat_lalai", "peminta."),
    },
    pengeluaran_kadar_yuran: num(raw, "pengeluaran_kadar_yuran", "", 1000),
    nod: { pubkey: str(nod, "pubkey", "nod."), alamat_wss: str(nod, "alamat_wss", "nod."), alamat_ckb: str(nod, "alamat_ckb", "nod.") },
    onboarding: onboardingConfig(onb),
    dana_luar: { aktif: bool(dl, "aktif"), yuran_maks_ckb: num(dl, "yuran_maks_ckb", "dana_luar.", Number.MIN_VALUE), sabar_s: num(dl, "sabar_s", "dana_luar.", 10) },
    tugasan: { semak_ms: num(tug, "semak_ms", "tugasan.", 100), sabar_s: num(tug, "sabar_s", "tugasan.", 10), sapu_kunci_s: num(tug, "sapu_kunci_s", "tugasan.", 10) },
    dinding: {
      semak_ms: num(din, "semak_ms", "dinding.", 1000),
      bayaran_maks: num(din, "bayaran_maks", "dinding.", 1),
      saluran_maks: num(din, "saluran_maks", "dinding.", 1),
      papar_baris: num(din, "papar_baris", "dinding.", 1),
    },
    dompet: { bayaran_maks: num(dom, "bayaran_maks", "dompet.", 1) },
    pantau: {
      dompet_benih_min_ckb: num(pan, "dompet_benih_min_ckb", "pantau."),
      perbendaharaan_min_ckb: num(pan, "perbendaharaan_min_ckb", "pantau."),
      benih_amaran_peratus: num(pan, "benih_amaran_peratus", "pantau.", 1),
      asap_had_s: num(pan, "asap_had_s", "pantau.", 60),
      asap_cuba: num(pan, "asap_cuba", "pantau.", 1),
      nod_status_cache_s: num(pan, "nod_status_cache_s", "pantau.", 1),
    },
    pilot: {
      soalan_skala: ids(pil, "soalan_skala", "pilot.", 1),
      soalan_terbuka: ids(pil, "soalan_terbuka", "pilot.", 0),
      skala_maks: num(pil, "skala_maks", "pilot.", 2),
      teks_maks_aksara: num(pil, "teks_maks_aksara", "pilot.", 1),
      borang_selepas_bayaran: num(pil, "borang_selepas_bayaran", "pilot.", 0),
    },
    ckb_rpc_url: url(raw, "ckb_rpc_url"),
    penjelajah_tx_url: url(raw, "penjelajah_tx_url"),
    penjelajah_alamat_url: url(raw, "penjelajah_alamat_url"),
    gerbang_jemputan: bool(raw, "gerbang_jemputan"),
    pelancaran_awam: bool(raw, "pelancaran_awam"),
    jeda: bool(raw, "jeda"),
  };
  if (cfg.pilot.soalan_skala.some((id) => cfg.pilot.soalan_terbuka.includes(id))) throw new ConfigError("pilot question ids must be unique across soalan_skala and soalan_terbuka");
  if (cfg.kuiz.ambang_lulus > cfg.kuiz.soalan) throw new ConfigError("kuiz.ambang_lulus cannot exceed kuiz.soalan");
  if (cfg.yuran_platform_peratus > 100) throw new ConfigError("yuran_platform_peratus must be 100 or less");
  if (cfg.amaran_masa_tugasan_s >= cfg.had_masa_tugasan_s) {
    throw new ConfigError("amaran_masa_tugasan_s must be below had_masa_tugasan_s");
  }
  if (cfg.masa_minimum_tugasan_s >= cfg.had_masa_tugasan_s) {
    throw new ConfigError("masa_minimum_tugasan_s must be below had_masa_tugasan_s");
  }
  if (cfg.peminta.bayaran_min_ckb > cfg.peminta.bayaran_maks_ckb) throw new ConfigError("peminta.bayaran_min_ckb cannot exceed peminta.bayaran_maks_ckb");
  if (cfg.peminta.invois_min_ckb > cfg.peminta.invois_maks_ckb) throw new ConfigError("peminta.invois_min_ckb cannot exceed peminta.invois_maks_ckb");
  if (cfg.lebihan_lalai > cfg.peminta.lebihan_maks) throw new ConfigError("lebihan_lalai cannot exceed peminta.lebihan_maks");
  if (cfg.rizab_saluran_ckb >= cfg.dana_pekerja_ckb) {
    throw new ConfigError("rizab_saluran_ckb must be below dana_pekerja_ckb (the rest is what the worker can spend)");
  }
  if (cfg.benih_ckb - cfg.dana_pekerja_ckb < MIN_CELL_CKB) {
    throw new ConfigError(`benih_ckb must exceed dana_pekerja_ckb by at least ${MIN_CELL_CKB} (change cell), see docs/decisions/0002`);
  }
  return cfg;
}

export function loadConfig(path = process.env.SESEN_CONFIG ?? DEFAULT_CONFIG_PATH): SesenConfig {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ConfigError(`cannot read config file ${path}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ConfigError(`config file ${path} is not valid JSON`);
  }
  return parseConfig(raw);
}

/** The part of the config the browser may see. Everything here is public by design (amounts, switches, public node address). */
export function publicConfig(c: SesenConfig) {
  return {
    mod: c.mod,
    aset: c.aset,
    rangkaian: c.rangkaian,
    bayaran_tugasan_ckb: c.bayaran_tugasan_ckb,
    pertimbangan_setiap_tugasan: c.pertimbangan_setiap_tugasan,
    yuran_platform_peratus: c.yuran_platform_peratus,
    harga_kerja: c.harga_kerja,
    kelompok_butir_maks: c.kelompok_butir_maks,
    had_masa_tugasan_s: c.had_masa_tugasan_s,
    amaran_masa_tugasan_s: c.amaran_masa_tugasan_s,
    kuiz: c.kuiz,
    benih_ckb: c.benih_ckb,
    dana_pekerja_ckb: c.dana_pekerja_ckb,
    rizab_saluran_ckb: c.rizab_saluran_ckb,
    pengeluaran_kadar_yuran: c.pengeluaran_kadar_yuran,
    nod: c.nod,
    onboarding: c.onboarding,
    dana_luar: { aktif: c.dana_luar.aktif },
    tugasan: { semak_ms: c.tugasan.semak_ms, sabar_s: c.tugasan.sabar_s },
    dinding: c.dinding,
    pilot: c.pilot,
    ckb_rpc_url: c.ckb_rpc_url,
    penjelajah_tx_url: c.penjelajah_tx_url,
    penjelajah_alamat_url: c.penjelajah_alamat_url,
    gerbang_jemputan: c.gerbang_jemputan,
    pelancaran_awam: c.pelancaran_awam,
    jeda: c.jeda,
  };
}
export type PublicConfig = ReturnType<typeof publicConfig>;
