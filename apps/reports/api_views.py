"""Django REST Framework API views for GreenConnect."""
import csv

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Avg, Count, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, Throttled
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import can_staff_access_report
from apps.core.utils import check_rate_limit, validate_uploaded_image
from apps.departments.models import IssueCategory
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .ai_service import analyze_report_with_ai
from .models import Comment, Report
from .serializers import (
    CommentSerializer,
    NotificationSerializer,
    ReportCreateAPISerializer,
    ReportDetailSerializer,
    ReportListSerializer,
)
from .services import create_report_with_workflow, filter_reports_queryset, toggle_support_vote


class IsAdministratorPermission(permissions.BasePermission):
    """Allow access only to GreenConnect administrators."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_administrator)


class ReportListCreateAPIView(generics.ListCreateAPIView):
    """
    GET: List public reports with search, category, status, priority, date, and radius/location filtering.
    POST: Create a new environmental report (authenticated users).
    """

    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ReportCreateAPISerializer
        return ReportListSerializer

    def get_queryset(self):
        user = self.request.user
        if user.is_authenticated and user.is_administrator:
            qs = Report.objects.exclude(status=Report.STATUS_DRAFT)
        else:
            qs = Report.objects.filter(is_public=True).exclude(status=Report.STATUS_DRAFT)
        qs = qs.select_related("category", "assigned_department", "reporter").order_by("-created_at")
        return filter_reports_queryset(self.request.query_params, qs)

    def create(self, request, *args, **kwargs):
        rate_key = f"gc_report_limit_{request.user.id}"
        allowed, _ = check_rate_limit(
            rate_key, getattr(settings, "REPORT_RATE_LIMIT_PER_HOUR", 15), 3600
        )
        if not allowed:
            raise Throttled(detail="Rate limit exceeded for report submission.")

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        files = request.FILES.getlist("images") or request.FILES.getlist("evidence_images")
        try:
            report = create_report_with_workflow(
                reporter=request.user,
                cleaned_data=serializer.validated_data,
                image_files=files,
            )
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)

        out = ReportDetailSerializer(report, context={"request": request})
        return Response(out.data, status=status.HTTP_201_CREATED)


class ReportDetailAPIView(generics.RetrieveAPIView):
    """GET: Retrieve full public or authorized report details by UUID tracking_id."""

    serializer_class = ReportDetailSerializer
    permission_classes = [permissions.AllowAny]
    lookup_field = "tracking_id"

    def get_object(self):
        report = get_object_or_404(
            Report.objects.select_related(
                "category", "assigned_department", "reporter", "ai_analysis"
            ).prefetch_related("images", "comments__author"),
            tracking_id=self.kwargs["tracking_id"],
        )
        user = self.request.user
        if report.is_public and report.status != Report.STATUS_DRAFT:
            return report
        if user.is_authenticated and (
            user.is_administrator
            or report.reporter_id == user.id
            or can_staff_access_report(user, report)
        ):
            return report
        raise PermissionDenied("Not authorized to view this report.")


class ReportCommentsAPIView(generics.ListCreateAPIView):
    """GET/POST visible comments on a report."""

    serializer_class = CommentSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_report(self):
        return get_object_or_404(Report, tracking_id=self.kwargs["tracking_id"], is_public=True)

    def get_queryset(self):
        report = self.get_report()
        return Comment.objects.filter(report=report, is_hidden=False).select_related("author")

    def perform_create(self, serializer):
        report = self.get_report()
        rate_key = f"gc_comment_limit_{self.request.user.id}"
        allowed, _ = check_rate_limit(
            rate_key, getattr(settings, "COMMENT_RATE_LIMIT_PER_HOUR", 30), 3600
        )
        if not allowed:
            raise Throttled(detail="Comment rate limit exceeded.")
        comment = serializer.save(report=report, author=self.request.user)
        if report.reporter_id != self.request.user.id:
            create_notification(
                recipient=report.reporter,
                notification_type=Notification.TYPE_NEW_COMMENT,
                title=f"New comment on {report.short_tracking_code}",
                message=comment.body[:140],
                report=report,
            )


class ReportSupportToggleAPIView(APIView):
    """POST: Toggle unique community upvote/support on a report."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, tracking_id):
        report = get_object_or_404(Report, tracking_id=tracking_id)
        if not report.is_public and report.reporter_id != request.user.id and not request.user.is_administrator:
            raise PermissionDenied("Not authorized.")
        supported, count = toggle_support_vote(report, request.user)
        return Response(
            {
                "tracking_id": str(report.tracking_id),
                "supported": supported,
                "support_count": count,
                "priority": report.priority,
                "priority_score": report.priority_score,
            }
        )


