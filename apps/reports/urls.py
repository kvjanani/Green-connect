"""URL routes for citizen and staff report pages."""
from django.urls import path

from . import views

app_name = "reports"

urlpatterns = [
    path("issues/", views.issue_list_view, name="list"),
    path("issues/<uuid:tracking_id>/", views.issue_detail_view, name="detail"),
    path("issues/<uuid:tracking_id>/support/", views.toggle_support_view, name="toggle_support"),
    path("issues/<uuid:tracking_id>/comment/", views.add_comment_view, name="add_comment"),
    path("issues/<uuid:tracking_id>/add-evidence/", views.add_evidence_view, name="add_evidence"),
    path("issues/<uuid:tracking_id>/feedback/", views.submit_feedback_view, name="submit_feedback"),
    path(
        "issues/<uuid:tracking_id>/moderate-comment/<int:comment_id>/",
        views.moderate_comment_view,
        name="moderate_comment",
    ),
    path("report/", views.report_create_view, name="create"),
    path("report/<uuid:tracking_id>/confirmation/", views.report_confirmation_view, name="confirmation"),
    path("report/<uuid:tracking_id>/edit/", views.report_edit_view, name="edit"),
    path("my-reports/", views.my_reports_view, name="my_reports"),
    path("staff/reports/", views.staff_report_list_view, name="staff_list"),
    path("staff/reports/<uuid:tracking_id>/", views.staff_report_detail_view, name="staff_detail"),
]
