import { Footer } from "./components/Footer";
import { Guide } from "./components/Guide";
import { Header } from "./components/Header";
import { usePath } from "./lib/route";
import { useTheme } from "./lib/theme";
import { Admin } from "./pages/Admin";
import { Home } from "./pages/Home";
import { How } from "./pages/How";
import { Live } from "./pages/Live";
import { Notice } from "./pages/Notice";
import { Real } from "./pages/Real";
import { Request } from "./pages/Request";
import { Work } from "./pages/Work";

const PAGES: Record<string, () => React.JSX.Element> = {
  "/": Home,
  "/work": Work,
  "/request": Request,
  "/live": Live,
  "/how": How,
  "/real": Real,
  "/admin": Admin,
};

export function App() {
  const path = usePath();
  const [theme, toggleTheme] = useTheme();
  const Page = PAGES[path.replace(/(.)\/$/, "$1")];
  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <Guide path={path} />
      <main id="main">{Page ? <Page /> : <Notice k="notFound" />}</main>
      <Footer />
    </>
  );
}
