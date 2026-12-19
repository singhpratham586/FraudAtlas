import { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  TriangleAlert,
  Network,
  Activity,
  Database,
  ScanLine,
  FlaskConical,
  IndianRupee,
  ShieldAlert,
  BookOpen,
} from "lucide-react";
import { useNavigate, Link } from "react-router-dom";
import { Brand, Theme } from "../components/Navbar";
import { useAuth } from "../context/AuthContext";
import { LoginModal } from "../components/LoginModal";
import { NetworkHero3D } from "../components/NetworkHero3D";

export const money = (value: number) =>
  "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 0 });
export function Spark({ values }: { values: number[] }) {
  const min = Math.min(...values),
    range = Math.max(...values) - min || 1;
  const points = values
    .map((v, i) =>
      [(i * 110) / (values.length - 1), 29 - ((v - min) * 26) / range].join(
        ",",
      ),
    )
    .join(" ");
  return (
    <svg viewBox="0 0 110 32" aria-hidden="true">
      <polygon
        fill="currentColor"
        opacity=".09"
        points={"0,32 " + points + " 110,32"}
      />
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}
export function LandingPage() {
  const [login, set] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [data, read] = useState<{
    daily: number[][];
    risk: number;
    amount: number;
  }>();
  const { signIn, user, checking } = useAuth(),
    nav = useNavigate();
  useEffect(() => {
    fetch("/api/public/snapshot")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(read)
      .catch(() => fail("The dataset is temporarily unavailable."));
  }, []);
  async function enter(path = "/dashboard") {
    wait(true);
    fail("");
    try {
      if (!user) await signIn("demo");
      nav(path);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="landing">
      <header>
        <div className="wrap">
          <Brand />
          <nav>
            <a href="#platform">Platform</a>
            <a href="#models">Detection models</a>
            <a href="#method">Methodology</a>
          </nav>
          <div className="actions">
            <Theme />
            {!user && <button onClick={() => set(true)}>Sign in</button>}
            <button
              disabled={busy || checking}
              onClick={() => enter()}
              className="secondary"
            >
              {user ? "Workspace" : "Launch demo"}
              <ArrowUpRight />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <div className="intro">
            <div className="tag">
              <span /> UPI FRAUD INTELLIGENCE
            </div>
            <h1>
              Intelligent
              <br />
              Transaction
              <br />
              <em>
                Risk Analytics<span>.</span>
              </em>
            </h1>
            <p>
              Trace UPI payments, uncover suspicious patterns and investigate
              fraud signals with three explainable detection models.
            </p>
            <div className="cta">
              <button
                disabled={busy || checking}
                className="primary"
                onClick={() => enter()}
              >
                {busy
                  ? "Opening…"
                  : user
                    ? "Open dashboard"
                    : "Explore dashboard"}{" "}
                <ArrowRight />
              </button>
              <a className="secondary" href="#method">
                <BookOpen />
                Methodology
              </a>
            </div>
            <small>
              <ShieldCheck />
              Synthetic data only <i /> Decision-support demo
            </small>
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="planet">
            <NetworkHero3D />
            {data && (
              <button className="float alert" onClick={() => enter("/alerts")}>
                <span className="glow">
                  <ShieldAlert />
                </span>
                <span>
                  High-risk payment<b>{money(data.amount)}</b>
                </span>
                <strong>
                  {data.risk}
                  <small>/100</small>
                </strong>
              </button>
            )}
            <button className="float net" onClick={() => enter("/network")}>
              <Network />
              <span>
                Transaction network<b>Explore connections ↗</b>
              </span>
            </button>
          </div>
        </section>
        {data && (
          <section className="strip" aria-label="Synthetic dataset summary">
            {[
              "Transactions",
              "Total value",
              "Flagged payments",
              "Flagged value",
            ].map((name, i) => {
              const v = data.daily.map((d) => d[i]),
                sum = v.reduce((a, b) => a + b, 0);
              const Icon = [Activity, IndianRupee, TriangleAlert, ScanLine][i];
              return (
                <div key={name}>
                  <span>
                    <Icon />
                    {name}
                  </span>
                  <div>
                    <b>{i % 2 ? money(sum) : sum.toLocaleString("en-IN")}</b>
                    <Spark values={v} />
                  </div>
                </div>
              );
            })}
          </section>
        )}
        <section id="platform" className="below">
          <span className="eyebrow">Platform</span>
          <h2>Follow a payment from signal to review.</h2>
          <div className="trio">
            {(
              [
                [
                  "Transaction explorer",
                  "Search payments and inspect the evidence behind every risk score.",
                  "/transactions",
                  Activity,
                ],
                [
                  "Network explorer",
                  "Trace connected senders, recipients and unusual payment clusters.",
                  "/network",
                  Network,
                ],
                [
                  "Investigation centre",
                  "Prioritise high-risk payments and record your decision.",
                  "/alerts",
                  ShieldAlert,
                ],
              ] as const
            ).map(([name, copy, path, Icon]) => (
              <button key={name} onClick={() => enter(path)}>
                <Icon />
                <b>{name} ↗</b>
                <p>{copy}</p>
              </button>
            ))}
          </div>
        </section>
        <section className="below" id="models">
          <span className="eyebrow">Detection models</span>
          <h2>Three ways to spot unusual behaviour.</h2>
          <div className="trio">
            {(
              [
                [
                  "Interquartile range",
                  "Find payments above the upper fence of the reference distribution.",
                  ScanLine,
                ],
                [
                  "Isolation Forest",
                  "Detect unusual combinations of spending, frequency and timing.",
                  Network,
                ],
                [
                  "Time series",
                  "Compare activity with prior spending and short-window velocity.",
                  Activity,
                ],
              ] as const
            ).map(([name, copy, Icon]) => (
              <button key={name} onClick={() => enter("/detection-lab")}>
                <Icon />
                <b>{name} ↗</b>
                <p>{copy}</p>
              </button>
            ))}
          </div>
        </section>
        <section className="below" id="method">
          <span className="eyebrow">Methodology</span>
          <h2>How the scores work</h2>
          <p>
            We train on 4,000 synthetic payments, calibrate on a separate 2,000
            and evaluate on an independent dataset. Injected scenario labels
            measure performance. They never enter model training. Scores from 60
            to 100 enter the alert queue.
          </p>
          <button className="secondary" onClick={() => enter("/methodology")}>
            Read methodology <ArrowRight />
          </button>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <small>Synthetic decision support · No live bank connections</small>
      </footer>
      {login && (
        <LoginModal
          close={() => set(false)}
          success={() => nav("/dashboard")}
        />
      )}
    </div>
  );
}
