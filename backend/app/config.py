import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()


class Settings:
    APP_NAME = "FraudAtlas"
    API_PREFIX = "/api"
    production = bool(
        os.getenv("VERCEL")
        or os.getenv("RAILWAY_ENVIRONMENT")
        or os.getenv("APP_ENV") == "production"
    )
    DATABASE_URL = os.getenv(
        "DATABASE_URL",
        "sqlite:///"
        + (Path(__file__).resolve().parents[1] / "fraudatlas.db").as_posix(),
    ).replace("postgresql://", "postgresql+psycopg://", 1)
    DEFAULT_DATASET_SIZE = int(os.getenv("DEFAULT_DATASET_SIZE", "5000"))
    RANDOM_SEED = int(os.getenv("RANDOM_SEED", "42"))
    CORS_ORIGINS = [
        s.strip()
        for s in os.getenv(
            "ALLOWED_ORIGINS",
            "" if production else "http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if s.strip()
    ]
    if "*" in CORS_ORIGINS or (
        production and not DATABASE_URL.startswith("postgresql+psycopg://")
    ):
        raise RuntimeError(
            "Configure exact origins and persistent PostgreSQL for production."
        )


settings = Settings()
