// Payment proofs page for the evidence site (docs/decisions/0037-paid-preimages-public.md). The rows come from
// apps/web/public/evidence/proofs.json, written by scripts/export-proofs.sh from the live database; the page's script
// (scripts/evidence-proofs.js, copied as proofs.js at build time) hashes each preimage in the reader's browser.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const HEX32 = /^0x[0-9a-f]{64}$/;
const utc = (ms) => new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";
const ckb = (shannons) => `${(shannons / 1e8).toLocaleString("en-GB", { maximumFractionDigits: 8 })} CKB`;

/** The export, checked: every row must carry a 32-byte payment hash and preimage. Null when there is no export yet. */
export function readProofs(root, outDir, cfg) {
  const file = join(outDir ?? join(root, "apps/web/public/evidence"), cfg.data);
  if (!existsSync(file)) return null;
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(data.proofs) || data.count !== data.proofs.length) throw new Error(`${cfg.data}: count does not match the rows`);
  for (const p of data.proofs) {
    if (!HEX32.test(p.paymentHash) || !HEX32.test(p.preimage)) throw new Error(`${cfg.data}: a row without a 32-byte hash and preimage`);
  }
  return data;
}

export function proofsBody(data, cfg) {
  const rows = (data?.proofs ?? [])
    .map(
      (p) => `<tr data-hash="${esc(p.paymentHash)}" data-preimage="${esc(p.preimage)}">
<td>${esc(utc(p.paidAt))}${p.automated ? ' <span class="tag">scripted</span>' : ""}</td>
<td>${esc(ckb(p.amount))}</td>
<td class="hex"><span class="k">Payment hash</span><code>${esc(p.paymentHash)}</code><span class="k">Preimage</span><code>${esc(p.preimage)}</code></td>
<td><button type="button" class="check">Check</button><output class="out"></output></td>
</tr>`,
    )
    .join("\n");
  const scripted = (data?.proofs ?? []).filter((p) => p.automated).length;
  const count = data
    ? `<p class="quiet">${data.count} paid tasks, exported from the platform's database at ${esc(utc(data.exportedAt))}; ${scripted} of them came from the scripted live check and are marked “scripted”. Newer payments are on <a href="/live">the proof wall</a>, which shows each paid row's preimage with the same check.</p>`
    : `<p class="quiet">No export yet.</p>`;
  return `<main class="doc proofs">
<article class="prose">
<h1>${esc(cfg.title)}</h1>
<p class="lede">${esc(cfg.lede)}</p>
${count}
<p class="proofs-all"><button type="button" class="check-all">Check every row</button> <output class="all-out" aria-live="polite"></output></p>
<p class="quiet">The same rows as JSON are in <code>${esc(cfg.data)}</code>, in the same folder as this page.</p>
</article>
<table class="proof-table">
<thead><tr><th scope="col">Paid at</th><th scope="col">Amount</th><th scope="col">Payment hash and preimage</th><th scope="col">sha256 check</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
<p><a href="./">All evidence</a></p>
</main>`;
}
