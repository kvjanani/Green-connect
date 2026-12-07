"""Tests for user registration, authentication, Django Group syncing, and role permissions."""
import pytest
from django.urls import reverse

from apps.accounts.models import CustomUser


@pytest.mark.django_db
def test_citizen_registration_and_group_sync(client):
    response = client.post(
        reverse("accounts:register"),
        {
            "username": "new_citizen",
            "first_name": "Jordan",
            "last_name": "Lee",
            "email": "jordan.lee@example.com",
            "neighborhood": "Parkside",
            "password1": "SafePass987!",
            "password2": "SafePass987!",
        },
    )
    assert response.status_code == 302
    user = CustomUser.objects.get(username="new_citizen")
    assert user.role == CustomUser.ROLE_CITIZEN
    assert user.groups.filter(name="Citizen").exists()
    assert user.profile.neighborhood == "Parkside"


@pytest.mark.django_db
def test_login_with_email_and_role_redirects(client, users):
    # Citizen login via email
    resp = client.post(
        reverse("accounts:login"),
        {"username": "citizen_a@example.com", "password": "Password123!"},
    )
    assert resp.status_code == 302
    assert resp.url == "/dashboard/"

    client.logout()
    # Staff login
    resp = client.post(
        reverse("accounts:login"),
        {"username": "staff_san", "password": "Password123!"},
    )
    assert resp.status_code == 302
    assert resp.url == "/staff/dashboard/"


@pytest.mark.django_db
def test_role_dashboard_permissions(client, users):
    # Citizen cannot access staff or admin dashboards
    client.force_login(users["citizen_a"])
    assert client.get(reverse("dashboard:citizen")).status_code == 200
    assert client.get(reverse("dashboard:staff")).status_code == 403
    assert client.get(reverse("dashboard:admin")).status_code == 403
    assert client.get(reverse("dashboard:admin_users")).status_code == 403

    # Staff can access staff dashboard, but not admin dashboard
    client.force_login(users["staff_san"])
    assert client.get(reverse("dashboard:staff")).status_code == 200
    assert client.get(reverse("dashboard:admin")).status_code == 403

    # Admin can access all dashboards
    client.force_login(users["admin"])
    assert client.get(reverse("dashboard:admin")).status_code == 200
    assert client.get(reverse("dashboard:admin_users")).status_code == 200
    assert client.get(reverse("dashboard:admin_routing_rules")).status_code == 200
