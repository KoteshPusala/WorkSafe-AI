# SafeVision AI — Workplace Safety Intelligence

> AI-powered workplace safety monitoring, PPE compliance analysis, and business intelligence platform.

---

## Overview

SafeVision AI analyzes images and videos from industrial environments (warehouses, factories, construction sites) to detect workers, evaluate PPE compliance using configurable safety rules, identify potential violations, and generate evidence-backed reports.

### Key capabilities

| Feature | Description |
|---|---|
| **YOLOv8 Detection** | Real-time object detection with PPE-specific class mapping |
| **Safety Rules Engine** | Configurable per-PPE-category rules with spatial person-to-PPE association |
| **Demo Mode** | Full platform functionality when model weights are unavailable — all demo results clearly labeled |
| **Video Analysis** | Frame sampling with configurable interval, timestamps, and incident deduplication |
| **Evidence** | Annotated images with color-coded bounding boxes |
| **Reports** | PDF + CSV export via ReportLab |
| **Multi-tenant** | Organization-scoped isolation — users can only see their org's data |
| **Audit Trail** | Finding review workflow with reviewer attribution |

---

## Compliance Classification

The system uses four distinct statuses (never conflates them):

| Status | Meaning |
|---|---|
| **Compliant** | PPE detected with confidence ≥ rule minimum |
| **Violation** | Explicit negative PPE (`no_helmet`, etc.) detected ≥ threshold, OR person clearly visible without PPE |
| **Review Required** | Ambiguous evidence — occlusion, low confidence, partial visibility |
| **Not Applicable** | Rule disabled or PPE category not active for this scene |

> **Important:** A failed detection is never treated as confirmed absence. Low-confidence or occluded scenes return `REVIEW_REQUIRED`.

---

## Quick Start (Local Development)

### Prerequisites

- Python 3.12+
- Node.js 22+
- SQLite (built-in — no PostgreSQL needed for dev) or PostgreSQL 14+

### 1. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Copy and configure environment
copy .env.example .env         # Windows
# cp .env.example .env         # macOS/Linux

# Start server (uses SQLite by default if PostgreSQL is unavailable)
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The server will:
1. Create all database tables automatically
2. Seed the default admin user (`admin@safevision.ai` / `AdminPass123!`)
3. Seed the 6 default safety rules
4. Check for model weights and enable **Demo Mode** if not found

### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

### 3. Default Credentials

```
Email:    admin@safevision.ai
Password: AdminPass123!
```

> **Security:** Change these in `.env` before any deployment.

---

## Model Configuration

### Option A: Run in Demo Mode (Default)

Demo mode activates automatically when model weights are not found. All detections are synthetic and clearly labeled as `[DEMO]` in the UI and API responses.

Demo mode is suitable for:
- UI development and testing
- Demonstrating the platform
- CI/CD pipelines

### Option B: Real YOLOv8 Inference

#### Standard COCO model (detects `person` only)

```bash
# Download YOLOv8 nano (smallest, CPU-friendly)
mkdir -p backend/models
cd backend/models
# If ultralytics is installed:
python -c "from ultralytics import YOLO; YOLO('yolov8n.pt')"
# Then copy yolov8n.pt to backend/models/
```

> The standard COCO model detects people but not PPE items. Safety rule evaluations will classify all PPE as **Review Required** (not available → not a confirmed violation).

#### PPE-specific model (recommended for full compliance analysis)

