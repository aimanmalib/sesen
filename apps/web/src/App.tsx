import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { usePath } from "./lib/route";
import { useTheme } from "./lib/theme";
import { Home } from "./pages/Home";
import { Notice } from "./pages/Notice";
import { Request } from "./pages/Request";
import { Work } from "./pages/Work";

export function App() {
  const path = usePath();
  const [theme, toggleTheme] = useTheme();
  const page = path === "/" ? <Home /> : path === "/work" ? <Work /> : path === "/request" ? <Request /> : <Notice k="notFound" />;
  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="main">{page}</main>
      <Footer />
    </>
  );
}
