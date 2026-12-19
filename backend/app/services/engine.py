"""One shared inference path for held-out, uploaded and hypothetical records."""

from functools import lru_cache
from sklearn.ensemble import IsolationForest
import pandas as pd
from app.services.data_generator import generate_synthetic_transactions
from app.services.evaluation import compute_ensemble_scores
from app.services.iqr_detector import run_iqr_detection
from app.services.isolation_forest import run_isolation_forest
from app.services.time_series_detector import run_time_series_detection
from app.schemas.detection import (
    DetectionRunRequest,
    IQRConfig,
    IForestConfig,
    TimeSeriesConfig,
)

FEATURES = IForestConfig().features


@lru_cache(maxsize=1)
def references():
    # Reserved seeds are outside the evaluation seed range. Discard labels before fitting.
    return tuple(
        generate_synthetic_transactions(n, seed)[0][FEATURES]
        for n, seed in [(4000, 1000000001), (2000, 1000000002)]
    )


@lru_cache(maxsize=4)
def forest(features, trees, seed):
    train, calibration = references()
    model = IsolationForest(n_estimators=trees, n_jobs=1, random_state=seed).fit(
        train[list(features)]
    )
    return model, model.score_samples(calibration[list(features)])


def detect(df, config=None):
    config = config or DetectionRunRequest()
    iq, iso, ts = (
        config.iqr or IQRConfig(),
        config.iforest or IForestConfig(),
        config.timeseries or TimeSeriesConfig(),
    )
    train, calibration = references()
    clean = df.drop(
        columns=["is_fraud_simulated", "fraud_scenario_tag"], errors="ignore"
    )
    a = run_iqr_detection(clean, reference=train, **iq.model_dump())
    b = run_isolation_forest(
        clean,
        reference=train,
        calibration=calibration,
        fitted=forest(tuple(iso.features), iso.n_estimators, iso.random_seed),
        **iso.model_dump(),
    )
    c = run_time_series_detection(clean, **ts.model_dump())
    result = pd.DataFrame(index=df.index)
    for prefix, values in zip(["iqr", "iforest", "timeseries"], [a, b, c]):
        for key, series in zip(["flag", "score", "reason"], values):
            result[prefix + "_" + key] = series
    result["ensemble_risk_score"], result["risk_level"], result["detection_signals"] = (
        compute_ensemble_scores(clean, *a[:2], *b[:2], *c[:2])
    )
    return result
