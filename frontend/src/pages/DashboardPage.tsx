import { useEffect, useState } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Activity,
  IndianRupee,
  ShieldAlert,
  ListChecks,
} from "lucide-react";
import { api } from "../services/api";
import type { DashboardData } from "../types";
import { money, Spark } from "./LandingPage";

export function DashboardPage() {
  const [data, set] = useState<DashboardData>(),
    [categories, list] = useState<string[]>([]),
    [category, pick] = useState("all"),
    [risk, level] = useState("all"),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    fail("");
    set(undefined);
    api
      .getDashboard(category, risk)
      .then((d) => {
        if (active) {
          set(d);
          if (category === "all" && risk === "all")
            list(d.category_breakdown.map((c) => c.category));
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [category, risk]);
  return (
    <div>
      <div className="sectionhead">
        <div>
          <span className="eyebrow">Overview</span>
          <h1>Risk dashboard</h1>
        </div>
        <div className="filters">
          <select
            aria-label="Merchant category"
            value={category}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="all">All categories</option>
            {categories.map((a) => (
              <option value={a} key={a}>
                {a.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <select
            aria-label="Risk tier"
            value={risk}
            onChange={(e) => level(e.target.value)}
          >
            <option value="all">All risk tiers</option>
            {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>Loading analytics…</p>
      ) : data.kpis.total_transactions ? (
        <Analytics data={data} />
      ) : (
        <p>No matching transactions. Change the filters to see more.</p>
      )}
    </div>
  );
}

export function Analytics({
  data,
  report = false,
}: {
  data: DashboardData;
  report?: boolean;
}) {
  const {
    kpis: k,
    volume_trends: days,
    high_risk_trends: risks,
    category_breakdown: cats,
  } = data;
  const [measure, set] = useState("total_count");
  const levels = ["Low", "Medium", "High", "Critical"].map((name, i) => ({
    name,
    color: ["#25c9c0", "#498bff", "#ffad49", "#ff5369"][i],
    value: risks.reduce(
      (s, d) =>
        s + Number(d[(name.toLowerCase() + "_count") as keyof typeof d]),
      0,
    ),
  }));
  const colors = ["#2ed9eb", "#568cff", "#ff6178", "#a888ff"];
  const metrics = [
    [
      "Transactions",
      k.total_transactions.toLocaleString("en-IN"),
      Activity,
      "total_count",
    ],
    [
      "Total value",
      money(k.total_transaction_value),
      IndianRupee,
      "total_amount",
    ],
    ["Flagged payments", k.flagged_transactions, ShieldAlert, "flagged_count"],
    [
      "Flagged value",
      money(k.estimated_flagged_value),
      ListChecks,
      "flagged_amount",
    ],
  ] as const;
  return (
    <div className="analytics">
      <div className="stats">
        {metrics.map(([name, value, Icon, key], i) => (
          <button
            aria-pressed={measure === key}
            onClick={() => set(key)}
            key={name}
          >
            <span>
              <Icon />
              {name}
            </span>
            <b>{value}</b>
            {days.length > 1 && (
              <div style={{ color: colors[i] }}>
                <Spark values={days.map((d) => d[key])} />
              </div>
            )}
          </button>
        ))}
      </div>
      <div className="charts">
        <section className="panel">
          <h2>{metrics.find((m) => m[3] === measure)?.[0]} by day</h2>
          <p>
            {days[0]?.date} — {days[days.length - 1]?.date}
          </p>
          <div style={{ height: 235 }}>
            <ResponsiveContainer>
              <AreaChart data={days} margin={{ top: 28, right: 10, left: -8 }}>
                <defs>
                  <linearGradient id="cyan" x2="0" y2="1">
                    <stop stopColor="#19cbe8" stopOpacity={0.45} />
                    <stop offset="1" stopColor="#19cbe8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--line)"
                  strokeDasharray="4 5"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(s) => s.slice(5)}
                  tickLine={false}
                  axisLine={false}
                  fontSize={10}
                  minTickGap={22}
                />
                <YAxis
                  tickFormatter={(n) => (n >= 1000 ? n / 1000 + "k" : n)}
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                  }}
                />
                <Area
                  name={measure.replaceAll("_", " ")}
                  dataKey={measure}
                  stroke="#10cadd"
                  strokeWidth={2}
                  fill="url(#cyan)"
                  dot={days.length < 2}
                  isAnimationActive={false}
                />
                <Area
                  name="flagged"
                  dataKey={
                    measure.startsWith("total")
                      ? measure.replace("total", "flagged")
                      : "fraud_simulated_count"
                  }
                  hide={measure.startsWith("flag")}
                  stroke="#ff5669"
                  fill="none"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {measure.startsWith("total") && (
            <small>Red shows the flagged subset</small>
          )}
        </section>
        <section className="panel">
          <h2>Risk distribution</h2>
          <div className="risk-donut">
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={levels}
                  innerRadius="68%"
                  outerRadius="90%"
                  dataKey="value"
                  stroke="none"
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {levels.map((l) => (
                    <Cell key={l.name} fill={l.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <b>
              {k.flagged_rate_pct}%<small>Flagged</small>
            </b>
          </div>
          {levels.map((l) => (
            <div key={l.name} className="legend">
              <i style={{ background: l.color }} />
              {l.name}
              <b>{l.value}</b>
            </div>
          ))}
        </section>
      </div>
      <div className="charts">
        <section className="panel">
          <h2>Merchant categories</h2>
          <p>Flagged payments as a share of each category</p>
          {cats.map((c) => (
            <div key={c.category} className="cat">
              <span>{c.category.replaceAll("_", " ")}</span>
              <div
                title={c.flagged_count + " flagged of " + c.transaction_count}
              >
                <i style={{ width: c.flagged_rate_pct + "%" }} />
              </div>
              <b>{c.flagged_rate_pct}%</b>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>Detection performance</h2>
          {k.precision_pct == null ? (
            <p>Labels unavailable for uploaded data.</p>
          ) : (
            <>
              <p>Independent synthetic labels</p>
              {Object.entries({
                Precision: k.precision_pct,
                Recall: k.recall_pct,
                "F1 score": k.f1_score_pct,
                "False positive rate": k.false_positive_rate_pct,
              }).map(([name, n]) => (
                <div className="legend score" key={name}>
                  {name}
                  <b>{n}%</b>
                </div>
              ))}
            </>
          )}
          {!report && (
            <Link to="/alerts" className="secondary">
              Review alerts <ArrowUpRight />
            </Link>
          )}
        </section>
      </div>
      <section className="panel">
        <h2>Weekly activity</h2>
        <p>Transactions per weekday and hour · Hover for counts</p>
        <div className="heat">
          {data.hourly_heatmap.map((p) => (
            <span
              key={p.day_name + p.hour}
              title={
                p.day_name +
                " " +
                p.hour +
                ":00 · " +
                p.total_count +
                " payments · " +
                p.flagged_count +
                " flagged"
              }
              style={{
                opacity:
                  0.08 +
                  (0.92 * p.total_count) /
                    Math.max(
                      1,
                      ...data.hourly_heatmap.map((h) => h.total_count),
                    ),
              }}
            />
          ))}
        </div>
        <small>Monday to Sunday ↓ &nbsp; 00:00 to 23:00 →</small>
      </section>
      <section className="panel">
        <h2>Amount distribution</h2>
        {data.amount_distribution.map((b) => (
          <div key={b.range_label} className="cat">
            <span>{b.range_label}</span>
            <div>
              <i
                style={{
                  width:
                    (100 * (b.normal_count + b.flagged_count)) /
                      k.total_transactions +
                    "%",
                }}
              />
            </div>
            <b>{b.normal_count + b.flagged_count}</b>
          </div>
        ))}
      </section>
    </div>
  );
}
