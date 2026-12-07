# GreenConnect

**See it. Report it. Solve it.**

GreenConnect is a full-stack **AI-Based Community Environmental Issue Detection and Smart Resolution Management System** built with Python, Django 5, Django REST Framework, Bootstrap 5, Leaflet/OpenStreetMap, Chart.js, and Google Gemini AI.

---

## Features

- **Citizen Reporting Wizard (`/report/`)**: 4-step workflow covering issue details, drag-and-drop/camera photo uploads with previews, interactive Leaflet map pinning + optional geolocation, and AI triage preview.
- **Public Issue Explorer (`/issues/`)**: Search, multi-criteria filters (category, status, priority, date range, location), pagination, and interactive map/list toggle.
- **Public Report Detail (`/issues/<uuid>/`)**: Evidence gallery, before/after resolution proof, chronological timeline, AI suggestion banner, community upvoting, comments, nearby reports, and citizen satisfaction rating.
- **AI Analysis Service (`apps/reports/ai_service.py`)**: Uses the official `google-genai` SDK when `GEMINI_API_KEY` is configured and validates structured JSON output; automatically runs in clearly labelled **Demo AI Mode** when no API key is configured.
- **Smart Priority & Department Routing**: Multi-factor priority scoring (AI severity, category weight, community upvotes, report age, human-review flag, admin override) + configurable `RoutingRule` engine.
- **Role-Based Dashboards**:
  - **Citizen Dashboard (`/dashboard/`)**: Stats, report tracker, timeline, updates, notifications, feedback prompts.
  - **Authority Staff Portal (`/staff/dashboard/`, `/staff/reports/`)**: Department/assignee-scoped queue, status transitions, public updates, private internal notes, before/after photo uploads.
  - **Administrator Command Center (`/admin-dashboard/`)**: KPIs, 5 Chart.js analytics charts, interactive map, user/staff management, departments, categories, smart routing rules, comment moderation, and CSV export.
- **In-App Notification Center (`/notifications/`)**: Navbar bell dropdown with unread count, mark-one/mark-all read, and extensible email notification hook.
- **REST API (`/api/v1/`)**: Full DRF endpoints for reports, location filtering, comments, support voting, AI analysis, notifications, dashboard stats, and admin CSV export.

---

## Technology Stack

- **Backend**: Python 3.12+, Django 5+, Django REST Framework
- **Database**: PostgreSQL (production via `DATABASE_URL`) / SQLite (local fallback)
- **AI**: Google Gemini Python SDK (`google-genai`) + Demo AI fallback
- **Frontend**: Django Templates, HTML5, CSS3, Bootstrap 5, Leaflet.js + OpenStreetMap, Chart.js
- **Media & Static**: Pillow, `django-storages` (S3/R2), WhiteNoise
- **Deployment & Testing**: Vercel (native Django/Python runtime + `.python-version`), WhiteNoise, `django-storages` (S3/R2), `pytest`, `pytest-django` (plus optional `Dockerfile` / `docker-compose.yml` for local PostgreSQL)

---

## Local Installation & Setup

### 1. Create and activate a virtual environment

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 2. Install dependencies

```bash
python -m pip install -r requirements.txt
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and adjust values as needed (leaving `DATABASE_URL` empty uses SQLite locally; leaving `GEMINI_API_KEY` empty uses Demo AI Mode):

```bash
cp .env.example .env
```

### 4. Database setup & migrations

```bash
python manage.py migrate
```

To use PostgreSQL locally, set `DATABASE_URL=postgres://user:password@localhost:5432/greenconnect` in `.env` before migrating.

### 5. Seed demo data

```bash
python manage.py seed_demo_data
```

### 6. Gemini API setup (Optional)

1. Create an API key in Google AI Studio.
2. Set `GEMINI_API_KEY=your-key` in `.env` (never commit `.env`).
3. Leave `GEMINI_API_KEY` empty to evaluate the platform in **Demo AI Mode**.

### 7. Run the development server

```bash
python manage.py runserver
```

Open http://127.0.0.1:8000/ in your browser.

---

## Demo Accounts (Local Development Only)

`python manage.py seed_demo_data` is restricted to `DEBUG=True` and **cannot run in production**. When run locally, it creates sample accounts (`admin_gc`, `staff_sanitation`, `staff_water`, `citizen_maya`, `citizen_liam`, `citizen_sofia`) using local passwords from `DEMO_ADMIN_PASSWORD`, `DEMO_STAFF_PASSWORD`, and `DEMO_CITIZEN_PASSWORD` in your `.env`, or generates random one-time local passwords printed to your terminal if unset.

| Role | Username | Email |
| :--- | :--- | :--- |
| Administrator | `admin_gc` | `admin@greenconnect.local` |
| Authority Staff (Sanitation) | `staff_sanitation` | `elena.sanitation@greenconnect.local` |
| Authority Staff (Water Works) | `staff_water` | `marcus.water@greenconnect.local` |
| Citizen | `citizen_maya` | `maya.patel@example.com` |
| Citizen | `citizen_liam` | `liam.chen@example.com` |
| Citizen | `citizen_sofia` | `sofia.rivera@example.com` |

---

## Running Automated Tests

```bash
pytest
```

Or check Django system health:

```bash
python manage.py check
```

---

## REST API Endpoints (`/api/v1/`)

