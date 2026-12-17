import { useEffect, useState } from "react";

/** Mirrors the public part of config/sesen.json served by the API at /api/config. */
export interface PublicConfig {
  mod: string;
  aset: string;
  rangkaian: string;
  // Switches
  gerbang_jemputan: boolean;
  pelancaran_awam: boolean;
  jeda: boolean;
  // Tasks
  bayaran_tugasan_ckb: number;
  pertimbangan_setiap_tugasan: number;
  yuran_platform_peratus: number;
  /** Working price for mainnet shown to requesters, an assumption (ADR 0020). */
  harga_kerja: { sen_setiap_tugasan: number; contoh_butir: number; contoh_pertimbangan: number };
  /** Most items one batch may hold. */
  kelompok_butir_maks: number;
  had_masa_tugasan_s: number;
  /** Seconds left when the task card warns that the time is running out. */
  amaran_masa_tugasan_s: number;
  kuiz: { soalan: number; ambang_lulus: number };
  tugasan: { semak_ms: number; sabar_s: number };
  dinding: { semak_ms: number; bayaran_maks: number; saluran_maks: number; papar_baris: number };
  /** Pilot survey: question ids (words in survey.q.<id>), the scale's top value, open answer length, paid tasks before it. */
  pilot: { soalan_skala: string[]; soalan_terbuka: string[]; skala_maks: number; teks_maks_aksara: number; borang_selepas_bayaran: number };
  // Wallet and the platform node
  benih_ckb: number;
  dana_pekerja_ckb: number;
  /** The channel reserve inside dana_pekerja_ckb: the worker's, returned on withdraw (ADR 0002). */
  rizab_saluran_ckb: number;
  /** Withdraw (channel close) fee rate, shannons per 1000 bytes. */
  pengeluaran_kadar_yuran: number;
  /** Typical seconds per setup step, the stall limit and the automatic retries (config onboarding, ADR 0025). */
  onboarding: {
    semak_ms: number;
    sabar_s: number;
    langkah_s?: Record<"node" | "seed" | "channel" | "ready", number>;
    macet_s?: number;
    /** How long the node may take to start on the device (s). */
    nod_sabar_s?: number;
    cuba_semula_maks?: number;
    cuba_semula_s?: number;
  };
  /** Direct channel funding from the seed wallet, one transaction for seed + channel (PRD 3.4 S2). */
  dana_luar?: { aktif: boolean };
  nod: { pubkey: string; alamat_wss: string; alamat_ckb: string };
  ckb_rpc_url: string;
  penjelajah_tx_url: string;
  penjelajah_alamat_url: string;
}

let cached: Promise<PublicConfig | null> | null = null;

function fetchConfig(): Promise<PublicConfig | null> {
  cached ??= fetch("/api/config")
    .then((r) => (r.ok ? (r.json() as Promise<PublicConfig>) : null))
    .catch(() => null);
  return cached;
}

/** null while loading or when the API cannot be reached; screens show their figure-free state then. */
export function usePublicConfig(): PublicConfig | null {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  useEffect(() => {
    let live = true;
    void fetchConfig().then((c) => live && setConfig(c));
    return () => {
      live = false;
    };
  }, []);
  return config;
}

/** Amounts are shown as CKB on testnet, never converted to a fiat currency (PRD K-15). */
export function formatCkb(amount: number, lang: string): string {
  return `${new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB", { maximumFractionDigits: 8 }).format(amount)} CKB`;
}
