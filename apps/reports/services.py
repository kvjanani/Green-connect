"""Shared business-rule services for creating, filtering, routing, and updating reports."""
from datetime import datetime
from decimal import Decimal
import math

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.core.utils import sanitize_text, validate_uploaded_image
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .ai_service import analyze_report_with_ai, validate_ai_payload
from .models import (
    AIAnalysis,
    Report,
    ReportAssignment,
    ReportImage,
    ReportStatusHistory,
    ReportUpdate,
    SupportVote,
)
from .priority_service import recalculate_report_priority
from .routing_service import route_report_to_department


def filter_reports_queryset(params, base_qs=None):
    """Apply search, category, status, priority, date range, and location filters to a Report queryset."""
    qs = base_qs if base_qs is not None else Report.objects.all()

    q = (params.get("q") or "").strip()
    if q:
        qs = qs.filter(
            Q(title__icontains=q)
            | Q(description__icontains=q)
            | Q(address__icontains=q)
            | Q(tracking_id__icontains=q)
        )

    category = (params.get("category") or "").strip()
    if category:
        if category.isdigit():
            qs = qs.filter(category_id=int(category))
        else:
            qs = qs.filter(category__slug=category)

    status = (params.get("status") or "").strip()
    if status:
        qs = qs.filter(status=status)

    priority = (params.get("priority") or "").strip()
    if priority:
        qs = qs.filter(priority=priority)

    location = (params.get("location") or "").strip()
    if location:
        qs = qs.filter(address__icontains=location)

    date_from = (params.get("date_from") or "").strip()
    if date_from:
        try:
            dt = datetime.strptime(date_from, "%Y-%m-%d").date()
            qs = qs.filter(created_at__date__gte=dt)
        except ValueError:
            pass

    date_to = (params.get("date_to") or "").strip()
    if date_to:
        try:
            dt = datetime.strptime(date_to, "%Y-%m-%d").date()
            qs = qs.filter(created_at__date__lte=dt)
        except ValueError:
            pass

    lat_raw = params.get("lat")
    lng_raw = params.get("lng")
    radius_raw = params.get("radius_km")
    if lat_raw and lng_raw and radius_raw:
        try:
            lat = float(lat_raw)
            lng = float(lng_raw)
            radius_km = max(0.5, min(200.0, float(radius_raw)))
            lat_delta = radius_km / 111.0
            cos_lat = max(0.1, abs(math.cos(math.radians(lat))))
            lng_delta = radius_km / (111.0 * cos_lat)
            qs = qs.filter(
                latitude__gte=Decimal(str(round(lat - lat_delta, 6))),
                latitude__lte=Decimal(str(round(lat + lat_delta, 6))),
                longitude__gte=Decimal(str(round(lng - lng_delta, 6))),
                longitude__lte=Decimal(str(round(lng + lng_delta, 6))),
            )
        except (TypeError, ValueError):
            pass

    return qs


@transaction.atomic
def create_report_with_workflow(
    *,
    reporter,
    cleaned_data,
    image_files=None,
    precomputed_ai=None,
):
    """
    Persist a new Report with validated images, AI analysis, smart routing,
    priority scoring, initial audit history, and citizen/staff notifications.
    """
    image_files = image_files or []
    max_images = getattr(settings, "MAX_IMAGES_PER_REPORT", 5)
    image_files = list(image_files)[:max_images]

    for img_file in image_files:
        validate_uploaded_image(img_file)

    report = Report(
        title=cleaned_data["title"],
        description=cleaned_data["description"],
        category=cleaned_data["category"],
        reporter=reporter,
        observed_at=cleaned_data.get("observed_at") or timezone.now(),
        address=cleaned_data["address"],
        latitude=cleaned_data["latitude"],
        longitude=cleaned_data["longitude"],
        anonymous_public=bool(cleaned_data.get("anonymous_public", False)),
        confirmed_accurate=bool(cleaned_data.get("confirmed_accurate", True)),
        status=Report.STATUS_SUBMITTED,
    )

    # Generate or validate AI analysis
    if precomputed_ai and isinstance(precomputed_ai, dict):
        validated = validate_ai_payload(precomputed_ai)
        ai_meta_demo = bool(precomputed_ai.get("is_demo_mode", not bool(settings.GEMINI_API_KEY)))
        ai_model_name = str(precomputed_ai.get("model_name") or ("demo-rule-engine" if ai_meta_demo else settings.GEMINI_MODEL))[:80]
        ai_record = AIAnalysis.objects.create(
            **validated,
            is_demo_mode=ai_meta_demo,
            model_name=ai_model_name,
            raw_response=validated,
        )
    else:
        ai_output = analyze_report_with_ai(
            title=report.title,
            description=report.description,
            category_hint=report.category,
            image_files=image_files,
        )
        ai_record = AIAnalysis.objects.create(
            **ai_output["result"],
            is_demo_mode=ai_output["is_demo_mode"],
            model_name=ai_output["model_name"],
            raw_response=ai_output["result"],
        )

    report.ai_analysis = ai_record
    report.status = Report.STATUS_AI_REVIEWED

    department, matching_rule = route_report_to_department(report)
    if department:
        report.status = Report.STATUS_ASSIGNED

    rule_boost = matching_rule.priority_boost if matching_rule else 0
    min_priority = matching_rule.min_priority if matching_rule else None

    report.save()

    recalculate_report_priority(
        report,
        rule_boost=rule_boost,
        min_priority=min_priority,
        save=True,
    )

    for idx, img_file in enumerate(image_files):
        ReportImage.objects.create(
            report=report,
            image=img_file,
            image_type=ReportImage.TYPE_EVIDENCE,
            caption=f"Evidence photo {idx + 1}",
            uploaded_by=reporter,
        )

    ReportStatusHistory.objects.create(
        report=report,
        from_status="",
        to_status=Report.STATUS_SUBMITTED,
        changed_by=reporter,
        note="Report submitted by citizen.",
    )
    ReportStatusHistory.objects.create(
        report=report,
        from_status=Report.STATUS_SUBMITTED,
        to_status=Report.STATUS_AI_REVIEWED,
        changed_by=None,
        note="AI triage suggestion attached for review.",
    )
    if department:
        ReportStatusHistory.objects.create(
            report=report,
            from_status=Report.STATUS_AI_REVIEWED,
            to_status=Report.STATUS_ASSIGNED,
            changed_by=None,
            note=f"Automatically routed to {department.name}.",
        )
        ReportAssignment.objects.create(
            report=report,
            department=department,
            assigned_to=report.assigned_to,
            assigned_by=None,
            note="Smart department routing on submission.",
            is_active=True,
        )

    # Send notifications
    create_notification(
        recipient=reporter,
        notification_type=Notification.TYPE_SUBMITTED,
        title=f"Report {report.short_tracking_code} submitted",
        message=f"Thank you! Your report '{report.title}' has been logged and routed to {department.name if department else 'triage review'}.",
        report=report,
    )

    if report.assigned_to:
        create_notification(
            recipient=report.assigned_to,
            notification_type=Notification.TYPE_ASSIGNED,
            title=f"New assigned report: {report.short_tracking_code}",
            message=f"'{report.title}' ({report.get_priority_display()} priority) was routed to you.",
            report=report,
        )

    return report


