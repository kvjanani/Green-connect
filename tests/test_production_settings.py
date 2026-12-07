"""Tests verifying production configuration guards for Vercel deployment."""
import os
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _run_settings_probe(env_overrides):
    env = os.environ.copy()
    for key in [
        "DEBUG",
        "DJANGO_SECRET_KEY",
        "DATABASE_URL",
        "ALLOWED_HOSTS",
        "CSRF_TRUSTED_ORIGINS",
        "USE_S3_STORAGE",
        "AWS_ACCESS_KEY_ID",
        "AWS_SECRET_ACCESS_KEY",
        "AWS_STORAGE_BUCKET_NAME",
        "VERCEL",
        "VERCEL_URL",
    ]:
        env.pop(key, None)
    env.update(env_overrides)
    return subprocess.run(
        [
            sys.executable,
            "-c",
            "import os; os.environ['DJANGO_SETTINGS_MODULE']='config.settings'; "
            "import django; django.setup(); from django.conf import settings; "
            "print(settings.DATABASES['default']['ENGINE'], settings.STORAGES['default']['BACKEND'], settings.ALLOWED_HOSTS)",
        ],
        cwd=BASE_DIR,
        env=env,
        capture_output=True,
        text=True,
    )


def test_production_requires_database_url():
    res = _run_settings_probe(
        {
            "DEBUG": "False",
            "DJANGO_SECRET_KEY": "prod-secret-test-key-value-1234567890",
            "USE_S3_STORAGE": "True",
            "AWS_ACCESS_KEY_ID": "test-key",
            "AWS_SECRET_ACCESS_KEY": "test-secret",
            "AWS_STORAGE_BUCKET_NAME": "test-bucket",
        }
    )
    assert res.returncode != 0
    assert "DATABASE_URL" in res.stderr


def test_production_requires_external_object_storage():
    res = _run_settings_probe(
        {
            "DEBUG": "False",
            "DJANGO_SECRET_KEY": "prod-secret-test-key-value-1234567890",
            "DATABASE_URL": "postgres://user:pass@localhost:5432/greenconnect",
            "USE_S3_STORAGE": "False",
        }
    )
    assert res.returncode != 0
    assert "USE_S3_STORAGE" in res.stderr


def test_seed_demo_data_blocked_in_production():
    res = subprocess.run(
        [sys.executable, "manage.py", "seed_demo_data"],
        cwd=BASE_DIR,
        env={
            **os.environ,
            "DEBUG": "False",
            "DJANGO_SECRET_KEY": "prod-secret-test-key-value-1234567890",
            "DATABASE_URL": "postgres://user:pass@localhost:5432/greenconnect",
            "USE_S3_STORAGE": "True",
            "AWS_ACCESS_KEY_ID": "test-key",
            "AWS_SECRET_ACCESS_KEY": "test-secret",
            "AWS_STORAGE_BUCKET_NAME": "test-bucket",
        },
        capture_output=True,
        text=True,
    )
    assert res.returncode != 0
    assert "DEBUG=False" in res.stderr


def test_production_accepts_postgres_s3_and_vercel_host():
    res = _run_settings_probe(
        {
            "DEBUG": "False",
            "DJANGO_SECRET_KEY": "prod-secret-test-key-value-1234567890",
            "DATABASE_URL": "postgres://user:pass@localhost:5432/greenconnect",
            "ALLOWED_HOSTS": ".vercel.app",
            "CSRF_TRUSTED_ORIGINS": "https://greenconnect.vercel.app",
            "USE_S3_STORAGE": "True",
            "AWS_ACCESS_KEY_ID": "test-key",
            "AWS_SECRET_ACCESS_KEY": "test-secret",
            "AWS_STORAGE_BUCKET_NAME": "test-bucket",
            "VERCEL": "1",
            "VERCEL_URL": "greenconnect-preview.vercel.app",
        }
    )
    assert res.returncode == 0, res.stderr
    assert "postgresql" in res.stdout
    assert "S3Storage" in res.stdout
    assert "greenconnect-preview.vercel.app" in res.stdout
