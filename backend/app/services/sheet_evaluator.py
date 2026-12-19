import csv, io, re, zipfile, json
import numpy as np
import pandas as pd
from openpyxl import load_workbook
from app.services.data_generator import engineer_history
from app.services.engine import detect
from app.routers.analytics import dashboard


def parse_uploaded_sheet(content, filename):
    if len(content) > 2000000:
        raise ValueError("Max file size is 2 MB.")
    if filename.lower().endswith(".xlsx"):
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            files = z.infolist()
            if (
                len(files) > 100
                or sum(i.file_size for i in files) > 12000000
                or any(i.filename.endswith(".bin") for i in files)
            ):
                raise ValueError("Workbook exceeds safety limits.")
        book = load_workbook(io.BytesIO(content), read_only=True, keep_links=False)
        try:
            sheet = book.worksheets[0]
            if (sheet.max_row or 0) > 5001 or (sheet.max_column or 0) > 32:
                raise ValueError("Limit is 5,000 rows and 32 columns.")
            sheet.reset_dimensions()
            rows = []
            for row in sheet.iter_rows():
                if (
                    len(rows) > 5000
                    or len(row) > 32
                    or any(c.data_type == "f" for c in row)
                ):
                    raise ValueError("Remove formulas or reduce sheet size.")
                rows.append([c.value for c in row])
        finally:
            book.close()
    elif filename.lower().endswith(".csv"):
        rows = []
        for row in csv.reader(io.StringIO(content.decode("utf-8-sig")), strict=True):
            if len(row) > 32 or len(rows) > 5000:
                raise ValueError("Limit is 5,000 rows and 32 columns.")
            if row:
                rows.append(row)
    else:
        raise ValueError("Use CSV or XLSX.")
    if len(rows) < 2 or any(len(r) != len(rows[0]) for r in rows):
        raise ValueError("Expected headers and rows of equal width.")
    return pd.DataFrame(rows[1:], columns=rows[0])


def normalize_and_engineer_sheet(raw):
    aliases = {
        "amount": "amount amountinr value transactionamount",
        "timestamp": "timestamp date datetime transactiondate",
        "sender_id": "senderid sender payerid",
        "receiver_id": "receiverid receiver payeeid",
        "merchant_category": "category merchantcategory",
        "id": "transactionid id txnid",
        "sender_name": "sendername",
        "receiver_name": "receivername",
        "location_city": "city locationcity",
        "device_id": "device deviceid",
        "device_type": "devicetype",
        "status": "status",
    }
    mapping = {}
    for col in raw.columns:
        name = re.sub("[^a-z0-9]", "", str(col).lower())
        for key, words in aliases.items():
            if name in words.split():
                if key in mapping.values():
                    raise ValueError("Duplicate field.")
                mapping[col] = key
    df = raw.rename(columns=mapping)[list(mapping.values())].copy()
    for key in ["amount", "timestamp", "sender_id", "receiver_id"]:
        if key not in df:
            raise ValueError("Missing required column: " + key)
    if df.isna().any().any():
        raise ValueError("Missing values.")
    for key in df:
        df[key] = df[key].astype(str).str.strip()
        if not df[key].str.len().between(1, 100).all():
            raise ValueError("Blank or oversized cell.")
    df["amount"] = pd.to_numeric(df.amount, errors="coerce").astype(float)
    if (
        not df.amount.between(0.01, 1e8).all()
        or not np.isclose(df.amount, df.amount.round(2), rtol=0, atol=1e-8).all()
    ):
        raise ValueError("Invalid amount.")
    df["timestamp"] = pd.to_datetime(
        df.timestamp, errors="coerce", format="mixed", utc=True
    ).dt.tz_localize(None)
    if not df.timestamp.dt.year.between(2000, 2100).all():
        raise ValueError("Invalid dates.")
    defaults = dict(
        sender_name=df.sender_id,
        receiver_name=df.receiver_id,
        id=[f"ROW_{i + 1}" for i in range(len(df))],
        merchant_category="other",
        location_city="Unknown",
        device_id="unknown",
        device_type="Unknown",
        status="SUCCESS",
    )
    for field, value in defaults.items():
        if field not in df:
            df[field] = value
    if df.id.duplicated().any() or df.merchant_category.nunique() > 100:
        raise ValueError("Duplicate ID or too many categories.")
    df["is_fraud_simulated"] = False
    return engineer_history(
        df.sort_values("timestamp", kind="stable").reset_index(drop=True), {}
    ), mapping


def evaluate_sheet_dataframe(df, filename, labeled=False):
    scores = detect(df)
    df = df.join(scores)
    df["review_status"] = "New"
    preview = df.nlargest(30, "ensemble_risk_score")[
        [
            "id",
            "timestamp",
            "sender_id",
            "sender_name",
            "receiver_id",
            "receiver_name",
            "merchant_category",
            "amount",
            "status",
            "ensemble_risk_score",
            "risk_level",
            "detection_signals",
            "location_city",
            "device_type",
        ]
    ].rename(
        columns={"ensemble_risk_score": "risk_score", "detection_signals": "signals"}
    )
    preview["signals"] = preview.signals.map(json.loads)
    preview["timestamp"] = preview.timestamp.dt.strftime("%Y-%m-%dT%H:%M:%S")
    return dict(
        total_records=len(df),
        dashboard_data=dashboard(df, labeled),
        preview_transactions=preview.to_dict("records"),
    )
