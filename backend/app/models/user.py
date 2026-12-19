from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Integer, ForeignKey, Text
from app.database import Base


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String(254), unique=True)
    password_hash = Column(String(256))
    full_name = Column(String(72), nullable=False)
    role = Column(String(20), nullable=False, default="analyst")
    created_at = Column(DateTime, default=now, nullable=False)


class SessionKey(Base):
    __tablename__ = "sessions"
    digest = Column(String(64), primary_key=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    expires = Column(DateTime, nullable=False, index=True)


class RateWindow(Base):
    __tablename__ = "rate_windows"
    key = Column(String(64), primary_key=True)
    hits = Column(Integer, nullable=False)
    minute = Column(Integer, index=True, nullable=False)


class Report(Base):
    __tablename__ = "reports"
    owner = Column(Integer, ForeignKey("users.id"), primary_key=True)
    result = Column(Text, nullable=False)
