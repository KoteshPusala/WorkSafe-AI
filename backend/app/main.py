import os
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

import app.models
from app.core.config import settings
from app.core.security import get_password_hash
from app.core.limiter import limiter
from app.db.base import Base
from app.db.session import engine, SessionLocal
from app.models.organization import Organization
from app.models.user import User
from app.models.safety_rule import SafetyRule
from app.vision.model_loader import ModelLoader
from app.api.auth import router as auth_router, seed_org_rules
from app.api.dashboard import router as dashboard_router
from app.api.analyses import router as analyses_router
from app.api.findings import router as findings_router
from app.api.reports import router as reports_router
from app.api.settings import router as settings_router
from app.api.documents import router as documents_router
from app.api.milestone3 import router as milestone3_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s"
)
logger = logging.getLogger("safevision")


def ensure_seed_data():
    db = SessionLocal()
    try:
        # Create default organization if none exists
        org = db.query(Organization).filter(Organization.name == settings.SEED_ORG_NAME).first()
        if not org:
            org = Organization(name=settings.SEED_ORG_NAME)
            db.add(org)
            db.commit()
            db.refresh(org)
            logger.info(f"Created default organization: {org.name} (id: {org.id})")

        # Seed default safety rules
        seed_org_rules(db, org.id)

        # Create admin user if not present
        admin = db.query(User).filter(User.email == settings.SEED_ADMIN_EMAIL.lower()).first()
        if not admin:
            admin = User(
                full_name=settings.SEED_ADMIN_NAME,
                email=settings.SEED_ADMIN_EMAIL.lower(),
                password_hash=get_password_hash(settings.SEED_ADMIN_PASSWORD),
                role="admin",
                organization_id=org.id,
                is_active=True,
            )
            db.add(admin)
            db.commit()
            logger.info(f"Seeded default admin user: {admin.email}")
    except Exception as e:
        logger.error(f"Error during startup data seeding: {e}")
        db.rollback()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Starting up SafetySight AI platform...")
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    Path(settings.MEDIA_DIR).mkdir(parents=True, exist_ok=True)

    # Create tables
    Base.metadata.create_all(bind=engine)
    logger.info("Database schemas initialized.")

    # Seed default organization, rules, and admin user
    ensure_seed_data()

    # Preload vision model
    ModelLoader.get_instance()
    logger.info("SafetySight AI backend initialized successfully.")

    yield

    # Shutdown
    logger.info("Shutting down SafetySight AI platform...")


app = FastAPI(
    title="SafetySight AI — Computer Vision for Industrial Safety",
    description="Computer Vision for Industrial Safety — PPE compliance monitoring and automated hazard inspection.",
    version="1.0.0",
    lifespan=lifespan
)

# SlowAPI setup
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS
origins = settings.frontend_origins_list
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if origins else ["*"],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Exception handlers with standard error envelope
@app.exception_handler(StarletteHTTPException)
async def custom_http_exception_handler(request: Request, exc: StarletteHTTPException):
    if isinstance(exc.detail, dict):
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail, "code": f"HTTP_{exc.status_code}"}
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = []
    for err in exc.errors():
        loc = " -> ".join(str(l) for l in err.get("loc", []))
        errors.append(f"{loc}: {err.get('msg')}")
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": "Validation error",
            "code": "VALIDATION_ERROR",
            "details": errors
        }
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled server error: {exc}")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": "Internal server error occurred",
            "code": "INTERNAL_SERVER_ERROR"
        }
    )


# Mount static media directory
media_path = Path(settings.MEDIA_DIR).resolve()
media_path.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=str(media_path)), name="media")

# Include Routers with /api/v1 prefix
API_V1_PREFIX = "/api/v1"
app.include_router(auth_router, prefix=API_V1_PREFIX)
app.include_router(dashboard_router, prefix=API_V1_PREFIX)
app.include_router(analyses_router, prefix=API_V1_PREFIX)
app.include_router(findings_router, prefix=API_V1_PREFIX)
app.include_router(reports_router, prefix=API_V1_PREFIX)
app.include_router(settings_router, prefix=API_V1_PREFIX)
app.include_router(documents_router, prefix=API_V1_PREFIX)
app.include_router(milestone3_router, prefix=API_V1_PREFIX)


@app.get("/")
def root():
    return {
        "service": "SafetySight AI",
        "status": "online",
        "docs_url": "/docs",
        "api_v1": "/api/v1"
    }
