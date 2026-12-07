"""Shared pytest fixtures for GreenConnect tests."""
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
import pytest

from apps.accounts.models import CustomUser
from apps.departments.models import Department, IssueCategory, RoutingRule


@pytest.fixture
def departments(db):
    san = Department.objects.create(
        name="Sanitation Department",
        code="SAN",
        sla_hours=48,
        contact_email="san@example.com",
    )
    wat = Department.objects.create(
        name="Water Works Department",
        code="WAT",
        sla_hours=24,
        contact_email="wat@example.com",
    )
    return {"sanitation": san, "water": wat}


@pytest.fixture
def categories(db, departments):
    waste = IssueCategory.objects.create(
        name="Waste Management",
        ai_key="waste",
        base_severity_weight=3,
        default_department=departments["sanitation"],
    )
    water = IssueCategory.objects.create(
        name="Water Leakage",
        ai_key="water",
        base_severity_weight=3,
        default_department=departments["water"],
    )
    return {"waste": waste, "water": water}


@pytest.fixture
def routing_rules(db, categories, departments):
    r1 = RoutingRule.objects.create(
        name="Waste -> Sanitation",
        category=categories["waste"],
        department=departments["sanitation"],
        min_priority="medium",
        priority_boost=5,
        rule_order=10,
    )
    r2 = RoutingRule.objects.create(
        name="Toxic Waste -> Water",
        category=categories["waste"],
        department=departments["water"],
        min_priority="urgent",
        keywords="toxic,chemical",
        priority_boost=20,
        rule_order=5,
    )
    return {"default_waste": r1, "toxic_waste": r2}


@pytest.fixture
def users(db, departments):
    admin = CustomUser.objects.create_user(
        username="admin_test",
        email="admin_test@example.com",
        password="Password123!",
        role=CustomUser.ROLE_ADMIN,
        is_staff=True,
        is_superuser=True,
    )
    staff_san = CustomUser.objects.create_user(
        username="staff_san",
        email="staff_san@example.com",
        password="Password123!",
        role=CustomUser.ROLE_STAFF,
    )
    staff_san.profile.department = departments["sanitation"]
    staff_san.profile.save()

    staff_wat = CustomUser.objects.create_user(
        username="staff_wat",
        email="staff_wat@example.com",
        password="Password123!",
        role=CustomUser.ROLE_STAFF,
    )
    staff_wat.profile.department = departments["water"]
    staff_wat.profile.save()

    citizen_a = CustomUser.objects.create_user(
        username="citizen_a",
        email="citizen_a@example.com",
        password="Password123!",
        role=CustomUser.ROLE_CITIZEN,
    )
    citizen_b = CustomUser.objects.create_user(
        username="citizen_b",
        email="citizen_b@example.com",
        password="Password123!",
        role=CustomUser.ROLE_CITIZEN,
    )
    return {
        "admin": admin,
        "staff_san": staff_san,
        "staff_wat": staff_wat,
        "citizen_a": citizen_a,
        "citizen_b": citizen_b,
    }


@pytest.fixture
def sample_png():
    buf = BytesIO()
    img = Image.new("RGB", (64, 64), color=(34, 197, 94))
    img.save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile("evidence.png", buf.read(), content_type="image/png")
