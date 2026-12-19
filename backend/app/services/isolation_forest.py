from typing import Tuple, List, Dict, Any
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest


def run_isolation_forest(
    df: pd.DataFrame,
    features: List[str] = None,
    contamination: float = 0.03,
    n_estimators: int = 100,
    random_seed: int = 42,
    reference=None,
    calibration=None,
    fitted=None,
) -> Tuple[pd.Series, pd.Series, List[str], Dict[str, Any]]:
    """
    Method 2: Isolation Forest Anomaly Detection.
    Isolates anomalies by randomly partitioning feature space.
    Anomalies require fewer splits and have shorter average path lengths in isolation trees.
    """
    default_features = [
        "amount",
        "rolling_count_1h",
        "rolling_amount_1h",
        "amount_to_mean_ratio",
        "time_since_last_txn_sec",
    ]
    if not features:
        features = default_features

    # Filter to available features in dataframe
    valid_features = [f for f in features if f in df.columns]
    if not valid_features:
        valid_features = ["amount"]

    X = df[valid_features].copy()
    # Fill any NaNs safely
    X = X.fillna(0.0)

    train = (reference if reference is not None else df)[valid_features].fillna(0)
    calibrate = (calibration if calibration is not None else df)[valid_features].fillna(
        0
    )
    if fitted is None:
        model = IsolationForest(
            n_estimators=n_estimators, random_state=random_seed, n_jobs=1
        ).fit(train)
        distribution = model.score_samples(calibrate)
    else:
        model, distribution = fitted
    cutoff = np.quantile(distribution, contamination)
    raw = model.score_samples(X)
    flags = pd.Series(raw < cutoff, index=df.index)
    min_dec, max_dec = float(distribution.min()), float(distribution.max())
    scaled = 100 * (max_dec - raw) / max(1e-9, max_dec - min_dec)
    scores = pd.Series(np.clip(scaled, 0, 100), index=df.index).round(2)

    reasons = []
    for flag, score, (_, row) in zip(
        flags, scores, zip(df.index, df.to_dict("records"))
    ):
        if flag:
            top_drivers = []
            if row.get("amount_to_mean_ratio", 1.0) > 3.0:
                top_drivers.append(f"{row['amount_to_mean_ratio']}x mean spend")
            if row.get("rolling_count_1h", 1) > 3:
                top_drivers.append(f"{row['rolling_count_1h']} txns in 1hr")
            if row.get("is_location_changed", False):
                top_drivers.append("abrupt city jump")
            driver_text = (
                f" Observed alongside {', '.join(top_drivers)}." if top_drivers else ""
            )
            reasons.append(
                f"Multi-feature Isolation Anomaly (Score: {score:.1f}/100, Contamination: {contamination * 100:.1f}%).{driver_text}"
            )
        else:
            reasons.append("")

    stats = {
        "features_used": valid_features,
        "contamination": contamination,
        "n_estimators": n_estimators,
        "total_flagged": int(flags.sum()),
        "flagged_pct": round(float(flags.mean() * 100), 2),
        "min_decision_score": round(min_dec, 4),
        "max_decision_score": round(max_dec, 4),
        "mean_anomaly_score": round(float(scores.mean()), 2),
    }

    return flags, scores, reasons, stats
