import logging
from fastapi import FastAPI, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import select
from app.config import settings
from app.database import get_db, engine
from app.models import DatasetMetadata
from app.routers import (
    analytics,
    transactions,
    investigations,
    detection,
    business_impact,
    sql_insights,
    datasets,
    auth,
    scenarios,
)

app = FastAPI(
    title="FraudAtlas",
    version="2.0.0",
    description="Intelligent Transaction Risk Analytics. Synthetic decision-support demo.",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "X-FraudAtlas"],
)


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method in ("POST", "PUT", "DELETE", "PATCH"):
        if request.headers.get("X-FraudAtlas") != "1":
            return JSONResponse({"detail": "Missing same-origin request header."}, 403)
        length = request.headers.get("content-length", "0")
        if not length.isdecimal() or len(length) > 10 or int(length) > 3000000:
            return JSONResponse({"detail": "Upload too large."}, 413)
        if (
            "content-length" not in request.headers
            or "transfer-encoding" in request.headers
        ):
            return JSONResponse({"detail": "A bounded request body is required."}, 411)
    try:
        response = await call_next(request)
    except Exception as error:
        logging.error("Request failed %s %s", request.method, type(error).__name__)
        return JSONResponse({"detail": "The operation failed. Try again later."}, 500)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse(
        {"detail": "Invalid input. Check the field values and limits."}, 422
    )


@app.get("/api/health")
def health(db=Depends(get_db)):
    if not db.scalar(select(DatasetMetadata.id).limit(1)):
        return JSONResponse({"status": "unseeded"}, 503)
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "database": engine.dialect.name,
    }


for module in (
    auth,
    analytics,
    transactions,
    investigations,
    detection,
    business_impact,
    sql_insights,
    datasets,
    scenarios,
):
    dependencies = [Depends(auth.throttle)]
    if module is not auth:
        dependencies.append(Depends(auth.current_user))
    app.include_router(module.router, prefix="/api", dependencies=dependencies)


@app.get("/api/public/snapshot", dependencies=[Depends(auth.throttle)])
def snapshot(db=Depends(get_db)):
    from app.models import Transaction as T, DetectionResult as D
    from sqlalchemy import func, case

    flag = D.ensemble_risk_score >= 60
    day = func.date(T.timestamp)
    rows = (
        db.query(
            day,
            func.count(),
            func.sum(T.amount),
            func.sum(case((flag, 1), else_=0)),
            func.sum(case((flag, T.amount), else_=0)),
        )
        .join(D, D.transaction_id == T.id)
        .group_by(day)
        .order_by(day)
        .all()
    )
    risk = (
        db.query(D.ensemble_risk_score, T.amount)
        .join(T, T.id == D.transaction_id)
        .order_by(D.ensemble_risk_score.desc(), T.id)
        .first()
    )
    return {
        "daily": [[n, round(v, 2), f, round(a, 2)] for _, n, v, f, a in rows],
        "risk": risk[0],
        "amount": risk[1],
    }