For full PPE detection, use a model trained on a PPE safety dataset such as:
- [Roboflow PPE Detection Dataset](https://roboflow.com/search?q=ppe)
- [Construction PPE Dataset](https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety)
- Fine-tuned YOLOv8 on your own labeled industrial dataset

```bash
# Set in backend/.env:
MODEL_WEIGHTS_PATH=./models/your-ppe-model.pt
DEMO_MODE=false
```

The system reads the model's actual class names and maps them to canonical PPE classes via `app/vision/class_mapping.py`. If a class like `hard hat` maps to canonical `helmet`, the rules engine works correctly.

#### Verifying model health

```bash
curl http://localhost:8000/api/v1/health/model
```

Response indicates `demo_mode`, `supports_ppe`, `class_names`, and `device` (cpu/cuda).

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./safevision.db` | PostgreSQL or SQLite URL |
| `SECRET_KEY` | *(required)* | JWT signing secret (≥32 chars) |
| `ALGORITHM` | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `120` | Token lifetime |
| `FRONTEND_ORIGINS` | `http://localhost:5173` | CORS allowed origins (comma-separated) |
| `UPLOAD_DIR` | `./uploads` | Directory for original file uploads |
| `MEDIA_DIR` | `./media` | Directory for annotated evidence images |
| `MODEL_WEIGHTS_PATH` | `./models/yolov8n.pt` | Path to YOLO weights file |
| `MODEL_CONFIDENCE` | `0.25` | Default confidence threshold |
| `MODEL_IOU` | `0.45` | Default IoU threshold |
| `DEMO_MODE` | `true` | Force demo mode regardless of weights |
| `MAX_IMAGE_SIZE_MB` | `20` | Maximum image upload size |
| `MAX_VIDEO_SIZE_MB` | `500` | Maximum video upload size |
| `MAX_VIDEO_DURATION_SECONDS` | `300` | Maximum video duration |
| `VIDEO_FRAME_INTERVAL` | `1.0` | Seconds between sampled frames |
| `MAX_FRAMES_PER_VIDEO` | `300` | Cap on frames analyzed per video |
| `SEED_ADMIN_EMAIL` | `admin@safevision.ai` | Initial admin email |
| `SEED_ADMIN_PASSWORD` | `AdminPass123!` | Initial admin password |
| `SEED_ORG_NAME` | `SafeVision Demo Org` | Initial organization name |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000/api/v1` | Backend API base URL |

> Never put secrets (JWT keys, database passwords, model API keys) in `VITE_` variables — they are embedded in the browser bundle.

---

## Production Deployment

### PostgreSQL setup

```bash
# In backend/.env, set:
DATABASE_URL=postgresql+psycopg2://user:password@host:5432/dbname
```

### Backend (production)

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

### Frontend (Vercel)

1. Set `VITE_API_BASE_URL` to your deployed backend URL in Vercel env vars
2. The included `vercel.json` handles SPA routing automatically

### Docker Compose (all services)

```bash
# Copy and configure
copy docker-compose.yml.example docker-compose.yml

# Start all services
docker compose up -d

# View logs
docker compose logs -f backend
```

The compose file starts PostgreSQL, the FastAPI backend, and the React frontend served by nginx.

---

## API Reference

API documentation is auto-generated by FastAPI:

- **Swagger UI:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc:** [http://localhost:8000/redoc](http://localhost:8000/redoc)

### Core endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/auth/signup` | Register new user |
| `POST` | `/api/v1/auth/login` | Login → JWT token |
| `GET` | `/api/v1/auth/me` | Current user info |
| `POST` | `/api/v1/analyses` | Upload + analyze (multipart) |
| `GET` | `/api/v1/analyses` | List analyses (paginated) |
| `GET` | `/api/v1/analyses/{id}/status` | Poll analysis status |
| `GET` | `/api/v1/analyses/{id}/evidence` | Download annotated image |
| `GET` | `/api/v1/findings` | List safety findings |
| `PATCH` | `/api/v1/findings/{id}/status` | Update finding status |
| `GET` | `/api/v1/reports/analyses/{id}/pdf` | Download PDF report |
| `GET` | `/api/v1/reports/analyses/{id}/csv` | Download CSV report |
| `GET` | `/api/v1/dashboard/summary` | KPI metrics |
| `GET` | `/api/v1/dashboard/trends` | Compliance trend data |
| `GET` | `/api/v1/health/model` | Model health status |

---

## Running Tests

```bash
cd backend
pip install pytest pytest-asyncio httpx
pytest tests/ -v
```

Test suite covers:
- `test_auth.py` — Signup, login, duplicate email, password hashing, token auth
- `test_analysis.py` — Upload validation, bad file types, org isolation, demo mode labeling
- `test_safety_rules.py` — Violation detection, review-required ambiguity, compliant state, disabled rule skip

> Tests use an in-memory SQLite database and never call the real YOLO model.

---

## Database Schema

The application uses 9 tables:

```
organizations → users → analyses → detections
                              └→ findings → finding_reviews
organizations → sites → analyses
organizations → safety_rules → findings
organizations → audit_logs
```

Tables are created automatically on startup via `Base.metadata.create_all()`. For production, run Alembic migrations:

```bash
alembic upgrade head
```

---

## Safety Rules

Default rules seeded at startup:

| Rule Key | PPE Category | Severity | Default |
|---|---|---|---|
| `helmet_compliance` | helmet | high | enabled |
| `vest_compliance` | safety_vest | high | enabled |
| `goggles_compliance` | goggles | medium | enabled |
| `gloves_compliance` | gloves | medium | enabled |
| `footwear_compliance` | safety_boots | low | enabled |
| `respiratory_compliance` | respirator | critical | enabled |

Rules are configurable per organization from **Settings → Safety Rules**.

---

## PPE Class Mapping

The vision system maps raw model class names to canonical classes:

| Model Class (examples) | Canonical Class |
|---|---|
| `person`, `worker` | `person` |
| `helmet`, `hard hat`, `hardhat` | `helmet` |
| `no helmet`, `no hard hat` | `no_helmet` |
| `safety vest`, `vest`, `hi-vis` | `safety_vest` |
| `goggles`, `safety glasses` | `goggles` |
| `mask`, `respirator`, `face mask` | `respirator` |

The mapping is configurable in `app/vision/class_mapping.py`.

---

## Security Notes

- Passwords are hashed with bcrypt (never stored in plaintext)
- File storage uses UUID-based keys (no path traversal possible)
- All API endpoints enforce organization isolation
- Login is rate-limited (5 requests/minute per IP)
- Error responses never include stack traces or internal paths
- JWT tokens are short-lived (configurable)

---

## Project Structure

```
WorkSafe/
├── backend/
│   ├── app/
│   │   ├── api/          # FastAPI route handlers
│   │   ├── core/         # Config, security, permissions
│   │   ├── db/           # SQLAlchemy engine + session
│   │   ├── models/       # ORM models (9 tables)
│   │   ├── schemas/      # Pydantic request/response models
│   │   ├── services/     # Business logic
│   │   ├── vision/       # YOLOv8 pipeline + safety rules
│   │   └── workers/      # Background job runner
│   ├── migrations/       # Alembic migrations
│   ├── scripts/          # seed_admin.py
│   ├── tests/            # pytest test suite
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── app/          # Router + providers
│   │   ├── components/   # Layout, charts, common UI
│   │   ├── context/      # AuthContext
│   │   ├── hooks/        # TanStack Query hooks
│   │   ├── pages/        # 8 application pages
│   │   ├── services/     # API client + service modules
│   │   └── types/        # TypeScript interfaces
│   ├── .env.example
│   ├── vercel.json
│   ├── nginx.conf
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## Limitations

1. **Demo mode**: All detections are synthetic. Clearly labeled in UI and API.
2. **Standard COCO model**: Detects people but not PPE. Use a PPE-trained model for full compliance analysis.
3. **Person-to-PPE association**: Proximity-based (IoU / zone overlap). Not pixel-level tracking.
4. **Video tracking**: No cross-frame identity tracking. "Unique person estimates" are approximations.
5. **Frame sampling**: Only sampled frames are analyzed. Events between samples are not captured.
6. **GPU**: CPU inference by default. GPU requires CUDA-enabled environment.

---

## License

MIT — see LICENSE file.
