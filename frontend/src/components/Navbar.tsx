import {
  Activity,
  Bell,
  Network,
  FlaskConical,
  BarChart3,
  Database,
  SlidersHorizontal,
  BookOpen,
  Layers,
  Menu,
  X,
  LogOut,
  Sun,
  Moon,
  ArrowUpRight,
  LayoutDashboard,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";

export function Brand() {
  return (
    <Link className="brand" to="/">
      <img src="/favicon.svg" alt="" />
      FraudAtlas
    </Link>
  );
}
export function Theme() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button className="icon" onClick={toggleTheme} aria-label="Toggle theme">
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}
const sections = [
  [
    ["Dashboard", "dashboard", LayoutDashboard],
    ["Transactions", "transactions", Activity],
    ["Alerts", "alerts", Bell],
    ["Network", "network", Network],
  ],
  [
    ["Detection lab", "detection-lab", FlaskConical],
    ["What-if simulator", "playground", SlidersHorizontal],
    ["Business impact", "business-impact", BarChart3],
    ["SQL insights", "sql-insights", Database],
  ],
  [
    ["Datasets", "datasets", Layers],
    ["Methodology", "methodology", BookOpen],
  ],
] as const;
export function Navbar() {
  const [open, set] = useState(false);

  const { user, logout } = useAuth();
  return (
    <>
      <div className="bar">
        <button
          className="icon mobile"
          aria-label="Menu"
          onClick={() => set(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <Brand />
        <span className="sample">Synthetic demo</span>
        <Theme />
        <button
          className="icon"
          aria-label="Sign out"
          title="Sign out"
          onClick={async () => {
            try {
              await logout();
            } catch {
              alert("Sign out failed. Please retry.");
            }
          }}
        >
          <LogOut />
        </button>
      </div>
      <aside className={open ? "open" : ""}>
        <Brand />
        {sections.map((g, i) => (
          <section key={i}>
            <span className="eyebrow">
              {["Monitor", "Analyse", "Resources"][i]}
            </span>
            {g.map(([label, path, Icon]) => (
              <NavLink key={path} onClick={() => set(false)} to={"/" + path}>
                <Icon />
                {label}
              </NavLink>
            ))}
          </section>
        ))}
        <div className="profile">
          <b>{user?.full_name}</b>
          <small>
            {user?.role === "guest" ? "Guest session" : "Risk analyst"}
          </small>
        </div>
      </aside>
      {open && (
        <button
          aria-label="Dismiss menu"
          onClick={() => set(false)}
          className="scrim"
        />
      )}
    </>
  );
}