| Method | Endpoint | Description | Auth |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/reports/` | List public reports (supports `q`, `category`, `status`, `priority`, `location`, `date_from`, `date_to`, `lat`, `lng`, `radius_km`) | Public |
| `POST` | `/api/v1/reports/` | Submit a new environmental report | Authenticated |
| `GET` | `/api/v1/reports/<uuid>/` | Retrieve full report details & AI suggestion | Public (or owner/staff if private) |
| `GET`, `POST` | `/api/v1/reports/<uuid>/comments/` | List or post sanitized public comments | GET Public / POST Auth |
| `POST` | `/api/v1/reports/<uuid>/support/` | Toggle unique community upvote | Authenticated |
| `POST` | `/api/v1/ai/analyze/` | Run Gemini AI (or Demo AI) analysis on text + images | Authenticated |
| `GET` | `/api/v1/notifications/` | List user notifications | Authenticated |
| `POST` | `/api/v1/notifications/<id>/read/` | Mark a notification read | Authenticated |
| `POST` | `/api/v1/notifications/mark-all-read/` | Mark all notifications read | Authenticated |
| `GET` | `/api/v1/dashboard/stats/` | Role-scoped dashboard statistics | Authenticated |
| `GET` | `/api/v1/reports/export/csv/` | Download CSV export of reports | Administrator |

---

## Deploying to Vercel

GreenConnect uses Vercel's native Django/Python framework detection (`manage.py`, `WSGI_APPLICATION`, `STATIC_ROOT`, `requirements.txt`, and `.python-version` set to `3.12`).

> **Important:**
> - **PostgreSQL is mandatory in production** (`DATABASE_URL`). SQLite is only for local development.
> - **External object storage is mandatory in production** (`USE_S3_STORAGE=True` with AWS S3, Cloudflare R2, or compatible S3 storage) because Vercel's serverless filesystem is ephemeral and cannot persist uploaded issue photos.
> - **Do not run `seed_demo_data` automatically in production.** If you ever load demo accounts into a staging database, change all demo passwords or delete those accounts before public launch.

### Step 1: Upload the project to GitHub

1. Create a new repository on GitHub.
2. Push your local GreenConnect project (making sure `.env` and `db.sqlite3` are not committed—they are already in `.gitignore`):
   ```bash
   git init
   git add .
   git commit -m "Initial GreenConnect project"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

### Step 2: Import the GitHub repository into Vercel

1. Sign in to [Vercel](https://vercel.com/) and click **Add New... -> Project**.
2. Import your GitHub repository.
3. Keep the **Framework Preset** as **Django** (auto-detected from `manage.py`) and leave the root directory as `./`.
4. Do not add custom build commands unless needed—Vercel automatically installs `requirements.txt` and runs `python manage.py collectstatic --noinput`.

### Step 3: Create or connect a PostgreSQL database and external media bucket

1. **PostgreSQL Database**: Create a managed PostgreSQL database (for example, via Vercel Marketplace Neon/Supabase or an external PostgreSQL provider) and copy its `postgresql://...` connection string.
2. **External Object Storage**: Create an AWS S3 bucket or Cloudflare R2 bucket for uploaded issue photos and resolution proof images, and generate an Access Key ID + Secret Access Key.
3. **Run initial migrations against PostgreSQL** from your local machine (using your production `DATABASE_URL`):
   ```bash
   # PowerShell example:
   $env:DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require"
   python manage.py migrate --noinput
   python manage.py createsuperuser
   ```

### Step 4: Set Environment Variables in Vercel

In Vercel under **Project Settings -> Environment Variables** (for **Production** and **Preview** as needed), add:

- `DEBUG` = `False`
- `DJANGO_SECRET_KEY` = *(generate a long 50+ character random string)*
- `DATABASE_URL` = *(your PostgreSQL connection string)*
- `ALLOWED_HOSTS` = `.vercel.app` *(add your custom domain too if applicable, comma-separated)*
- `CSRF_TRUSTED_ORIGINS` = `https://*.vercel.app` *(or `https://your-project.vercel.app`, comma-separated)*
- `USE_S3_STORAGE` = `True`
- `AWS_ACCESS_KEY_ID` = *(your S3/R2 access key)*
- `AWS_SECRET_ACCESS_KEY` = *(your S3/R2 secret key)*
- `AWS_STORAGE_BUCKET_NAME` = *(your bucket name)*
- `AWS_S3_REGION_NAME` = `auto` *(for Cloudflare R2, or your AWS region e.g. `us-east-1`)*
- `AWS_S3_ENDPOINT_URL` = *(required for Cloudflare R2/MinIO, e.g. `https://<account-id>.r2.cloudflarestorage.com`; leave unset for standard AWS S3)*
- `AWS_S3_CUSTOM_DOMAIN` = *(optional public bucket/CDN domain)*
- `AWS_QUERYSTRING_AUTH` = `False` *(set `True` if your bucket serves private signed URLs)*
- `GEMINI_API_KEY` = *(optional Google Gemini API key; omit to run in Demo AI Mode)*
- `GEMINI_MODEL` = `gemini-2.5-flash`
- `DEFAULT_FROM_EMAIL` = `noreply@yourdomain.com`

### Step 5: Deploy and verify `/healthz/`

1. Click **Deploy** in Vercel (or redeploy after saving environment variables).
2. Once the build finishes, open `https://<your-vercel-domain>/healthz/` in your browser or with `curl`.
3. Confirm it returns HTTP `200 OK` with JSON:
   ```json
   {"status": "ok", "service": "greenconnect"}
   ```
4. Review [docs/launch-checklist.md](docs/launch-checklist.md) before sharing the live URL publicly.

### Local Docker PostgreSQL (Optional)

Set a unique local `POSTGRES_PASSWORD` in your untracked `.env` file before starting Docker. The included configuration intentionally refuses to start with a shared default password.

```bash
docker compose up --build
```
