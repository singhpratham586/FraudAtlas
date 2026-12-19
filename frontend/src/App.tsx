import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  Navigate,
  useNavigate,
} from "react-router-dom";
import { useEffect, Suspense, lazy } from "react";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Navbar } from "./components/Navbar";
import { LandingPage } from "./pages/LandingPage";
import { LoginModal } from "./components/LoginModal";
const modules = import.meta.glob<Record<string, React.ComponentType>>([
  "./pages/*.tsx",
  "!./pages/LandingPage.tsx",
]);
const paths: Record<string, string> = {
  dashboard: "Dashboard",
  transactions: "Transactions",
  alerts: "AlertCenter",
  network: "NetworkGraph",
  playground: "WhatIfPlayground",
  "detection-lab": "DetectionLab",
  "business-impact": "BusinessImpact",
  "sql-insights": "SQLInsights",
  methodology: "Methodology",
  datasets: "Datasets",
};
const screens = Object.entries(paths).map(([path, name]) => {
  const Page = lazy(async () => ({
    default: (await modules["./pages/" + name + "Page.tsx"]())[name + "Page"],
  }));
  return <Route key={path} path={"/" + path} element={<Page />} />;
});
function Shell() {
  const { pathname } = useLocation(),
    nav = useNavigate();
  const { checking, user } = useAuth();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  if (pathname === "/") return <LandingPage />;
  if (checking) return <p className="p-10">Checking your session…</p>;
  if (!user)
    return (
      <>
        <LandingPage />
        <LoginModal
          success={() => {}}
          close={() => {
            nav("/");
          }}
        />
      </>
    );
  return (
    <div className="workspace">
      <Navbar />
      <main className="desk" key={pathname}>
        <Suspense fallback={<p>Loading workspace…</p>}>
          <Routes>
            {screens}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Shell />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
