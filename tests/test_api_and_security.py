"""Tests for comment moderation, unique upvote limits, and DRF API endpoints."""
import pytest
from django.urls import reverse

from apps.reports.models import Comment, SupportVote
from apps.reports.services import create_report_with_workflow


@pytest.mark.django_db
def test_upvote_uniqueness_and_toggle(client, users, categories, routing_rules):
    report = create_report_with_workflow(
        reporter=users["citizen_a"],
        cleaned_data={
            "title": "Water leak at 5th Ave",
            "description": "Pipe leaking continuously along the curb.",
            "category": categories["water"],
            "address": "5th Ave",
            "latitude": 37.775,
            "longitude": -122.418,
            "confirmed_accurate": True,
        },
    )
    client.force_login(users["citizen_b"])
    url = reverse("api:report_support", kwargs={"tracking_id": report.tracking_id})

    # First POST adds support
    r1 = client.post(url)
    assert r1.status_code == 200
    assert r1.json()["supported"] is True
    assert r1.json()["support_count"] == 1
    assert SupportVote.objects.filter(report=report, user=users["citizen_b"]).count() == 1

    # Second POST toggles off (never creates duplicate row)
    r2 = client.post(url)
    assert r2.status_code == 200
    assert r2.json()["supported"] is False
    assert r2.json()["support_count"] == 0


@pytest.mark.django_db
def test_comment_sanitization_and_admin_moderation(client, users, categories, routing_rules):
    report = create_report_with_workflow(
        reporter=users["citizen_a"],
        cleaned_data={
            "title": "Blocked storm drain",
            "description": "Storm drain full of debris after rain.",
            "category": categories["waste"],
            "address": "2nd Street",
            "latitude": 37.775,
            "longitude": -122.418,
            "confirmed_accurate": True,
        },
    )
    client.force_login(users["citizen_b"])
    client.post(
        reverse("reports:add_comment", kwargs={"tracking_id": report.tracking_id}),
        {"body": "<script>xss()</script>Confirmed puddle is getting deeper."},
    )
    comment = Comment.objects.get(report=report)
    assert "<script>" not in comment.body
    assert "Confirmed puddle" in comment.body

    # Citizen cannot moderate comments
    mod_url = reverse(
        "reports:moderate_comment",
        kwargs={"tracking_id": report.tracking_id, "comment_id": comment.id},
    )
    assert client.post(mod_url).status_code == 403

    # Admin hides comment from public API and public detail page
    client.force_login(users["admin"])
    assert client.post(mod_url).status_code == 302
    comment.refresh_from_db()
    assert comment.is_hidden is True

    client.force_login(users["citizen_a"])
    api_comments = client.get(
        reverse("api:report_comments", kwargs={"tracking_id": report.tracking_id})
    )
    assert api_comments.status_code == 200
    assert api_comments.json()["count"] == 0


@pytest.mark.django_db
def test_api_endpoints_and_csv_export(client, users, categories, routing_rules):
    report = create_report_with_workflow(
        reporter=users["citizen_a"],
        cleaned_data={
            "title": "Burst pipe near plaza",
            "description": "Clean water pouring across pedestrian crosswalk.",
            "category": categories["water"],
            "address": "Plaza Ave",
            "latitude": 37.780,
            "longitude": -122.410,
            "confirmed_accurate": True,
        },
    )

    # Public list + location radius filter
    list_resp = client.get(
        reverse("api:reports_list_create"),
        {"lat": "37.780", "lng": "-122.410", "radius_km": "5"},
    )
    assert list_resp.status_code == 200
    assert list_resp.json()["count"] == 1

    # Detail API
    detail_resp = client.get(reverse("api:report_detail", kwargs={"tracking_id": report.tracking_id}))
    assert detail_resp.status_code == 200
    assert detail_resp.json()["title"] == "Burst pipe near plaza"

    # AI Analyze API (requires auth)
    assert client.post(reverse("api:ai_analyze"), {"description": "Garbage overflow"}).status_code == 403
    client.force_login(users["citizen_a"])
    ai_resp = client.post(
        reverse("api:ai_analyze"),
        {"title": "Overflowing trash", "description": "Three garbage bins overflowing onto road."},
    )
    assert ai_resp.status_code == 200
    assert "analysis" in ai_resp.json()

    # Dashboard stats API
    stats_resp = client.get(reverse("api:dashboard_stats"))
    assert stats_resp.status_code == 200
    assert stats_resp.json()["total_reports"] == 1

    # CSV Export restricted to Administrator
    csv_url = reverse("api:reports_export_csv")
    assert client.get(csv_url).status_code == 403
    client.force_login(users["admin"])
    csv_resp = client.get(csv_url)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp["Content-Type"]
    assert b"Burst pipe near plaza" in csv_resp.content
