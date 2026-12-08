import { useEffect, useState } from "react";

/** Mirrors the public part of config/sesen.json served by the API at /api/config. */
export interface PublicConfig {
  mod: string;
  aset: string;
  rangkaian: string;
  bayaran_tugasan_ckb: number;
  pertimbangan_setiap_tugasan: number;
  had_masa_tugasan_s: number;
  kuiz: { soalan: number; ambang_lulus: number };
  benih_ckb: number;
  dana_pekerja_ckb: number;
  nod: { pubkey: string; alamat_wss: string; alamat_ckb: string };
  onboarding: { semak_ms: number; sabar_s: number };
  tugasan: { semak_ms: number; sabar_s: number };
  ckb_rpc_url: string;
  penjelajah_tx_url: string;
  gerbang_jemputan: boolean;
  pelancaran_awam: boolean;
  jeda: boolean;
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
