"""Initialize a fresh workspace once. Re-running cannot erase reviews."""

from app.config import settings
from app.database import engine, Base, SessionLocal, postgres
from app.models import Transaction, DetectionResult, DatasetMetadata
from app.services.data_generator import generate_synthetic_transactions
from app.services.engine import detect
from sqlalchemy import select, insert, text


def seed_database(
    total_records=settings.DEFAULT_DATASET_SIZE, random_seed=settings.RANDOM_SEED
):
    if not 100 <= total_records <= 20000 or not 1 <= random_seed <= 1000000000:
        raise ValueError("Invalid evaluation size or seed.")
    if not postgres:
        Base.metadata.create_all(engine)
    with SessionLocal.begin() as db:
        if postgres:
            db.execute(text("SELECT pg_advisory_xact_lock(3971128)"))
        if db.scalar(select(DatasetMetadata.id).limit(1)):
            return
        df, report = generate_synthetic_transactions(total_records, random_seed)
        scores = detect(df)
        scores["transaction_id"] = df.id
        for table, data in [(Transaction, df), (DetectionResult, scores)]:
            rows = data.to_dict("records")
            for i in range(0, len(rows), 500):
                db.execute(insert(table).values(rows[i : i + 500]))
        db.add(
            DatasetMetadata(
                version="atlas-2",
                total_records=len(df),
                fraud_count=report["simulated_fraud_count"],
                fraud_rate=report["simulated_fraud_rate_pct"],
                date_start=df.timestamp.min(),
                date_end=df.timestamp.max(),
                random_seed=random_seed,
            )
        )


if __name__ == "__main__":
    seed_database()