class NotificationListAPIView(generics.ListAPIView):
    """GET: List notifications for the authenticated user."""

    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).select_related("report")


class NotificationMarkReadAPIView(APIView):
    """POST: Mark one or all notifications as read."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk=None):
        if pk is not None:
            notif = get_object_or_404(Notification, pk=pk, recipient=request.user)
            notif.mark_as_read()
        else:
            Notification.objects.filter(recipient=request.user, is_read=False).update(
                is_read=True,
                read_at=timezone.now(),
            )
        unread = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({"status": "ok", "unread_count": unread})


class AIAnalyzeAPIView(APIView):
    """POST: Run AI image + description triage analysis for Step 4 wizard preview."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        title = request.data.get("title", "")
        description = request.data.get("description", "")
        category_id = request.data.get("category")

        if len(str(description).strip()) < 10:
            return Response(
                {"detail": "Please enter at least 10 characters in the description before running AI review."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        category_hint = None
        if category_id:
            category_hint = IssueCategory.objects.filter(pk=category_id).first()

        files = request.FILES.getlist("evidence_images") or request.FILES.getlist("images")
        valid_files = []
        for f in files[:3]:
            try:
                validate_uploaded_image(f)
                valid_files.append(f)
            except DjangoValidationError as exc:
                return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)

        ai_output = analyze_report_with_ai(
            title=title,
            description=description,
            category_hint=category_hint,
            image_files=valid_files,
        )
        matched_category = IssueCategory.objects.filter(
            ai_key=ai_output["result"]["category"], is_active=True
        ).first()

        return Response(
            {
                "analysis": ai_output["result"],
                "is_demo_mode": ai_output["is_demo_mode"],
                "model_name": ai_output["model_name"],
                "api_failed": ai_output["api_failed"],
                "suggested_category_id": matched_category.id if matched_category else None,
                "suggested_category_name": matched_category.name if matched_category else None,
                "notice": "AI suggestion — please review before submitting.",
            }
        )


class DashboardStatsAPIView(APIView):
    """GET: Role-scoped summary metrics and chart aggregates."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        base = Report.objects.exclude(status=Report.STATUS_DRAFT)
        if user.is_administrator:
            scoped = base
        elif user.is_authority_staff:
            dept = user.get_department()
            scoped = base.filter(Q(assigned_to=user) | Q(assigned_department=dept)) if dept else base.filter(assigned_to=user)
        else:
            scoped = base.filter(reporter=user)

        by_category = list(
            scoped.values("category__name").annotate(count=Count("id")).order_by("-count")
        )
        by_status = list(
            scoped.values("status").annotate(count=Count("id")).order_by("-count")
        )

        return Response(
            {
                "role": user.get_role_label(),
                "total_reports": scoped.count(),
                "open_reports": scoped.filter(status__in=Report.OPEN_STATUSES).count(),
                "resolved_reports": scoped.filter(
                    status__in=[Report.STATUS_RESOLVED, Report.STATUS_CLOSED]
                ).count(),
                "urgent_reports": scoped.filter(priority=Report.PRIORITY_URGENT).count(),
                "by_category": by_category,
                "by_status": by_status,
            }
        )


class AdminReportCSVExportAPIView(APIView):
    """GET: Administrator-only CSV export of environmental reports."""

    permission_classes = [IsAdministratorPermission]

    def get(self, request):
        qs = (
            filter_reports_queryset(request.GET, Report.objects.all())
            .select_related("category", "assigned_department", "assigned_to", "reporter")
            .order_by("-created_at")
        )
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="greenconnect-reports.csv"'

        writer = csv.writer(response)
        writer.writerow(
            [
                "Tracking ID",
                "Code",
                "Title",
                "Category",
                "Status",
                "Priority",
                "Priority Score",
                "Department",
                "Assigned To",
                "Reporter",
                "Address",
                "Latitude",
                "Longitude",
                "Support Votes",
                "Created At",
                "Resolved At",
            ]
        )
        for r in qs:
            writer.writerow(
                [
                    str(r.tracking_id),
                    r.short_tracking_code,
                    r.title,
                    r.category.name if r.category else "",
                    r.get_status_display(),
                    r.get_priority_display(),
                    r.priority_score,
                    r.assigned_department.name if r.assigned_department else "",
                    r.assigned_to.username if r.assigned_to else "",
                    r.reporter.username,
                    r.address,
                    r.latitude,
                    r.longitude,
                    r.support_count,
                    r.created_at.isoformat(),
                    r.resolved_at.isoformat() if r.resolved_at else "",
                ]
            )
        return response
