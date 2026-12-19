import { useState, useEffect } from "react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { Analytics } from "./DashboardPage";
import type { EvaluateSheetResponse, DataQualityReport } from "../types";

export function DatasetsPage() {
  const { user } = useAuth();
  const [result, set] = useState<EvaluateSheetResponse>(),
    [quality, q] = useState<DataQualityReport>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [save, keep] = useState(false);
  useEffect(() => {
    api
      .getDataQualityReport()
      .then(q)
      .catch((e) => fail(e.message));
  }, []);
  async function run(promise: Promise<EvaluateSheetResponse>) {
    wait(true);
    fail("");
    set(undefined);
    try {
      set(await promise);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="analytics">
      <h1>Datasets</h1>
      {quality && (
        <section className="panel">
          <h2>
            Reference dashboard · {quality.total_records.toLocaleString()} rows
          </h2>
          <p>
            {quality.integrity_score_pct}% complete ·{" "}
            {quality.duplicate_records} duplicates · {quality.unique_senders}{" "}
            senders · {quality.unique_receivers} recipients
          </p>
          <a
            className="link"
            download="quality.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(quality, null, 2))
            }
          >
            Download quality report ↓
          </a>
        </section>
      )}
      <div className="charts">
        <form
          className="panel form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget).get("sheet") as File;
            if (f.size > 2000000) return fail("Choose a file up to 2 MB.");
            const reader = new FileReader();
            reader.onload = () =>
              run(
                api.evaluateSheet({
                  filename: f.name,
                  file_base64: String(reader.result),
                  persist_to_db: save,
                }),
              );
            reader.onerror = () => fail("Cannot read this file.");
            reader.readAsDataURL(f);
          }}
        >
          <h2>Evaluate a spreadsheet</h2>
          <p>
            Use synthetic data only. Include Amount, Timestamp, Sender ID and
            Receiver ID. UTF-8 CSV or XLSX up to 2 MB and 5,000 rows.
          </p>
          <a href={api.getSampleSheetUrl()} className="link">
            Download sample CSV ↓
          </a>
          <input
            required
            aria-label="Upload spreadsheet"
            type="file"
            name="sheet"
            accept=".csv,.xlsx"
          />
          {user?.role === "analyst" ? (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => keep(e.target.checked)}
                />{" "}
                Replace my saved report and preview
              </label>
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => run(api.saved())}
              >
                Open saved report
              </button>
            </>
          ) : (
            <p>Guest reports last until you leave this page.</p>
          )}
          <button disabled={busy} className="primary">
            Evaluate file
          </button>
        </form>
        <form
          className="panel form"
          onSubmit={(e) => {
            e.preventDefault();
            let f = new FormData(e.currentTarget);
            run(api.generate(Number(f.get("rows")), Number(f.get("seed"))));
          }}
        >
          <h2>Generate synthetic data</h2>
          <p>
            Create a separate analysis without changing your investigation
            queue.
          </p>
          <label>
            Rows
            <input
              required
              name="rows"
              type="number"
              min="100"
              max="5000"
              defaultValue={1000}
            />
          </label>
          <label>
            Random seed
            <input
              required
              name="seed"
              type="number"
              min="1"
              max="1000000000"
              defaultValue={42}
            />
          </label>
          <button disabled={busy} className="secondary">
            Generate and score
          </button>
        </form>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p>Scoring transactions…</p>}
      {result && (
        <>
          <section className="panel">
            <h2>
              {result.filename} {result.persisted_to_db ? " · Saved" : ""}
            </h2>
            <p>
              Highest scoring payments · {result.preview_transactions.length} of{" "}
              {result.total_records}
            </p>
            <div className="max-h-60 overflow-auto">
              {result.preview_transactions.map((t) => (
                <div className="legend" key={t.id}>
                  {t.id} · ₹{t.amount}
                  <b>
                    {t.risk_level} · {t.risk_score}
                  </b>
                </div>
              ))}
            </div>
          </section>
          <Analytics report data={result.dashboard_data} />
        </>
      )}
    </div>
  );
}
