# SafeVision AI - Workplace Safety Monitoring Backend

SafeVision AI is an intelligent visual workplace safety monitoring system that inspects images and videos for PPE compliance and safety rule violations.

## Architecture & Features

- **FastAPI Core**: RESTful API with high performance, strict validation, and OpenAPI documentation.
- **Vision Pipeline**:
  - YOLOv8-powered detector with canonical PPE mapping (`helmet`, `safety_vest`, `goggles`, `gloves`, `safety_boots`, `respirator`).
  - Spatial proximity association between detected workers and protective equipment.
  - Video frame extractor with adaptive frame sampling.
  - Evidence annotator with color-coded bounding boxes and confidence badges.
  - Transparent DEMO mode fallback with realistic simulated detections when neural weights are absent.
- **Safety Rules Engine**:
  - Configurable multi-severity rule evaluations (Critical, High, Medium, Low, Info).
  - Ambiguity handling: marks uncertain detections as `review_required` rather than false violations.
- **Multi-Tenant Organization Isolation**: Strict tenant isolation across all analyses, findings, sites, and audit logs.
- **Authentication & RBAC**: JWT access tokens, bcrypt password hashing, and role-based permissions (`admin`, `supervisor`).
- **Audit Logging & Review Workflow**: Granular review lifecycle (`open` -> `under_review` -> `confirmed` / `dismissed` / `resolved`).
- **Reports & Analytics**: PDF inspection reports via ReportLab, CSV exports, trend summaries, and category breakdowns.

## Getting Started

### 1. Requirements & Setup
```bash
python -m venv venv
# On Windows
.\venv\Scripts\activate
# On Linux/macOS
source venv/bin/activate

pip install -r requirements.txt
```

### 2. Configure Environment
Copy `.env.example` to `.env` and adjust database or secret keys:
```bash
cp .env.example .env
```

### 3. Run Migrations & Seed Admin
```bash
alembic upgrade head
python scripts/seed_admin.py
```

### 4. Start Development Server
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive API documentation will be available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
