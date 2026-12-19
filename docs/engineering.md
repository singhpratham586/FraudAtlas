# Engineering review

The [original revision](https://github.com/singhpratham586/FraudAtlas/tree/pre-fraudatlas) is preserved for comparison. It contains obsolete authentication code. Use the release on `main` for development.

## Repairs and checks

| Area | Finding | Change and evidence |
| --- | --- | --- |
| Identity | Credential inspection and client-supplied provider identities made private data and sign-in unsafe. | Removed the inspection UI, user list and unverified OAuth paths. The profile response contains ID, role and display name. Tests check route removal, bad passwords, logout replay and throttling. |
| Access | Review actions and reporting needed a trusted actor. | The server resolves each request from a revocable session. Review lookup, notes, counts and history use that actor. Tests use two isolated sessions and reject client-supplied analyst IDs. |
| Persistence | A process-local database loses changes across serverless instances. | The deployment uses a private PostgreSQL schema. Production refuses SQLite. One transaction saves the review and its event, and a transaction-scoped advisory lock serializes writes for each analyst and payment. |
| SQL | Some expressions were SQLite-specific and one catalogue entry exposed account information. | The server translates the fixed catalogue for PostgreSQL. Query 21 now summarizes the current analyst’s audit events. All 26 IDs ran on both engines. Empty results are valid for a filter with no matches. |
| Evaluation | Fitting or scaling on the evaluation population can inflate results. | Separate seeded samples train the forest and establish its threshold. Labels are excluded before scoring. The holdout test flips labels and scores a prefix to check invariance. |
| Consistency | Scenarios, imports and stored transactions need comparable scores. | A common inference function scores all three. Tests reproduce an unchanged transaction, compare the default lab alert count with the queue and verify that a scenario leaves the record intact. |
| Ingestion | Uploaded data needed bounds and isolation from the shared ledger. | Workbook and CSV parsing enforce size, shape, date and amount checks. Formula cells in the first worksheet are rejected. Tests cover XLSX, invalid amounts, request size and guest permissions. |
| Interface | Authentication transitions, search reset, slow responses, small screens and hidden error states needed attention. | The workspace restores sessions, ignores superseded results, exposes form errors and provides keyboard controls. A browser journey verifies a note and a closed status after reload. |
| Deployment | Nested Python requirements and client-side deep links needed deployment-specific handling. | Vercel installs from the root manifest, serves the compiled Vite app, rewrites API paths to FastAPI and serves the SPA on direct visits. A separate schema test regenerates DDL in a fresh process. |

## Trust boundaries

- Passwords use Argon2id. The server stores a digest of each random session token. An HTTP-only cookie carries the session and production adds Secure and a host-only cookie prefix. Sessions last eight hours. Logout revokes the database record.
- A custom header on writes and an explicit origin allowlist restrict cross-origin browser requests. The deployment uses a same-origin API. The app limits authentication, expensive analysis and other requests in separate database-backed minute windows. Several visitors using one shared IP can hit the same limit.
- The database role can read the shared synthetic ledger and insert seed records. It cannot edit or delete existing payments, scores or audit history. Row-level policies allow the backend role into the private schema. **Per-user authorization is enforced in FastAPI and SQL predicates.** The role itself has cross-user access and its connection string must remain server-side.
- The public snapshot contains aggregates and an example amount and score. Private API responses are marked no-store. Application exceptions are logged by type without dumping the submitted body or database parameters.
- The new project starts with fresh accounts. No legacy passwords, hashes or sessions were imported. If an older deployment accepted real credentials, retire it and change any reused passwords. Repository history remains available.

## Operational limits

The project demonstrates a bounded workload. A warm Python instance caches training references and a small number of fitted forests. Cold instances rebuild those caches. Dashboard analytics and model comparisons can read the whole sample into memory. For larger workloads, benchmark with separate data, move long jobs to workers, enforce retention and add monitoring before expanding access.

Email addresses are sign-in identifiers. The demo does not verify mailbox ownership, send recovery links or support multi-factor sign-in. Google and GitHub OAuth are unconfigured. Add verified provider flows, identity lifecycle controls and a retention policy before handling any sensitive data. Expired sessions are cleared during requests. Guest profiles and their reviews are retained until an operator removes them.
