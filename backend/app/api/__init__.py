from app.api.auth import router as auth_router
from app.api.dashboard import router as dashboard_router
from app.api.analyses import router as analyses_router
from app.api.findings import router as findings_router
from app.api.reports import router as reports_router
from app.api.settings import router as settings_router

__all__ = [
    "auth_router",
    "dashboard_router",
    "analyses_router",
    "findings_router",
    "reports_router",
    "settings_router",
]
