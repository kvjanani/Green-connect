# GreenConnect System Architecture

## 1. Architectural Overview

GreenConnect is a modular Django 5 monolith using server-rendered Django Templates (Bootstrap 5, Leaflet.js, Chart.js) paired with a Django REST Framework (`/api/v1/`) API layer.

```text
Citizen / Staff / Admin Browser
        │
        ├──► Django Views (HTML + CSRF + Session Auth)
        │         ├── apps.core (Landing, About, Privacy, Contact, Permissions)
        │         ├── apps.accounts (CustomUser, UserProfile, Groups)
        │         ├── apps.departments (Department, IssueCategory, RoutingRule)
        │         ├── apps.reports (Multi-step Wizard, Explorer, Staff Workspace)
        │         ├── apps.notifications (In-app Notification Center)
        │         └── apps.dashboard (Citizen, Staff & Admin Dashboards + Charts)
        │
        └──► DRF API (/api/v1/)
                  ├── /reports/ (List, Create, Location/Radius Filter)
                  ├── /ai/analyze/ (Server-side Gemini SDK or Demo AI Mode)
                  └── /reports/export/csv/ (Admin CSV Export)
```

## 2. Core Data Model & Relationships

- **`CustomUser` & `UserProfile`** (`apps.accounts`): Extends `AbstractUser` with `role` (`citizen`, `staff`, `admin`) synchronized automatically to Django Groups (`Citizen`, `Authority Staff`, `Administrator`). `UserProfile` links staff users to a `Department`.
- **`Department`, `IssueCategory`, `RoutingRule`** (`apps.departments`): Defines municipal departments with SLA hours, environmental categories with base severity weights and AI keys, and ordered keyword/category routing rules.
- **`Report`** (`apps.reports`): Identified publicly by `tracking_id` (`UUIDField`), stores reporter, category, department, assignee, status lifecycle, priority score, geolocation (`latitude`, `longitude`, `address`), SLA target, and `AIAnalysis` reference.
- **Audit & Collaboration Models**: `ReportImage` (evidence, before, after), `ReportStatusHistory`, `ReportAssignment`, `ReportUpdate` (public), `InternalNote` (staff/admin only), `Comment` (moderatable), `SupportVote` (unique `(report, user)` constraint), `ResolutionFeedback` (1-5 rating), and `Notification`.

## 3. AI Triage & Smart Routing Pipeline

1. **AI Triage (`apps/reports/ai_service.py`)**:
   - When `GEMINI_API_KEY` is configured server-side, calls Google Gemini (`google-genai`) with `response_mime_type="application/json"` using text and up to 3 uploaded Pillow-verified images.
   - Validates JSON against strict schema (`category`, `confidence`, `severity`, `priority`, `suggested_department`, `summary`, `recommended_action`, `requires_human_review`).
   - When `GEMINI_API_KEY` is absent, runs **Demo AI Mode** (explicitly labelled) using category hints, keyword heuristics, and image presence.
2. **Routing (`apps/reports/routing_service.py`)**:
   - Evaluates active `RoutingRule` rows by `rule_order` and keyword match; falls back to `IssueCategory.default_department`.
   - Calculates `target_resolution_date` from `Department.sla_hours`.
3. **Priority Scoring (`apps/reports/priority_service.py`)**:
   - Combines AI severity, category weight, community upvotes, report age, human-review flag, and rule boost, respecting administrator manual overrides.

## 4. Production Hosting & Storage (Vercel)

- **Compute & Static Assets**: Deployed on Vercel using Vercel's native Django/Python framework detection (`manage.py`, `WSGI_APPLICATION`, `STATIC_ROOT`, and `.python-version`). Static files are collected into `staticfiles/` during build and served cleanly with WhiteNoise support.
- **Database**: PostgreSQL is strictly required in production (`DEBUG=False`) via `DATABASE_URL`; SQLite is permitted only in local development and test runs.
- **Media Storage**: Uploaded report photos and resolution evidence use S3/R2-compatible external object storage (`USE_S3_STORAGE=True` via `django-storages` + `boto3`), mandatory in production so files never rely on ephemeral serverless local disks.

## 5. Security Boundaries

- Object-level authorization enforces citizen ownership for report edits, strict hiding of `InternalNote` from non-staff, and department/assignee scoping for Authority Staff.
- Uploaded images are verified for size, extension, and valid image headers via Pillow.
- Public text inputs are stripped of HTML tags and rate-limited per user for report creation and commenting.
