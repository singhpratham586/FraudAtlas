import hashlib
import secrets
import os
import time
from datetime import timedelta
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db, postgres
from app.models.user import SessionKey, User, RateWindow, now
from app.schemas.auth import Credentials, Registration, Profile

router = APIRouter(prefix="/auth", tags=["Authentication"])
hasher = PasswordHasher(parallelism=1)
dummy = hasher.hash(secrets.token_urlsafe())
cookie = "__Host-fraudatlas" if settings.production else "fraudatlas"


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def throttle(request: Request, db: Session = Depends(get_db)):
    path = request.url.path
    login = path in ("/api/auth/login", "/api/auth/register", "/api/auth/demo")
    heavy = path.startswith(
        (
            "/api/detection/",
            "/api/datasets/",
            "/api/scenarios/",
            "/api/business-impact/",
        )
    )
    bucket, limit = (
        ("login", 12) if login else ("analysis", 30) if heavy else ("read", 180)
    )
    minute = int(time.time() // 60)
    peer = request.client.host if request.client else "local"
    # On Vercel the platform overwrites this header at ingress.
    if settings.production and os.getenv("VERCEL"):
        peer = request.headers.get("x-vercel-forwarded-for", peer).split(",")[0]
    key = digest(f"{peer}:{bucket}:{minute}")
    stmt = (pg_insert if postgres else sqlite_insert)(RateWindow).values(
        key=key, hits=1, minute=minute
    )
    count = db.scalar(
        stmt.on_conflict_do_update(
            index_elements=["key"], set_={"hits": RateWindow.hits + 1}
        ).returning(RateWindow.hits)
    )
    if count == 1:
        db.execute(delete(RateWindow).where(RateWindow.minute < minute - 2))
        db.execute(delete(SessionKey).where(SessionKey.expires <= now()))
    db.commit()
    if count > limit:
        raise HTTPException(
            429,
            "Request limit reached. Try again next minute.",
            headers={"Retry-After": "60"},
        )


def current_user(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get(cookie)
    user = token and db.scalar(
        select(User)
        .join(SessionKey)
        .where(SessionKey.digest == digest(token), SessionKey.expires > now())
    )
    if not user:
        raise HTTPException(401, "Sign in to continue.")
    db.info["actor"] = str(user.id)
    db.info["role"] = user.role
    return user


def issue(user, db, response):
    token = secrets.token_urlsafe(32)
    db.add(
        SessionKey(
            digest=digest(token), user_id=user.id, expires=now() + timedelta(hours=8)
        )
    )
    db.commit()
    response.set_cookie(
        cookie,
        token,
        httponly=True,
        secure=settings.production,
        samesite="lax",
        max_age=28800,
        path="/",
    )
    return user


@router.post("/register", response_model=Profile, status_code=201)
def register(payload: Registration, response: Response, db: Session = Depends(get_db)):
    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        password_hash=hasher.hash(payload.password.get_secret_value()),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Unable to register. Try signing in.")
    return issue(user, db, response)


@router.post("/login", response_model=Profile)
def login(payload: Credentials, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).filter_by(email=payload.email.lower()))
    try:
        hasher.verify(
            user.password_hash if user and user.password_hash else dummy,
            payload.password.get_secret_value(),
        )
    except VerificationError:
        raise HTTPException(401, "Check your email and FraudAtlas password.")
    if not user or not user.password_hash:
        raise HTTPException(401, "Sign in failed.")
    return issue(user, db, response)


@router.post("/demo", response_model=Profile)
def demo(response: Response, db: Session = Depends(get_db)):
    guest = User(full_name="Demo analyst", role="guest")
    db.add(guest)
    db.flush()
    return issue(guest, db, response)


@router.get("/me", response_model=Profile)
def profile(user=Depends(current_user)):
    return user


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    db.execute(
        delete(SessionKey).where(
            SessionKey.digest == digest(request.cookies.get(cookie, ""))
        )
    )
    db.commit()
    response.delete_cookie(
        cookie, secure=settings.production, httponly=True, samesite="lax"
    )
    return {"success": True}
