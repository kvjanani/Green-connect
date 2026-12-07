"""Smoke tests verifying all required public, auth, citizen, staff, and admin pages render cleanly."""
import pytest
from django.urls import reverse

from apps.reports.services import create_report_with_workflow


@pytest.mark.django_db
def test_all_required_pages_render(client, users, categories, routing_rules):
    report = create_report_with_workflow(
        reporter=users["citizen_a"],
        cleaned_data={
            "title": "Street litter near central park",
            "description": "Overflowing litter bin along main park entrance path.",
            "category": categories["waste"],
            "address": "10 Park Lane",
            "latitude": 37.7749,
            "longitude": -122.4194,
            "confirmed_accurate": True,
        },
    )

    # Public pages
    for url in [
        reverse("core:home"),
        reverse("reports:list"),
        reverse("reports:detail", kwargs={"tracking_id": report.tracking_id}),
        reverse("core:about"),
        reverse("core:privacy"),
        reverse("core:contact"),
        reverse("accounts:register"),
        reverse("accounts:login"),
        reverse("accounts:password_reset"),
        reverse("healthz"),
    ]:
        resp = client.get(url)
        assert resp.status_code == 200, f"Failed GET {url}: {resp.status_code}"

    # Citizen pages
    client.force_login(users["citizen_a"])
    for url in [
        reverse("accounts:profile"),
        reverse("reports:create"),
        reverse("dashboard:citizen"),
        reverse("reports:my_reports"),
        reverse("notifications:list"),
    ]:
        resp = client.get(url)
        assert resp.status_code == 200, f"Failed citizen GET {url}: {resp.status_code}"

    # Staff pages
    client.force_login(users["staff_san"])
    for url in [
        reverse("dashboard:staff"),
        reverse("reports:staff_list"),
        reverse("reports:staff_detail", kwargs={"tracking_id": report.tracking_id}),
    ]:
        resp = client.get(url)
        assert resp.status_code == 200, f"Failed staff GET {url}: {resp.status_code}"

    # Admin pages
    client.force_login(users["admin"])
    for url in [
        reverse("dashboard:admin"),
        reverse("dashboard:admin_users"),
        reverse("dashboard:admin_departments"),
        reverse("dashboard:admin_categories"),
        reverse("dashboard:admin_routing_rules"),
        reverse("dashboard:admin_analytics"),
    ]:
        resp = client.get(url)
        assert resp.status_code == 200, f"Failed admin GET {url}: {resp.status_code}"
