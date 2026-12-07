"""Tests for report creation, ownership, priority calculation, department routing, and AI validation."""
from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.notifications.models import Notification
from apps.reports.ai_service import analyze_report_with_ai, validate_ai_payload
from apps.reports.models import InternalNote, Report
from apps.reports.priority_service import compute_priority_score, recalculate_report_priority
from apps.reports.services import create_report_with_workflow, toggle_support_vote


@pytest.mark.django_db
def test_report_creation_workflow_routing_and_notification(client, users, categories, routing_rules, sample_png):
    client.force_login(users["citizen_a"])
    resp = client.post(
        reverse("reports:create"),
        {
            "title": "Overflowing waste bin at Elm Plaza",
            "description": "Garbage has been piling up around the public bin for three days.",
            "category": categories["waste"].id,
            "observed_at": timezone.now().strftime("%Y-%m-%dT%H:%M"),
            "confirmed_accurate": "on",
            "address": "100 Elm Plaza",
            "latitude": "37.774900",
            "longitude": "-122.419400",
            "evidence_images": sample_png,
        },
    )
    assert resp.status_code == 302
    report = Report.objects.get(title="Overflowing waste bin at Elm Plaza")
    assert report.assigned_department.code == "SAN"
    assert report.status == Report.STATUS_ASSIGNED
    assert report.images.count() == 1
    assert report.ai_analysis is not None
    assert report.ai_analysis.is_demo_mode is True
    assert Notification.objects.filter(recipient=users["citizen_a"], report=report).exists()


@pytest.mark.django_db
def test_keyword_routing_rule_priority(users, categories, routing_rules):
    report = create_report_with_workflow(
        reporter=users["citizen_a"],
        cleaned_data={
            "title": "Toxic chemical waste drums dumped",
            "description": "Suspected chemical barrels leaking near storm grate.",
            "category": categories["waste"],
            "address": "Canal Road",
            "latitude": 37.77,
            "longitude": -122.41,
            "confirmed_accurate": True,
        },
    )
    # Matches toxic_waste rule (rule_order=5 -> Water Works, min_priority=urgent)
    assert report.assigned_department.code == "WAT"
    assert report.priority == Report.PRIORITY_URGENT


@pytest.mark.django_db
def test_report_ownership_and_staff_department_access(client, users, categories, routing_rules):
    report = create_report_with_workflow(
        reporter=users["citizen_a"],
        cleaned_data={
            "title": "Broken park trash container",
            "description": "Container lid broken and trash scattered across walkway.",
            "category": categories["waste"],
            "address": "Park Ave",
            "latitude": 37.77,
            "longitude": -122.41,
            "confirmed_accurate": True,
        },
    )
    InternalNote.objects.create(report=report, author=users["staff_san"], note="Secret staff dispatch info")

    # Citizen B cannot edit Citizen A's report
    client.force_login(users["citizen_b"])
    assert client.get(reverse("reports:edit", kwargs={"tracking_id": report.tracking_id})).status_code == 403

    # Citizen A can edit own report, and public detail NEVER shows internal note
    client.force_login(users["citizen_a"])
    assert client.get(reverse("reports:edit", kwargs={"tracking_id": report.tracking_id})).status_code == 200
    detail_resp = client.get(reverse("reports:detail", kwargs={"tracking_id": report.tracking_id}))
    assert detail_resp.status_code == 200
    assert b"Secret staff dispatch info" not in detail_resp.content

    # Water staff cannot access Sanitation-assigned report
    client.force_login(users["staff_wat"])
    assert client.get(reverse("reports:staff_detail", kwargs={"tracking_id": report.tracking_id})).status_code == 403

    # Sanitation staff CAN access Sanitation-assigned report and see internal note
    client.force_login(users["staff_san"])
    staff_resp = client.get(reverse("reports:staff_detail", kwargs={"tracking_id": report.tracking_id}))
    assert staff_resp.status_code == 200
    assert b"Secret staff dispatch info" in staff_resp.content


@pytest.mark.django_db
def test_priority_score_calculation_and_admin_override(users, categories, routing_rules):
    score = compute_priority_score(
        severity="high",
        category_weight=3,
        support_count=4,
        age_days=5,
        requires_human_review=True,
        rule_boost=5,
    )
    # 45 + 18 + 12 + 10 + 5 + 5 = 95
    assert score == 95

    report = create_report_with_workflow(
        reporter=users["citizen_a"],
        cleaned_data={
            "title": "Minor street litter",
            "description": "Small pile of paper wrappers near bench.",
            "category": categories["waste"],
            "address": "Oak St",
            "latitude": 37.77,
            "longitude": -122.41,
            "confirmed_accurate": True,
        },
    )
    report.priority = Report.PRIORITY_LOW
    report.priority_overridden = True
    report.save()

    # Upvoting increases score, but overridden priority remains locked
    toggle_support_vote(report, users["citizen_b"])
    report.refresh_from_db()
    assert report.support_count == 1
    assert report.priority == Report.PRIORITY_LOW


def test_ai_response_validation_and_demo_mode(settings):
    settings.GEMINI_API_KEY = ""
    validated = validate_ai_payload(
        {
            "category": "INVALID_CAT",
            "confidence": 145,
            "severity": "extreme",
            "priority": "urgent",
            "suggested_department": "<b>Water Works</b>",
            "summary": "<script>alert(1)</script>Leak detected",
            "recommended_action": "Dispatch crew",
            "requires_human_review": False,
        }
    )
    assert validated["category"] == "other"
    assert validated["confidence"] == 100.0
    assert validated["severity"] == "medium"
    assert validated["priority"] == "urgent"
    assert "<script>" not in validated["summary"]
    assert "<b>" not in validated["suggested_department"]

    demo = analyze_report_with_ai(
        title="Open sewage leak near school",
        description="Sewage overflowing onto sidewalk near elementary school.",
    )
    assert demo["is_demo_mode"] is True
    assert demo["result"]["category"] == "drainage"
    assert demo["result"]["priority"] == "urgent"