@transaction.atomic
def transition_report_status(
    *,
    report,
    new_status,
    actor,
    public_title="",
    public_message="",
    resolution_notes="",
):
    """Transition report status safely, log audit history, optional public update, and notify citizen."""
    old_status = report.status
    public_title = sanitize_text(public_title, max_length=160)
    public_message = sanitize_text(public_message, max_length=2000)
    resolution_notes = sanitize_text(resolution_notes, max_length=2000)

    report.status = new_status
    if resolution_notes:
        report.resolution_notes = resolution_notes
    if new_status in (Report.STATUS_RESOLVED, Report.STATUS_CLOSED) and not report.resolved_at:
        report.resolved_at = timezone.now()
    report.save()

    if old_status != new_status:
        ReportStatusHistory.objects.create(
            report=report,
            from_status=old_status,
            to_status=new_status,
            changed_by=actor,
            note=public_message or f"Status updated to {report.get_status_display()}.",
        )

    if public_message:
        ReportUpdate.objects.create(
            report=report,
            author=actor,
            title=public_title or f"Status Update: {report.get_status_display()}",
            message=public_message,
            is_public=True,
        )

    if report.reporter != actor:
        if new_status == Report.STATUS_NEEDS_MORE_INFO:
            create_notification(
                recipient=report.reporter,
                notification_type=Notification.TYPE_MORE_INFO,
                title=f"More info needed for {report.short_tracking_code}",
                message=public_message or "Authority staff requested additional details or photos for your report.",
                report=report,
            )
        elif new_status == Report.STATUS_RESOLVED:
            create_notification(
                recipient=report.reporter,
                notification_type=Notification.TYPE_RESOLVED,
                title=f"Issue resolved: {report.short_tracking_code}",
                message=public_message or f"Your report '{report.title}' has been marked Resolved.",
                report=report,
            )
            create_notification(
                recipient=report.reporter,
                notification_type=Notification.TYPE_FEEDBACK_REQUESTED,
                title=f"Please rate the resolution of {report.short_tracking_code}",
                message="Share your satisfaction rating on the report detail page to help improve community response.",
                report=report,
            )
        elif old_status != new_status:
            create_notification(
                recipient=report.reporter,
                notification_type=Notification.TYPE_STATUS_CHANGED,
                title=f"{report.short_tracking_code} status: {report.get_status_display()}",
                message=public_message or f"Status changed from {dict(Report.STATUS_CHOICES).get(old_status, old_status)} to {report.get_status_display()}.",
                report=report,
            )


@transaction.atomic
def toggle_support_vote(report, user):
    """Toggle a unique community support vote for a user on a report and recalculate priority."""
    existing = SupportVote.objects.filter(report=report, user=user).first()
    if existing:
        existing.delete()
        supported = False
    else:
        SupportVote.objects.create(report=report, user=user)
        supported = True

    report.support_count = report.support_votes.count()
    report.save(update_fields=["support_count"])
    recalculate_report_priority(report, save=True)
    return supported, report.support_count
