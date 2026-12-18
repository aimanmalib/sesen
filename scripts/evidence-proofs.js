/* global document, crypto */
// Payment proofs page (docs/decisions/0037). Copied to evidence/proofs.js at build time. For each row, sha256 of the
// preimage's 32 bytes is computed here, in the reader's browser, and compared with the payment hash in the same row.
(() => {
  const bytes = (hex) => new Uint8Array(hex.slice(2).match(/../g).map((b) => parseInt(b, 16)));
  const hex = (buf) => "0x" + Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  const check = async (row) => {
    const out = row.querySelector(".out");
    const ok = hex(await crypto.subtle.digest("SHA-256", bytes(row.dataset.preimage))) === row.dataset.hash;
    row.dataset.result = ok ? "match" : "mismatch";
    out.textContent = ok ? "Matches the payment hash" : "Does not match";
    return ok;
  };
  const rows = [...document.querySelectorAll("tr[data-preimage]")];
  for (const row of rows) row.querySelector(".check")?.addEventListener("click", () => check(row));
  const all = document.querySelector(".check-all");
  all?.addEventListener("click", async () => {
    let good = 0;
    for (const row of rows) if (await check(row)) good++;
    document.querySelector(".all-out").textContent = `${good} of ${rows.length} rows match`;
  });
})();
