import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.transaction import Transaction
from app.schemas.scenario import (
    WhatIfRequest,
    WhatIfResponse,
    DetectorOutput,
    FeatureAttribution,
)

router = APIRouter(prefix="/scenarios", tags=["What-If Scenarios"])

from app.services.engine import detect
import pandas as pd


@router.post("/simulate-what-if", response_model=WhatIfResponse)
def simulate_what_if_scenario(req: WhatIfRequest, db: Session = Depends(get_db)):
    """
    Reruns the actual detection pipeline against a hypothetical copy of a transaction,
    generating deterministic before-and-after attribution without modifying the database.
    """
    orig_output: Optional[DetectorOutput] = None
    orig_signals: List[str] = []

    if req.transaction_id:
        orig_txn = (
            db.query(Transaction).filter(Transaction.id == req.transaction_id).first()
        )
        if orig_txn and orig_txn.detection:
            d = orig_txn.detection
            sig_list = []
            if d.detection_signals:
                try:
                    sig_list = (
                        json.loads(d.detection_signals)
                        if isinstance(d.detection_signals, str)
                        else d.detection_signals
                    )
                except Exception:
                    sig_list = [d.detection_signals]
            orig_signals = sig_list

            orig_output = DetectorOutput(
                iqr_flag=d.iqr_flag,
                iqr_score=d.iqr_score,
                iqr_reason=d.iqr_reason or "",
                iforest_flag=d.iforest_flag,
                iforest_score=d.iforest_score,
                iforest_reason=d.iforest_reason or "",
                timeseries_flag=d.timeseries_flag,
                timeseries_score=d.timeseries_score,
                timeseries_reason=d.timeseries_reason or "",
                ensemble_risk_score=d.ensemble_risk_score,
                risk_level=d.risk_level,
                detection_signals=orig_signals,
            )

        # Evaluate modified parameters
        else:
            raise HTTPException(404, "Unknown transaction.")
    record = req.model_dump()
    record["rolling_amount_1h"] = (
        req.rolling_amount_1h
        if req.rolling_amount_1h is not None
        else req.amount + (req.rolling_count_1h - 1) * req.user_historical_mean
    )
    if record["rolling_amount_1h"] < req.amount:
        raise HTTPException(422, "Hourly spend must include this transaction.")
    record["amount_to_mean_ratio"] = round(req.amount / req.user_historical_mean, 2)
    result = detect(pd.DataFrame([record])).iloc[0].to_dict()
    result["detection_signals"] = json.loads(result["detection_signals"])
    modified_output = DetectorOutput(**result)
    attribution = [
        FeatureAttribution(
            factor=title,
            points=round(result[key + "_score"] * weight, 3),
            description=result[key + "_reason"] or "Below the flag threshold.",
        )
        for title, key, weight in [
            ("IQR", "iqr", 0.25),
            ("Isolation Forest", "iforest", 0.35),
            ("Time series", "timeseries", 0.40),
        ]
    ]
    bonus = round(
        modified_output.ensemble_risk_score - sum(a.points for a in attribution), 3
    )
    if bonus > 0.05:
        attribution.append(
            FeatureAttribution(
                factor="Detector agreement",
                points=bonus,
                description="Minimum score for one, two or three flags is 45, 70 or 88.",
            )
        )
    new_signals = [
        s for s in modified_output.detection_signals if s not in orig_signals
    ]
    cleared_signals = [
        s for s in orig_signals if s not in modified_output.detection_signals
    ]
    score_delta = round(
        modified_output.ensemble_risk_score
        - (orig_output.ensemble_risk_score if orig_output else 0.0),
        1,
    )

    # Explanation
    if not orig_output:
        expl = "Standalone simulation using the fitted reference models."
    elif score_delta > 0:
        expl = f"Risk increased by +{score_delta} points due to {len(new_signals)} newly triggered anomaly signals."
    elif score_delta < 0:
        expl = f"Risk decreased by {score_delta} points as anomalous features were brought closer to baseline."
    else:
        expl = "Risk score is identical to baseline."

    return WhatIfResponse(
        original_id=req.transaction_id,
        original=orig_output,
        modified=modified_output,
        score_delta=score_delta,
        new_signals=new_signals,
        cleared_signals=cleared_signals,
        explanation=expl,
        attribution=attribution,
    )
