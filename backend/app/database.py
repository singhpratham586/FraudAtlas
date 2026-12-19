from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker
from app.config import settings

postgres = settings.DATABASE_URL.startswith("postgresql")
args = (
    {"prepare_threshold": None, "connect_timeout": 10}
    if postgres
    else {"check_same_thread": False, "timeout": 20}
)
engine = create_engine(
    settings.DATABASE_URL,
    connect_args=args,
    pool_pre_ping=True,
    hide_parameters=True,
    pool_size=3,
    max_overflow=2,
)
if not postgres:

    @event.listens_for(engine, "connect")
    def enable_fk(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")


SessionLocal = sessionmaker(autoflush=False, bind=engine, expire_on_commit=False)
Base = declarative_base()


def get_db():
    with SessionLocal() as db:
        yield db
