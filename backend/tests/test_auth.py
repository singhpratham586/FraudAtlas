from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal
from app.models.user import User
from sqlalchemy import select
import io, base64
from openpyxl import Workbook


def client():
    return TestClient(app, headers={"X-FraudAtlas": "1"})


def test_private_accounts_and_revocation():
    a = client()
    credentials = {
        "email": "atlas-test@example.org",
        "password": "demo-only-secret-5371",
    }
    response = a.post(
        "/api/auth/register", json=dict(credentials, full_name="Example analyst")
    )
    assert response.status_code == 201 and set(response.json()) == {
        "id",
        "role",
        "full_name",
    }
    assert "HttpOnly" in response.headers["set-cookie"]
    with SessionLocal() as db:
        stored = db.scalar(select(User).filter_by(email=credentials["email"]))
        assert stored.password_hash.startswith("$argon2id$")
    copied = a.cookies.get("fraudatlas")
    assert a.post("/api/auth/logout").is_success
    a.cookies.set("fraudatlas", copied)
    assert a.get("/api/auth/me").status_code == 401
    a.cookies.clear()
    assert (
        a.post(
            "/api/auth/login", json=dict(credentials, password="wrong-password-97")
        ).status_code
        == 401
    )
    assert a.post("/api/auth/login", json=credentials).is_success
    assert a.get("/api/auth/users").status_code == 404
    for provider in ("google", "github"):
        assert (
            a.post(
                "/api/auth/oauth",
                json={"provider": provider, "email": credentials["email"]},
            ).status_code
            == 404
        )
    assert TestClient(app).post("/api/auth/demo").status_code == 403
    assert a.get("/api/sql-insights/999/execute").status_code == 404
    for q in a.get("/api/sql-insights").json():
        assert "users" not in q["sql"].lower()
        assert a.get(f"/api/sql-insights/{q['id']}/execute").is_success


def test_review_visibility_and_metrics():
    a, b = client(), client()
    assert a.get("/api/transactions").status_code == 401
    for c in (a, b):
        assert c.post("/api/auth/demo").is_success
    page = a.get("/api/transactions?alerts_only=true").json()
    assert all(
        t["detection"]["ensemble_risk_score"] >= 60 for t in page["transactions"]
    )
    t = page["transactions"][0]
    path = "/api/transactions/" + t["id"]
    payload = dict(review_status="Closed", analyst_notes="Checked")
    assert (
        a.patch(path + "/review", json=dict(payload, analyst_id="2")).status_code == 422
    )
    assert a.patch(path + "/review", json=payload).is_success
    assert a.get(path).json()["investigation"]["analyst_notes"] == "Checked"
    assert b.get(path).json()["investigation"] is None
    assert b.get(path + "/audit-trail").json() == []
    assert a.get(path + "/audit-trail").json()[0]["new_status"] == "Closed"
    report = a.get(
        "/api/analytics/dashboard?merchant_category=" + t["merchant_category"]
    ).json()
    assert report["kpis"]["total_transactions"] == sum(
        p["total_count"] for p in report["hourly_heatmap"]
    )
    assert len(report["category_breakdown"]) == 1
    assert (
        a.post(
            "/api/detection/run", json={"iqr": {"feature": "is_fraud_simulated"}}
        ).status_code
        == 422
    )
    assert (
        a.post(
            "/api/detection/run", json={"iforest": {"features": ["is_fraud_simulated"]}}
        ).status_code
        == 422
    )
    before = a.get(path).json()
    result = a.post(
        "/api/scenarios/simulate-what-if",
        json=dict(
            transaction_id=t["id"],
            **{
                k: t[k]
                for k in (
                    "amount",
                    "rolling_count_1h",
                    "rolling_amount_1h",
                    "time_since_last_txn_sec",
                    "merchant_category",
                    "is_device_changed",
                    "is_location_changed",
                    "user_historical_mean",
                    "user_historical_std",
                )
            },
        ),
    ).json()
    assert result["score_delta"] == 0 and a.get(path).json() == before
    scores = a.post("/api/detection/run", json={}).json()
    assert scores["ensemble_high_risk"] == page["total"]


def test_workbook_and_limits():
    a = client()
    a.post("/api/auth/demo")
    book = Workbook()
    book.active.append(["Amount", "Sender", "Receiver", "Date"])
    book.active.append([400, "x", "y", "2026-04-01"])
    buf = io.BytesIO()
    book.save(buf)
    payload = {
        "filename": "sample.xlsx",
        "file_base64": base64.b64encode(buf.getvalue()).decode(),
    }
    post = lambda data: a.post("/api/datasets/evaluate-sheet", json=data)
    assert post(payload).json()["dashboard_data"]["kpis"]["precision_pct"] is None
    assert post(dict(payload, persist_to_db=True)).status_code == 403
    assert (
        post(
            {
                "filename": "x.csv",
                "csv_text": "Sender,Receiver,Amount,Date\nx,y,-1,2026-04-01",
            }
        ).status_code
        == 422
    )
    assert post({"filename": "x.csv", "csv_text": "x" * 3000000}).status_code == 413
    assert (
        a.get("/api/analytics/dashboard?merchant_category=missing").json()["kpis"][
            "total_transactions"
        ]
        == 0
    )


def test_login_rate_limit():
    a = TestClient(app, client=("192.0.2.8", 1200), headers={"X-FraudAtlas": "1"})
    codes = [a.post("/api/auth/login", json={}).status_code for _ in range(13)]
    assert codes[:12] == [422] * 12 and codes[-1] == 429
