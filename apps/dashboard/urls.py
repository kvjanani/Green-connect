"""URL routes for Citizen, Staff, and Administrator dashboards."""
from django.urls import path

from . import views

app_name = "dashboard"

urlpatterns = [
    path("dashboard/", views.citizen_dashboard_view, name="citizen"),
    path("dashboard/home/", views.dashboard_router_view, name="router"),
    path("staff/dashboard/", views.staff_dashboard_view, name="staff"),
    path("admin-dashboard/", views.admin_dashboard_view, name="admin"),
    path("admin-dashboard/users/", views.admin_users_view, name="admin_users"),
    path("admin-dashboard/departments/", views.admin_departments_view, name="admin_departments"),
    path("admin-dashboard/categories/", views.admin_categories_view, name="admin_categories"),
    path("admin-dashboard/routing-rules/", views.admin_routing_rules_view, name="admin_routing_rules"),
    path("admin-dashboard/analytics/", views.admin_analytics_view, name="admin_analytics"),
]
