# GreenConnect Production Launch Checklist (Vercel)

Complete every item below before making a Vercel deployment public.

## 1. Environment & Secrets (Vercel Project Settings)
- [ ] Set `DEBUG=False`.
- [ ] Generate and set a unique 50+ character `DJANGO_SECRET_KEY`.
- [ ] Set `DATABASE_URL` to your managed PostgreSQL connection string (SQLite is disabled in production).
- [ ] Set `ALLOWED_HOSTS` (e.g., `.vercel.app,yourdomain.com`).
- [ ] Set `CSRF_TRUSTED_ORIGINS` (e.g., `https://your-app.vercel.app,https://yourdomain.com`).
- [ ] Optionally set `GEMINI_API_KEY` and `GEMINI_MODEL` for live Gemini AI triage (if omitted, Demo AI Mode runs transparently).

## 2. Persistent External Media Storage (Mandatory in Production)
- [ ] Set `USE_S3_STORAGE=True`.
- [ ] Configure `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_STORAGE_BUCKET_NAME` (AWS S3, Cloudflare R2, or S3-compatible bucket).
- [ ] Set `AWS_S3_REGION_NAME` (e.g., `auto` for R2 or `us-east-1` for S3) and `AWS_S3_ENDPOINT_URL` / `AWS_S3_CUSTOM_DOMAIN` if using R2 or custom CDN.
- [ ] Confirm image uploads from `/report/` persist in your object storage bucket and render on `/issues/<uuid>/`.

## 3. Database Migrations & Demo Account Hygiene
- [ ] Run `python manage.py migrate --noinput` against the production PostgreSQL `DATABASE_URL`.
- [ ] Do **NOT** run `seed_demo_data` automatically in production.
- [ ] Create your real administrator account with `python manage.py createsuperuser` and configure production departments/categories via `/admin-dashboard/` or Django Admin.
- [ ] **Mandatory Demo Password / Account Hygiene**: If any database ever had seeded demo accounts (`admin_gc`, `staff_sanitation`, `staff_water`, `citizen_maya`, `citizen_liam`, `citizen_sofia`), **change every seeded user's password immediately or delete those demo accounts** before public launch.

## 4. Security, Static Assets & Smoke Verification
- [ ] Confirm HTTPS redirect and secure cookie settings are active (`DEBUG=False`).
- [ ] Confirm static CSS/JS/SVG assets load from `/static/` on `/`.
- [ ] Visit `https://<your-app>.vercel.app/healthz/` and verify `200 OK` (`{"status": "ok", "service": "greenconnect"}`).
- [ ] Run `python manage.py check --deploy` and `pytest` prior to tagging the release.
