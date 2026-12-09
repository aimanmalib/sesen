import realStatus from "../content/real-status.json";
import { useT } from "../lib/i18n";

const ROWS = Object.entries(realStatus.rows);

/** "What is real in this build": one row per part, from content/real-status.json, text from the locale files. */
export function RealTable() {
  const { t } = useT();
  return (
    <table className="real">
      <thead>
        <tr>
          <th scope="col">{t("real.colPart")}</th>
          <th scope="col">{t("real.colState")}</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map(([r, on]) => (
          <tr key={r} data-row={r}>
            <td>{t(`real.rows.${r}.part`)}</td>
            <td className={on ? "state-on" : "state-off"}>{t(`real.rows.${r}.state`)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
