# GreenConnect Public Repository & Vercel Deployment Checklist

Use this guide before pushing GreenConnect to a public GitHub repository and deploying it on Vercel.

---

## 1. Upload to a Public GitHub Repository

1. Verify `.gitignore` is intact and confirm no `.env`, `.env.local`, `db.sqlite3`, `.venv/`, `media/`, `staticfiles/`, `.vercel/`, or log files are staged.
2. Confirm `.env.example` contains placeholder values only—never real passwords, API keys, or database URLs.
3. Push the `GreenConnect` folder contents to GitHub:
   ```bash
   git init
   git add .
   git status
   git commit -m "Add GreenConnect Django application"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

---

## 2. Create the Production PostgreSQL Database & External Image Storage

1. **PostgreSQL Database** (required when `DEBUG=False`):
   - Provision a managed PostgreSQL database (for example, Neon, Supabase, or Vercel Marketplace Postgres).
   - Copy the full `postgresql://...` connection string (including `?sslmode=require`).
2. **External Object Storage** (required when `DEBUG=False` for uploaded report photos and resolution proof images):
   - Create an AWS S3 bucket or Cloudflare R2 bucket.
   - Create an access key pair (`AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`) with read/write object permissions for that bucket only.
   - Note the bucket name (`AWS_STORAGE_BUCKET_NAME`), region (`AWS_S3_REGION_NAME`), and endpoint URL (`AWS_S3_ENDPOINT_URL`, required for R2/MinIO).

---

## 3. Deploy Through Vercel

1. Sign in to [Vercel](https://vercel.com/) and choose **Add New... -> Project**.
2. Import your GitHub repository.
3. Confirm Framework Preset is **Django** (auto-detected via `manage.py`, `WSGI_APPLICATION`, `STATIC_ROOT`, `requirements.txt`, and `.python-version`).
4. Before clicking **Deploy** (or before promoting to production), enter all secrets and production settings strictly in **Vercel -> Project Settings -> Environment Variables**.

---

## 4. Required Environment-Variable Names (Enter Secrets Only in Vercel)

**Never put real secret values in GitHub or `.env.example`.** Enter these in Vercel:

### Required Production Variables
- `DEBUG` -> `False`
- `DJANGO_SECRET_KEY` -> *(50+ character random secret key)*
- `DATABASE_URL` -> *(your PostgreSQL connection string)*
- `ALLOWED_HOSTS` -> `.vercel.app` *(plus any custom domain, comma-separated)*
- `CSRF_TRUSTED_ORIGINS` -> `https://*.vercel.app` *(plus any custom `https://` domain, comma-separated)*
- `USE_S3_STORAGE` -> `True`
- `AWS_ACCESS_KEY_ID` -> *(your S3/R2 access key)*
- `AWS_SECRET_ACCESS_KEY` -> *(your S3/R2 secret key)*
- `AWS_STORAGE_BUCKET_NAME` -> *(your S3/R2 bucket name)*
- `AWS_S3_REGION_NAME` -> *(e.g. `auto` for Cloudflare R2 or `us-east-1` for AWS S3)*

### Optional / Provider-Specific Variables
- `AWS_S3_ENDPOINT_URL` *(required for Cloudflare R2 or MinIO; omit for standard AWS S3)*
- `AWS_S3_CUSTOM_DOMAIN` *(optional public media CDN/bucket domain)*
- `AWS_QUERYSTRING_AUTH` *(`False` for public bucket domain, `True` for signed URLs)*
- `GEMINI_API_KEY` *(optional; if omitted, AI triage runs in clearly labelled Demo AI Mode)*
- `GEMINI_MODEL` *(defaults to `gemini-2.5-flash`)*
- `DEFAULT_FROM_EMAIL`
- `EMAIL_BACKEND`
- `DB_CONN_MAX_AGE`
- `REPORT_RATE_LIMIT_PER_HOUR`
- `COMMENT_RATE_LIMIT_PER_HOUR`

---

## 5. Run Production Database Migrations & Create Admin

Run migrations once against your production PostgreSQL database from a secure local terminal (do **not** run `seed_demo_data` in production; it is blocked whenever `DEBUG=False`):

```bash
# PowerShell example
$env:DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require"
python manage.py migrate --noinput
python manage.py createsuperuser
```

---

## 6. Final Security Checks Before Going Live

- [ ] Confirm `DEBUG=False` in Vercel Environment Variables.
- [ ] Confirm `DJANGO_SECRET_KEY` is unique and never reused from local development.
- [ ] Confirm `DATABASE_URL` points to PostgreSQL (SQLite is disabled in production).
- [ ] Confirm `USE_S3_STORAGE=True` and photo uploads save to S3/R2, not local disk.
- [ ] Confirm `seed_demo_data` was **not** run on the production database; if any staging/demo accounts exist, change all their passwords or delete those accounts before public launch.
- [ ] Open `https://<your-vercel-domain>/healthz/` and verify HTTP `200 OK` (`{"status": "ok", "service": "greenconnect"}`).
- [ ] Open `/`, `/issues/`, and `/admin-dashboard/` (as your new superuser) to confirm static CSS/JS, maps, and permissions work properly.
