import { useState, type ChangeEvent } from "react";
import { useT } from "../lib/i18n";
import { restoreRecovery } from "../lib/wallet";

/**
 * Restore from a recovery file (PRD 3.1 step 4): shown on the start form, before this page starts a node. The file
 * is read in the browser; its keys and session go into this device's storage and the page reloads to use them.
 */
export function RestoreLink({ network }: { network: string }) {
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    const err = await restoreRecovery(await file.text(), network).catch(() => "not_json" as const);
    if (err) {
      setError(err);
      return;
    }
    window.location.reload();
  };

  return (
    <div className="restore">
      {/* The label is the tap target; the file input inside it stays out of sight. */}
      <label className="job-leave restore-pick">
        {t("restore.open")}
        <input type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => void pick(e)} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {t(`restore.errors.${error}`)}
        </p>
      )}
    </div>
  );
}
