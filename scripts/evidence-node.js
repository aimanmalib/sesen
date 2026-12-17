/* global document */
// "Platform node now" on the evidence index (docs/decisions/0036). Copied to evidence/node-status.js at build time.
// Reads GET /api/health once on load and fills the box; the text written in the page stays when the request fails.
(async () => {
  const box = document.getElementById("node-now");
  if (!box) return;
  const set = (key, text) => {
    const el = box.querySelector(`[data-k="${key}"]`);
    if (el) el.textContent = text;
  };
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    const { node } = await res.json();
    if (!node || typeof node.reachable !== "boolean") throw new Error("no node field");
    box.dataset.state = node.reachable ? "up" : "down";
    set("state", node.reachable ? "Answering" : "Not answering right now");
    set("version", node.version ? `fnn ${node.version}` : "unknown");
    set("channels", node.channels ?? "unknown");
    set("peers", node.peers ?? "unknown");
    const at = new Date(node.checkedAt);
    set("at", Number.isNaN(at.getTime()) ? "unknown" : at.toISOString().replace("T", " ").slice(0, 19) + " UTC");
  } catch {
    box.dataset.state = "unknown";
    set("state", "Could not read /api/health from this page");
  }
})();
