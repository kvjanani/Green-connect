"""URL routes for GreenConnect REST API v1."""
from django.urls import path

from . import api_views

app_name = "api"

urlpatterns = [
    path("reports/", api_views.ReportListCreateAPIView.as_view(), name="reports_list_create"),
    path("reports/export/csv/", api_views.AdminReportCSVExportAPIView.as_view(), name="reports_export_csv"),
    path("reports/<uuid:tracking_id>/", api_views.ReportDetailAPIView.as_view(), name="report_detail"),
    path("reports/<uuid:tracking_id>/comments/", api_views.ReportCommentsAPIView.as_view(), name="report_comments"),
    path("reports/<uuid:tracking_id>/support/", api_views.ReportSupportToggleAPIView.as_view(), name="report_support"),
    path("notifications/", api_views.NotificationListAPIView.as_view(), name="notifications_list"),
    path("notifications/<int:pk>/read/", api_views.NotificationMarkReadAPIView.as_view(), name="notification_mark_read"),
    path("notifications/mark-all-read/", api_views.NotificationMarkReadAPIView.as_view(), name="notifications_mark_all_read"),
    path("ai/analyze/", api_views.AIAnalyzeAPIView.as_view(), name="ai_analyze"),
    path("dashboard/stats/", api_views.DashboardStatsAPIView.as_view(), name="dashboard_stats"),
]
