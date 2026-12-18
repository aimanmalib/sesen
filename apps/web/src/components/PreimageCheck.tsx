import { useState } from "react";
import { shortHash } from "../lib/hash";
import { useT } from "../lib/i18n";
import { preimageMatches } from "../lib/preimage";

type State = "idle" | "match" | "mismatch";

/** A paid task's preimage on the proof wall, with Copy and a Check that hashes it in this browser (ADR 0037). */
export function PreimageCheck({ preimage, paymentHash }: { preimage: string; paymentHash: string }) {
  const { t } = useT();
  const [state, setState] = useState<State>("idle");
  const [copied, setCopied] = useState(false);
  const check = async () => setState((await preimageMatches(preimage, paymentHash)) ? "match" : "mismatch");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preimage);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <span className="preimage" data-state={state}>
      <span className="mono" title={preimage}>
        {shortHash(preimage, 8)}
      </span>
      <span className="preimage-actions">
        <button type="button" className="preimage-btn" onClick={check}>
          {t("live.check.run")}
        </button>
        <button type="button" className="preimage-btn" onClick={copy}>
          {copied ? t("live.check.copied") : t("live.check.copy")}
        </button>
      </span>
      <span className="preimage-out small" role="status">
        {state === "match" ? t("live.check.match") : state === "mismatch" ? t("live.check.mismatch") : ""}
      </span>
    </span>
  );
}
