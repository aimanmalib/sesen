import "@fontsource/figtree/latin-400.css";
import "@fontsource/figtree/latin-600.css";
import "@fontsource/figtree/latin-800.css";
import "@fontsource/geist-mono/latin-400.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/home.css";
import "./styles/home-more.css";
import "./styles/states.css";
import "./styles/work.css";
import "./styles/task.css";
import "./styles/wallet.css";
import "./styles/pilot.css";
import "./styles/request.css";
import "./styles/guide.css";
import "./styles/live.css";
import "./styles/preimage.css";
import "./styles/admin.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { I18nProvider } from "./lib/i18n";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
