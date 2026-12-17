import type { ReactNode } from "react";
import { useT } from "../lib/i18n";

/** Details a worker can skip: native disclosure, so it works with a keyboard and keeps the screen short. */
export function More({ children }: { children: ReactNode }) {
  const { t } = useT();
  return (
    <details className="more">
      <summary>{t("more")}</summary>
      <div className="more-body small quiet">{children}</div>
    </details>
  );
}
