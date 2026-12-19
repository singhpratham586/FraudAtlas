<p align="center">
  <a href="https://fraudatlas.vercel.app"><img src="docs/images/brand.svg" alt="FraudAtlas · Intelligent Transaction Risk Analytics." width="100%"></a>
</p>

<p align="center">
  <strong><a href="https://fraudatlas.vercel.app">Launch demo ↗</a></strong>
  &nbsp; · &nbsp; <a href="#detection-pipeline">Detection pipeline</a>
  &nbsp; · &nbsp; <a href="#architecture">Architecture</a>
  &nbsp; · &nbsp; <a href="https://fraudatlas.vercel.app/api/docs">API reference</a>
  &nbsp; · &nbsp; <a href="#run-locally">Quick start</a>
  &nbsp; · &nbsp; <a href="docs/engineering.md">Engineering review</a>
</p>

**FraudAtlas** is a synthetic UPI risk analytics workspace. Follow a payment from its first anomaly signal to an analyst’s decision, then measure how a different threshold would change the review queue.

| Synthetic payments | Flagged for review | Detection methods | SQL investigations |
| :---: | :---: | :---: | :---: |
| **5,000** | **287** · 5.74% | **3** + ensemble | **26** approved queries |

[![FraudAtlas landing page with an interactive globe and the synthetic portfolio totals](docs/images/landing.jpg)](https://fraudatlas.vercel.app)

> **Try it without signing up.** Select **Explore dashboard** to start a guest session. This is a decision-support demonstration with no live bank connection. Use fictional records and keep financial credentials out of files and notes.

## Detection pipeline

[![A 2D flow from the ledger, a sheet or a scenario through feature validation, IQR, Isolation Forest and time series into the ensemble and three output paths](docs/images/pipeline.svg)](docs/images/pipeline.svg)

A ledger payment scoring **60 or higher** enters the analyst queue. The same scoring engine evaluates uploads and what-if inputs separately. A file produces an isolated report. An experiment returns a comparison without changing the ledger.

<details>
<summary><strong>Trace a payment through the source code</strong></summary>

| Step | Implementation | Responsibility |
| --- | --- | --- |
| 01 | [Generate](backend/app/services/data_generator.py) · [Import](backend/app/services/sheet_evaluator.py) · [Simulate](backend/app/routers/scenarios.py) | Create a synthetic history, map sheet columns or assemble a scenario. |
| 02 | [Engineer features](backend/app/services/data_generator.py) | Order events and compute sender history, rolling totals and time gaps. |
| 03 | [IQR](backend/app/services/iqr_detector.py) · [Isolation Forest](backend/app/services/isolation_forest.py) · [Time series](backend/app/services/time_series_detector.py) | Return each method’s score, flag and explanation. |
| 04 | [Score](backend/app/services/engine.py) · [Evaluate](backend/app/services/evaluation.py) | Combine signals, assign risk tiers and check labelled results. |
| 05 | [Review](backend/app/routers/investigations.py) · [Explore](frontend/src/pages/NetworkGraphPage.tsx) | Follow connections and save a private decision with its audit event. |

</details>

## Try an investigation

1. Start a guest session or use **Sign in** to create an account with a unique demo password. Registered analysts can revisit their decisions.
2. Filter the **Dashboard** by merchant category or risk tier. Compare daily payment volume with the red line showing flagged payments.
3. Open **Alerts**, choose **Investigate** and examine the risk signals. Add a note, change the review status and save. Reopen the record to see its audit trail.
4. Use **Network** to inspect connected transfers. Try **Shared recipients** to isolate clusters, then follow a payment back to its details.
5. In **What-if simulator**, compare a routine payment with a burst of transfers. Use **Business impact** to estimate how much each alert threshold would cost to investigate.

![Risk dashboard with INR totals, flagged payments, daily counts and risk distribution](docs/images/dashboard.jpg)

<details>
<summary>View the network explorer</summary>

![Directed sender and receiver graph with a selected recipient and linked payments](docs/images/network.jpg)

</details>

| Workspace | What you can do |
| --- | --- |
| Transactions and Alerts | Search, sort and page through the ledger. Inspect detection reasons, record a private decision and review earlier changes. |
| Detection lab and Methodology | Change IQR sensitivity, Isolation Forest features and contamination, or velocity thresholds. Compare precision, recall, F1 and false positives against synthetic labels. |
| SQL insights | Search and execute 26 approved analytical queries. Review the SQL, chart, results and interpretation. The API accepts catalogue IDs only. |
| Datasets | Download a sample, inspect data quality, score a CSV or XLSX workbook, or generate a separate seeded sample. |
| Business impact | Change the scoring model, threshold, review cost, recovery rate and missed-loss multiplier. Compare estimated benefits and workload. |

## Architecture

| Interface | Services | Modelling | Persistence |
| --- | --- | --- | --- |
| React · TypeScript · Vite | FastAPI · Pydantic | pandas · NumPy · scikit-learn | SQLAlchemy · Supabase PostgreSQL |

[Deployment health](https://fraudatlas.vercel.app/api/health) · [OpenAPI schema](https://fraudatlas.vercel.app/api/openapi.json)


```mermaid
flowchart TD
    UI[React + TypeScript in the browser] -->|Assets and deep links| CDN[Vercel static hosting]
    UI -->|Same-origin /api| API[FastAPI on Vercel]
    API --> G[Session validation and rate limits]
    G --> R[Transaction, investigation and reporting routes]
    R --> M[Shared pandas and scikit-learn scoring engine]
    R --> Q[Read-only SQL catalogue]
    R --> DB[(Supabase PostgreSQL)]
    Q --> DB
    S[Synthetic seed script] --> M
    S -->|Payments and scores| DB
    classDef app fill:#092638,stroke:#21cde0,color:#eef9ff
    classDef model fill:#122340,stroke:#5e94fc,color:#eef9ff
    classDef db fill:#062c2a,stroke:#25d6a0,color:#eef9ff
    class UI,API,CDN app
    class R,M,Q,G,S model
    class DB db
```

The interface uses React Router, Recharts, Tailwind CSS, Lucide and a custom canvas globe. Vercel serves the SPA and Python 3.13 function from one origin. Supabase hosts PostgreSQL in Mumbai. The app handles identity and sessions in FastAPI. No Supabase client keys are needed in the browser.

The landing globe illustrates connections. The network explorer builds its nodes and edges from the selected ledger sample. A shared recipient is a lead for review. It does not establish wrongdoing. Globe land geometry is derived from [Natural Earth](https://www.naturalearthdata.com/) via [world-atlas](https://github.com/topojson/world-atlas).

## How scoring works

The generator assigns scenario labels independently of the detectors. It simulates bursts, off-hours activity, probe-and-drain sequences, rapid changes of location and concentrated receipts. Chronological sender history excludes the current amount from its own spending baseline. Rolling totals include the current payment.

| Population | Size | Seed | Use |
| --- | ---: | ---: | --- |
| Training | 4,000 | 1000000001 | Estimate reference quartiles and fit Isolation Forest |
| Calibration | 2,000 | 1000000002 | Estimate the forest cutoff and score range |
| Evaluation | 5,000 by default | 42 by default | Score, review and evaluate held-out synthetic records |

The [shared inference function](backend/app/services/engine.py) excludes scenario tags and simulated labels before it scores a payment.

- **IQR** flags values above `Q3 + k × (Q3 − Q1)` on the selected training feature. The default uses the amount and `k = 1.5`.
- **Isolation Forest** uses 100 trees by default. Its features are amount, hourly count and spend, amount relative to prior spending and seconds since the previous payment. The lowest 3.5% tail of calibration scores sets the default cutoff. Calibration extrema scale the anomaly score to 0–100 with clipping.
- **Time series** checks hourly velocity, deviation from the sender’s previous spending, rapid large transfers and short gaps between cities.
- **Ensemble** combines the three scores with weights of 25%, 35% and 40%, respectively. One, two or three flags impose floors of 45, 70 or 88. Medium starts at 35, high at 60 and critical at 80. High and critical records enter the review queue.

The score ranks payments for review. A score of 80 does **not** mean an 80% probability of fraud. Lab experiments and hypothetical transactions leave stored reference scores unchanged.

### Reproducible demo result

At the default threshold, **150 of 171 simulated positives** reached the queue. Analysts would also review 137 false alarms, almost half the queue. The remaining 21 simulated positives fell below the threshold.

| Precision | Recall | F1 | False-positive rate |
| :---: | :---: | :---: | :---: |
| **52.26%** | **87.72%** | **65.50%** | **2.84%** |

<details>
<summary>Confusion matrix for the deployed seed-42 ledger</summary>

| Model decision | Simulated positive | Simulated negative | Total |
| --- | ---: | ---: | ---: |
| Flagged | 150 | 137 | 287 |
| Below threshold | 21 | 4,692 | 4,713 |
| **Total** | **171** | **4,829** | **5,000** |

</details>

These figures describe this generated sample only. Repeated tuning on it makes further comparisons exploratory. The results cannot establish performance on real banking data.

Business impact estimates recovered exposure from detected, labelled amounts. It subtracts all alert review costs and the weighted value of missed positives to estimate net benefit. The separate ROI uses recovered value less review costs divided by review costs. These are hypothetical scenarios.

## Run locally

Use Python 3.13 and Node.js 22 with npm. From a directory where you keep projects, run

```sh
git clone https://github.com/singhpratham586/FraudAtlas.git
cd FraudAtlas/backend
python -m venv .venv
```

Activate the environment with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in a POSIX shell. Continue in `backend`.

```sh
python -m pip install -r requirements-dev.txt
python -m scripts.generate_and_seed
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The default local database is `backend/fraudatlas.db`. The seed command initializes an empty workspace. Repeating it leaves existing investigations intact. For a fresh local data set, point `DATABASE_URL` at a new SQLite file. Production refuses SQLite.

Open a second terminal in the repository root. Start Vite with these commands.

```sh
cd frontend
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:5173) or [local API documentation](http://127.0.0.1:8000/api/docs). Vite proxies `/api` to the backend. Use the same hostname throughout a session.

### Configuration

The backend reads process variables or a local `backend/.env` based on [the example](backend/.env.example). Keep secrets out of Git and every `VITE_` variable.

| Name | Purpose |
| --- | --- |
| `APP_ENV` | Defaults to development. Use `production` on a hosted backend. Vercel also activates production mode automatically. |
| `DATABASE_URL` | Server-only SQLAlchemy connection string. Use PostgreSQL with TLS in production. |
| `ALLOWED_ORIGINS` | Comma-separated exact browser origins. Leave unset on the same-origin deployment. Wildcards are rejected. |
| `DEFAULT_DATASET_SIZE` | Initial seed size, 100–20,000. Default 5,000. |
| `RANDOM_SEED` | Initial evaluation seed, 1–1,000,000,000. Default 42. |
| `LOCAL_API` | Optional Vite development proxy target. Defaults to `http://127.0.0.1:8000`. |
| `VITE_API_URL` | Optional public same-origin path prefix. Defaults to `/api`. |
| `POSTGRES_PASSWORD` | Admin password for optional local Docker Compose PostgreSQL only. |
| `BASE_URL`, `CHROME_CHANNEL`, `SHOTS` | Optional browser test URL, installed browser channel and existing screenshot directory. |

## PostgreSQL and deployment

1. Provision an empty PostgreSQL database. Apply [the baseline migration](backend/sql/schema.sql) once as an administrator. For a local PostgreSQL alternative, supply `POSTGRES_PASSWORD` securely and run `docker compose up -d db`. Compose applies the baseline on the first initialization of its volume.
2. In an administrative psql session, run `ALTER ROLE atlas_api LOGIN;` followed by `\password atlas_api`. Use the secure password prompt. Configure the server with the application role’s connection string. For Supabase use the project’s pooled host, the role with the project suffix and `sslmode=require`.
3. From `backend` run `python -m scripts.generate_and_seed` against that database. Confirm `/api/health` reports `healthy` and `postgresql`. The health route returns 503 for an unseeded database.
4. Import the repository root into Vercel. Set `DATABASE_URL` as a sensitive production environment variable. Use separate test data for any preview. [vercel.json](vercel.json) installs and builds `frontend`, serves `frontend/dist` and routes API requests to [api/index.py](api/index.py). The root [requirements.txt](requirements.txt) pins Python dependencies. This deployment uses `bom1` with a 60-second function budget.
5. Check a direct SPA link, health, guest sign-in, a saved review after refresh and model inference. Run the browser tests against the deployed URL.

The private `atlas` schema contains `transactions`, `detection_results` and `dataset_metadata` for the shared ledger. `investigations` has a unique analyst and transaction pair. `audit_events` records each review. `users`, `sessions`, `rate_windows` and `reports` support identity, access controls and the latest saved report. All nine tables enable row-level security for the restricted API role. The API scopes private rows by the authenticated actor. See [the trust boundaries](docs/engineering.md#trust-boundaries).

`python -m scripts.schema` regenerates the baseline and the [query catalogue](backend/sql/queries.sql) from within `backend`. Review generated changes. Use a new incremental migration for existing databases.

## API guide

[OpenAPI JSON](https://fraudatlas.vercel.app/api/openapi.json) lists request bodies and response types. All paths below start with `/api`. Send `X-FraudAtlas: 1` on writes, use JSON and retain the session cookie. Use `{}` for an empty POST. The browser handles cookies automatically.

| Method | Route |
| --- | --- |
| GET | `/health`, `/public/snapshot`, `/docs` |
| POST | `/auth/register`, `/auth/login`, `/auth/demo`, `/auth/logout` |
| GET | `/auth/me`, `/analytics/overview`, `/analytics/dashboard` |
| GET | `/transactions`, `/transactions/{id}`, `/transactions/network-graph`, `/transactions/{id}/audit-trail` |
| PATCH | `/transactions/{id}/review` |
| GET | `/detection/summary`, `/detection/governance-benchmarks` |
| POST | `/detection/run`, `/scenarios/simulate-what-if`, `/business-impact/simulate` |
| GET | `/sql-insights`, `/sql-insights/{id}/execute` |
| GET | `/datasets/info`, `/datasets/quality-report`, `/datasets/sample-sheet`, `/datasets/saved` |
| POST | `/datasets/evaluate-sheet`, `/datasets/regenerate` |

### File evaluation

The first worksheet or UTF-8 CSV must contain sender, receiver, amount and date. Use positive INR amounts with at most two decimal places and unambiguous dates. The smallest useful example is

```csv
Sender,Receiver,Amount,Date
demo-a,demo-b,500.00,2026-08-01T09:00:00
demo-a,demo-c,50000.00,2026-08-01T09:02:00
```

Limits are 2 MB per file, 5,000 data rows, 32 columns and 12 MB expanded workbook content. Remove worksheet formulas. A signed-in analyst can save one private report containing aggregates and up to 30 high-scoring rows. The next save replaces that report. Raw uploads never replace the shared ledger. Imported files have no trusted labels, so performance metrics are unavailable. The separate generator creates 100–5,000 synthetic payments per run.

## Verification

With the development environment active, run `python -m pytest -q` from `backend`. Tests use an isolated temporary database. Run the frontend checks from `frontend`.

```sh
npm run typecheck
npm run build
npm audit
npx playwright install chromium
npx playwright test
```

Browser tests require running servers. Set `BASE_URL` to [the live site](https://fraudatlas.vercel.app) to verify a deployment you administer. Set `CHROME_CHANNEL=chrome` to use installed Chrome. The tests create a synthetic analyst account, a private review and a saved report. They also exercise guest mode and a 390-pixel viewport.

## Known limitations

This workspace is intended for small synthetic datasets. Training caches are local to a function instance and cold starts can delay the first calculation. Guest records are retained, but the guest loses access after session expiry. Email/password sign-in uses application accounts. Email verification, password recovery, MFA and external OAuth providers are unconfigured. Review [the operational notes](docs/engineering.md#operational-limits) before extending the demo.

<p align="center">
  <a href="https://fraudatlas.vercel.app"><strong>Explore FraudAtlas ↗</strong></a>
  &nbsp; · &nbsp; <a href="#detection-pipeline">Back to the pipeline ↑</a>
</p>
