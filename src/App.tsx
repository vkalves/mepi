import { useEffect, useState } from "react";
import Admin from "./pages/Admin";
import Home from "./pages/Home";

function isAdminPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return clean === "/admin" || clean.startsWith("/admin/");
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", syncPath);
    return () => window.removeEventListener("popstate", syncPath);
  }, []);

  if (isAdminPath(pathname)) {
    return <Admin />;
  }

  return <Home />;
}
