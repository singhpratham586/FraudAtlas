from fastapi import APIRouter, Depends
from sqlalchemy import and_, func
from sqlalchemy.orm import Session
import pandas as pd
from app.database import get_db
from app.models import Transaction as T, DetectionResult as D, Investigation as I
from app.schemas.analytics import AnalyticsDashboardData, OverviewMetrics
from app.services.evaluation import compute_method_agreement, compute_model_metrics

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def records(db, category, risk):
    query = (
        db.query(
            T.timestamp,
            T.amount,
            T.merchant_category,
            T.is_fraud_simulated,
            D.risk_level,
            D.iqr_flag,
            D.iforest_flag,
            D.timeseries_flag,
            func.coalesce(I.review_status, "New").label("review_status"),
        )
        .join(D, D.transaction_id == T.id)
        .outerjoin(I, and_(I.transaction_id == T.id, I.analyst_id == db.info["actor"]))
    )
    if category and category != "all":
        query = query.filter(T.merchant_category == category)
    if risk and risk != "all":
        query = query.filter(D.risk_level == risk)
    return pd.DataFrame(
        query.all(), columns=[x["name"] for x in query.column_descriptions]
    )


def dashboard(df, labeled=True):
    df = df.copy()
    df["timestamp"] = pd.to_datetime(df.timestamp)
    df["flag"] = df.risk_level.isin(["HIGH", "CRITICAL"])
    df["exposure"] = df.amount.where(df.flag, 0)
    done = df.review_status.isin(["Reviewed", "Closed"])
    count = len(df)
    metrics = (
        compute_model_metrics(df.is_fraud_simulated, df.flag, "Ensemble", df.amount)
        if count and labeled
        else {}
    )

    def rate(x):
        return round(100 * x / max(1, count), 2)

    kpis = OverviewMetrics(
        total_transactions=count,
        total_transaction_value=round(float(df.amount.sum()), 2),
        flagged_transactions=int(df.flag.sum()),
        flagged_rate_pct=rate(df.flag.sum()),
        estimated_flagged_value=round(float(df.exposure.sum()), 2),
        simulated_fraud_count=int(df.is_fraud_simulated.sum()) if labeled else None,
        simulated_fraud_rate_pct=rate(df.is_fraud_simulated.sum()) if labeled else None,
        reviewed_count=int((df.flag & done).sum()),
        pending_investigation_count=int((df.flag & ~done).sum()),
        **{
            k + "_pct": metrics.get(k, 0 if labeled else None)
            for k in ["precision", "recall", "f1_score", "false_positive_rate"]
        },
    )
    trends = []
    risks = []
    categories = []
    bins = []
    insights = []
    for day, g in df.groupby(df.timestamp.dt.date):
        trends.append(
            dict(
                date=str(day),
                total_count=len(g),
                total_amount=round(g.amount.sum(), 2),
                flagged_count=g.flag.sum(),
                flagged_amount=round(g.exposure.sum(), 2),
                fraud_simulated_count=g.is_fraud_simulated.sum(),
            )
        )
        risks.append(
            dict(
                date=str(day),
                **{
                    level.lower() + "_count": (g.risk_level == level).sum()
                    for level in ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
                },
            )
        )
    for key, g in df.groupby("merchant_category"):
        categories.append(
            dict(
                category=key,
                transaction_count=len(g),
                total_amount=round(g.amount.sum(), 2),
                avg_amount=round(g.amount.mean(), 2),
                flagged_count=g.flag.sum(),
                fraud_simulated_count=g.is_fraud_simulated.sum(),
                flagged_rate_pct=round(g.flag.mean() * 100, 2),
            )
        )
    categories.sort(key=lambda c: -c["transaction_count"])
    limits = [0, 500, 2000, 5000, 15000, 50000, 100000001]
    for a, b in zip(limits, limits[1:]):
        g = df[(df.amount >= a) & (df.amount < b)]
        bins.append(
            dict(
                range_label=f"₹{a:,}–{b:,}" if b < limits[-1] else "₹50,000+",
                min_val=a,
                max_val=b,
                normal_count=len(g) - g.flag.sum(),
                flagged_count=g.flag.sum(),
                fraud_simulated_count=g.is_fraud_simulated.sum(),
            )
        )
    slots = {
        (d, h): (len(g), int(g.flag.sum()), round(g.amount.mean(), 2))
        for (d, h), g in df.groupby([df.timestamp.dt.day_of_week, df.timestamp.dt.hour])
    }
    heat = []
    for d, name in enumerate("Mon Tue Wed Thu Fri Sat Sun".split()):
        for h in range(24):
            n, f, avg = slots.get((d, h), (0, 0, 0))
            heat.append(
                dict(
                    day_of_week=d,
                    day_name=name,
                    hour=h,
                    total_count=n,
                    flagged_count=f,
                    avg_amount=avg,
                )
            )
    agreement = compute_method_agreement(
        df.iqr_flag, df.iforest_flag, df.timeseries_flag
    )
    if count:
        peak = max(heat, key=lambda a: a["total_count"])
        top = max(categories, key=lambda c: c["flagged_count"])
        insights = [
            dict(
                id="peak",
                type="info",
                title="Peak hour",
                observation=f"{peak['day_name']} at {peak['hour']:02}:00",
                data_support=f"{peak['total_count']} transactions",
            ),
            dict(
                id="category",
                type="info",
                title="Most flags",
                observation=top["category"].replace("_", " "),
                data_support=f"{top['flagged_count']} of {top['transaction_count']} transactions",
            ),
        ]
    return AnalyticsDashboardData(
        kpis=kpis,
        volume_trends=trends,
        hourly_heatmap=heat,
        category_breakdown=categories,
        amount_distribution=bins,
        method_agreement=agreement,
        high_risk_trends=risks,
        deterministic_insights=insights,
    )


@router.get("/dashboard", response_model=AnalyticsDashboardData)
def get_full_dashboard(
    merchant_category: str | None = None,
    risk_level: str | None = None,
    db: Session = Depends(get_db),
):
    return dashboard(records(db, merchant_category, risk_level))


@router.get("/overview", response_model=OverviewMetrics)
def get_overview_metrics(
    merchant_category: str | None = None,
    risk_level: str | None = None,
    db: Session = Depends(get_db),
):
    return get_full_dashboard(merchant_category, risk_level, db).kpis
