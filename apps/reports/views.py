"""Views for public issue explorer, multi-step report submission, citizen tracking, and staff management."""
import json

from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.paginator import Paginator
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.views.decorators.http import require_POST

from apps.accounts.models import CustomUser
from apps.core.permissions import (
    admin_required,
    can_citizen_modify_report,
    can_staff_access_report,
    staff_required,
)
from apps.core.utils import check_rate_limit, sanitize_text, validate_uploaded_image
from apps.departments.models import IssueCategory
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .forms import (
    AdminReportOverrideForm,
    CommentForm,
    InternalNoteForm,
    ReportCitizenEditForm,
    ReportCreateForm,
    ResolutionFeedbackForm,
    ResolutionImageForm,
    StaffStatusUpdateForm,
)
from .models import (
    Comment,
    InternalNote,
    Report,
    ReportAssignment,
    ReportImage,
    ReportStatusHistory,
    SupportVote,
)
from .priority_service import recalculate_report_priority
from .services import (
    create_report_with_workflow,
    filter_reports_queryset,
    toggle_support_vote,
    transition_report_status,
)


def _can_view_report(user, report):
    if report.is_public and report.status != Report.STATUS_DRAFT:
        return True
    if not user or not user.is_authenticated:
        return False
    if user.is_administrator or report.reporter_id == user.id:
        return True
    return can_staff_access_report(user, report)


def issue_list_view(request):
    """Public issue explorer with search, filters, list view, interactive map, and pagination."""
    base_qs = (
        Report.objects.filter(is_public=True)
        .exclude(status=Report.STATUS_DRAFT)
        .select_related("category", "assigned_department", "reporter")
        .prefetch_related("images")
    )
    filtered_qs = filter_reports_queryset(request.GET, base_qs)

    sort_by = request.GET.get("sort", "newest")
    if sort_by == "priority":
        filtered_qs = filtered_qs.order_by("-priority_score", "-created_at")
    elif sort_by == "supported":
        filtered_qs = filtered_qs.order_by("-support_count", "-created_at")
    else:
        filtered_qs = filtered_qs.order_by("-created_at")

    map_items = [
        {
            "tracking_id": str(r.tracking_id),
            "code": r.short_tracking_code,
            "title": r.title,
            "category": r.category.name,
            "status": r.get_status_display(),
            "priority": r.get_priority_display(),
            "priority_key": r.priority,
            "address": r.address,
            "lat": float(r.latitude),
            "lng": float(r.longitude),
            "url": r.get_absolute_url(),
        }
        for r in filtered_qs[:200]
    ]

    paginator = Paginator(filtered_qs, 12)
    page_obj = paginator.get_page(request.GET.get("page"))

    query_params = request.GET.copy()
    query_params.pop("page", None)

    return render(
        request,
        "reports/issue_list.html",
        {
            "page_obj": page_obj,
            "reports": page_obj.object_list,
            "total_count": paginator.count,
            "categories": IssueCategory.objects.filter(is_active=True).order_by("display_order", "name"),
            "status_choices": [s for s in Report.STATUS_CHOICES if s[0] != Report.STATUS_DRAFT],
            "priority_choices": Report.PRIORITY_CHOICES,
            "map_items_json": json.dumps(map_items),
            "current_sort": sort_by,
            "query_string": query_params.urlencode(),
            "view_mode": request.GET.get("view", "list"),
        },
    )


def issue_detail_view(request, tracking_id):
    """Public report detail page with gallery, timeline, AI suggestion, map, comments, and feedback."""
    report = get_object_or_404(
        Report.objects.select_related(
            "category",
            "reporter",
            "assigned_department",
            "assigned_to",
            "ai_analysis",
        ).prefetch_related("images", "status_history__changed_by", "updates__author"),
        tracking_id=tracking_id,
    )

    if not _can_view_report(request.user, report):
        raise PermissionDenied("You do not have permission to view this report.")

    evidence_images = report.images.filter(image_type=ReportImage.TYPE_EVIDENCE)
    before_images = report.images.filter(image_type=ReportImage.TYPE_BEFORE)
    after_images = report.images.filter(image_type=ReportImage.TYPE_AFTER)

    comments_qs = report.comments.select_related("author")
    if not (request.user.is_authenticated and request.user.is_administrator):
        comments_qs = comments_qs.filter(is_hidden=False)

    user_supported = False
    if request.user.is_authenticated:
        user_supported = SupportVote.objects.filter(report=report, user=request.user).exists()

    # Build chronological public timeline combining status transitions and public updates
    timeline = []
    for item in report.status_history.all():
        timeline.append(
            {
                "kind": "status",
                "timestamp": item.created_at,
                "title": f"Status: {item.get_to_status_label()}",
                "body": item.note,
                "actor": item.changed_by.get_display_name() if item.changed_by else "GreenConnect System",
            }
        )
    for upd in report.updates.filter(is_public=True):
        timeline.append(
            {
                "kind": "update",
                "timestamp": upd.created_at,
                "title": upd.title,
                "body": upd.message,
                "actor": upd.author.get_display_name() if upd.author else "Authority Staff",
            }
        )
    timeline.sort(key=lambda x: x["timestamp"])

    # Similar nearby reports (within ~5 km bounding box or same category)
    lat = float(report.latitude)
    lng = float(report.longitude)
    nearby_reports = (
        Report.objects.filter(is_public=True)
        .exclude(pk=report.pk)
        .exclude(status=Report.STATUS_DRAFT)
        .filter(
            Q(category=report.category)
            | Q(
                latitude__gte=lat - 0.045,
                latitude__lte=lat + 0.045,
                longitude__gte=lng - 0.045,
                longitude__lte=lng + 0.045,
            )
        )
        .select_related("category")
        .order_by("-created_at")[:4]
    )

    existing_feedback = getattr(report, "resolution_feedback", None)
    can_leave_feedback = (
        request.user.is_authenticated
        and report.reporter_id == request.user.id
        and report.is_resolved_or_closed
        and existing_feedback is None
    )

    return render(
        request,
        "reports/issue_detail.html",
        {
            "report": report,
            "evidence_images": evidence_images,
            "before_images": before_images,
            "after_images": after_images,
            "comments": comments_qs,
            "comment_form": CommentForm(),
            "feedback_form": ResolutionFeedbackForm() if can_leave_feedback else None,
            "existing_feedback": existing_feedback,
            "can_leave_feedback": can_leave_feedback,
            "user_supported": user_supported,
            "timeline": timeline,
            "nearby_reports": nearby_reports,
            "can_edit": can_citizen_modify_report(request.user, report),
            "can_manage_staff": can_staff_access_report(request.user, report),
        },
    )


@login_required
def report_create_view(request):
    """Multi-step citizen report submission workflow at /report/."""
    if request.method == "POST":
        rate_key = f"gc_report_limit_{request.user.id}"
        allowed, _ = check_rate_limit(
            rate_key, getattr(settings, "REPORT_RATE_LIMIT_PER_HOUR", 15), 3600
        )
        if not allowed:
            messages.error(
                request,
                "Rate limit reached: you can submit up to 15 reports per hour. Please try again shortly.",
            )
            return redirect("reports:list")

        form = ReportCreateForm(request.POST)
        files = request.FILES.getlist("evidence_images")

        precomputed_ai = None
        ai_payload_raw = (request.POST.get("ai_payload_json") or "").strip()
        if ai_payload_raw:
            try:
                precomputed_ai = json.loads(ai_payload_raw)
            except json.JSONDecodeError:
                precomputed_ai = None

        if form.is_valid():
            try:
                report = create_report_with_workflow(
                    reporter=request.user,
                    cleaned_data=form.cleaned_data,
                    image_files=files,
                    precomputed_ai=precomputed_ai,
                )
                messages.success(
                    request,
                    f"Report {report.short_tracking_code} submitted successfully!",
                )
                return redirect("reports:confirmation", tracking_id=report.tracking_id)
            except ValidationError as exc:
                form.add_error(None, exc.message)
        else:
            messages.error(request, "Please check the highlighted fields before submitting.")
    else:
        form = ReportCreateForm()

    return render(
        request,
        "reports/report_create.html",
        {
            "form": form,
            "categories": IssueCategory.objects.filter(is_active=True).order_by("display_order", "name"),
            "max_images": getattr(settings, "MAX_IMAGES_PER_REPORT", 5),
            "max_size_mb": getattr(settings, "MAX_UPLOAD_IMAGE_SIZE_MB", 5),
        },
    )


@login_required
def report_confirmation_view(request, tracking_id):
    """Post-submission confirmation screen showing tracking ID and redirect to detail page."""
    report = get_object_or_404(Report, tracking_id=tracking_id)
    if report.reporter_id != request.user.id and not request.user.is_administrator:
        raise PermissionDenied("Not authorized to view this confirmation.")
    return render(request, "reports/report_confirmation.html", {"report": report})


@login_required
def report_edit_view(request, tracking_id):
    """Allow citizens to edit their own open reports (object-level ownership check)."""
    report = get_object_or_404(Report, tracking_id=tracking_id)
    if not can_citizen_modify_report(request.user, report):
        raise PermissionDenied("You can only modify reports that you submitted.")

    if report.is_resolved_or_closed and not request.user.is_administrator:
        messages.warning(request, "Resolved or closed reports can no longer be edited.")
        return redirect("reports:detail", tracking_id=report.tracking_id)

    if request.method == "POST":
        form = ReportCitizenEditForm(request.POST, instance=report)
        if form.is_valid():
            form.save()
            messages.success(request, "Report details updated.")
            return redirect("reports:detail", tracking_id=report.tracking_id)
    else:
        form = ReportCitizenEditForm(instance=report)

    return render(request, "reports/report_edit.html", {"form": form, "report": report})


@login_required
def my_reports_view(request):
    """Citizen's personal list of submitted environmental reports."""
    qs = (
        Report.objects.filter(reporter=request.user)
        .select_related("category", "assigned_department")
        .prefetch_related("images")
        .order_by("-created_at")
    )
    status_filter = request.GET.get("status", "").strip()
    if status_filter:
        qs = qs.filter(status=status_filter)

    paginator = Paginator(qs, 10)
    page_obj = paginator.get_page(request.GET.get("page"))

    return render(
        request,
        "reports/my_reports.html",
        {
            "page_obj": page_obj,
            "reports": page_obj.object_list,
            "status_choices": Report.STATUS_CHOICES,
            "status_filter": status_filter,
        },
    )


@login_required
@require_POST
def toggle_support_view(request, tracking_id):
    """Toggle community support/upvote on a report."""
    report = get_object_or_404(Report, tracking_id=tracking_id)
    if not _can_view_report(request.user, report):
        raise PermissionDenied()

    supported, count = toggle_support_vote(report, request.user)
    if request.headers.get("x-requested-with") == "XMLHttpRequest":
        return JsonResponse({"supported": supported, "support_count": count})

    messages.success(
        request,
        "You supported this community report." if supported else "Support removed from this report.",
    )
    return redirect("reports:detail", tracking_id=report.tracking_id)


@login_required
@require_POST
def add_comment_view(request, tracking_id):
    """Post a sanitized, rate-limited public comment on a report."""
    report = get_object_or_404(Report, tracking_id=tracking_id)
    if not _can_view_report(request.user, report):
        raise PermissionDenied()

    rate_key = f"gc_comment_limit_{request.user.id}"
    allowed, _ = check_rate_limit(
        rate_key, getattr(settings, "COMMENT_RATE_LIMIT_PER_HOUR", 30), 3600
    )
    if not allowed:
        messages.error(request, "Comment rate limit reached. Please wait before posting again.")
        return redirect("reports:detail", tracking_id=report.tracking_id)

    form = CommentForm(request.POST)
    if form.is_valid():
        comment = form.save(commit=False)
        comment.report = report
        comment.author = request.user
        comment.save()

        # Notify reporter and assigned staff if someone else commented
        if report.reporter_id != request.user.id:
            create_notification(
                recipient=report.reporter,
                notification_type=Notification.TYPE_NEW_COMMENT,
                title=f"New comment on {report.short_tracking_code}",
                message=f"{request.user.get_display_name()} commented: {comment.body[:120]}",
                report=report,
            )
        if report.assigned_to and report.assigned_to_id != request.user.id:
            create_notification(
                recipient=report.assigned_to,
                notification_type=Notification.TYPE_NEW_COMMENT,
                title=f"New comment on {report.short_tracking_code}",
                message=f"{request.user.get_display_name()} posted a comment.",
                report=report,
            )
        messages.success(request, "Your comment has been posted.")
    else:
        messages.error(request, "Could not post comment. Please ensure it is at least 3 characters.")

    return redirect("reports:detail", tracking_id=report.tracking_id)


@login_required
@require_POST
def add_evidence_view(request, tracking_id):
    """Allow report owner (e.g. when more info is requested) or staff to upload extra evidence."""
    report = get_object_or_404(Report, tracking_id=tracking_id)
    if not (can_citizen_modify_report(request.user, report) or can_staff_access_report(request.user, report)):
        raise PermissionDenied("You do not have permission to attach evidence to this report.")

    uploaded = request.FILES.get("image")
    caption = sanitize_text(request.POST.get("caption"), max_length=200)
    if not uploaded:
        messages.error(request, "Please select an image file to upload.")
        return redirect("reports:detail", tracking_id=report.tracking_id)

    try:
        validate_uploaded_image(uploaded)
    except ValidationError as exc:
        messages.error(request, exc.message)
        return redirect("reports:detail", tracking_id=report.tracking_id)

    ReportImage.objects.create(
        report=report,
        image=uploaded,
        image_type=ReportImage.TYPE_EVIDENCE,
        caption=caption or "Additional citizen evidence",
        uploaded_by=request.user,
    )
    messages.success(request, "Additional photo evidence uploaded.")
    return redirect("reports:detail", tracking_id=report.tracking_id)


@login_required
@require_POST
def submit_feedback_view(request, tracking_id):
    """Allow the reporting citizen to rate resolution quality once resolved/closed."""
    report = get_object_or_404(Report, tracking_id=tracking_id)
    if report.reporter_id != request.user.id:
        raise PermissionDenied("Only the original reporter can submit resolution feedback.")
    if not report.is_resolved_or_closed:
        messages.error(request, "Feedback can only be submitted after the issue is resolved or closed.")
        return redirect("reports:detail", tracking_id=report.tracking_id)
    if hasattr(report, "resolution_feedback"):
        messages.info(request, "You have already submitted feedback for this report.")
        return redirect("reports:detail", tracking_id=report.tracking_id)

    form = ResolutionFeedbackForm(request.POST)
    if form.is_valid():
        fb = form.save(commit=False)
        fb.report = report
        fb.citizen = request.user
        fb.save()
        messages.success(request, "Thank you for rating the resolution!")
    else:
        messages.error(request, "Please select a valid star rating.")
    return redirect("reports:detail", tracking_id=report.tracking_id)


@admin_required
@require_POST
def moderate_comment_view(request, tracking_id, comment_id):
    """Allow administrators to hide or restore public comments."""
    report = get_object_or_404(Report, tracking_id=tracking_id)
    comment = get_object_or_404(Comment, pk=comment_id, report=report)
    comment.is_hidden = not comment.is_hidden
    comment.moderated_by = request.user
    comment.moderation_reason = sanitize_text(
        request.POST.get("reason") or ("Hidden by administrator" if comment.is_hidden else "Restored"),
        max_length=200,
    )
    comment.save(update_fields=["is_hidden", "moderated_by", "moderation_reason", "updated_at"])
    messages.success(
        request,
        "Comment hidden from public view." if comment.is_hidden else "Comment restored.",
    )
    return redirect("reports:detail", tracking_id=report.tracking_id)


@staff_required
def staff_report_list_view(request):
    """List reports accessible to the authority staff member (assigned to them or their department)."""
    base_qs = Report.objects.exclude(status=Report.STATUS_DRAFT).select_related(
        "category", "assigned_department", "assigned_to", "reporter"
    )
    if not request.user.is_administrator:
        dept = request.user.get_department()
        if dept:
            base_qs = base_qs.filter(Q(assigned_to=request.user) | Q(assigned_department=dept))
        else:
            base_qs = base_qs.filter(assigned_to=request.user)

    filtered_qs = filter_reports_queryset(request.GET, base_qs).order_by("-priority_score", "-created_at")
    paginator = Paginator(filtered_qs, 15)
    page_obj = paginator.get_page(request.GET.get("page"))

    query_params = request.GET.copy()
    query_params.pop("page", None)

    return render(
        request,
        "reports/staff_report_list.html",
        {
            "page_obj": page_obj,
            "reports": page_obj.object_list,
            "categories": IssueCategory.objects.filter(is_active=True),
            "status_choices": Report.STATUS_CHOICES,
            "priority_choices": Report.PRIORITY_CHOICES,
            "query_string": query_params.urlencode(),
        },
    )


@staff_required
def staff_report_detail_view(request, tracking_id):
    """Staff and admin operational workspace for a single report."""
    report = get_object_or_404(
        Report.objects.select_related(
            "category", "reporter", "assigned_department", "assigned_to", "ai_analysis"
        ).prefetch_related("images", "status_history__changed_by", "updates__author", "internal_notes__author"),
        tracking_id=tracking_id,
    )
    if not can_staff_access_report(request.user, report):
        raise PermissionDenied("You can only access reports assigned to you or your department.")

    status_form = StaffStatusUpdateForm(
        initial={"status": report.status, "resolution_notes": report.resolution_notes}
    )
    note_form = InternalNoteForm()
    image_form = ResolutionImageForm()
    override_form = (
        AdminReportOverrideForm(
            initial={
                "assigned_department": report.assigned_department,
                "assigned_to": report.assigned_to,
                "priority": report.priority,
                "override_ai_priority": report.priority_overridden,
            }
        )
        if request.user.is_administrator
        else None
    )

    if request.method == "POST":
        action = request.POST.get("action", "")

        if action == "update_status":
            status_form = StaffStatusUpdateForm(request.POST)
            if status_form.is_valid():
                transition_report_status(
                    report=report,
                    new_status=status_form.cleaned_data["status"],
                    actor=request.user,
                    public_title=status_form.cleaned_data["public_update_title"],
                    public_message=status_form.cleaned_data["public_update_message"],
                    resolution_notes=status_form.cleaned_data["resolution_notes"],
                )
                messages.success(request, "Report status and public updates saved.")
                return redirect("reports:staff_detail", tracking_id=report.tracking_id)

        elif action == "add_internal_note":
            note_form = InternalNoteForm(request.POST)
            if note_form.is_valid():
                InternalNote.objects.create(
                    report=report,
                    author=request.user,
                    note=note_form.cleaned_data["note"],
                )
                messages.success(request, "Private internal note added.")
                return redirect("reports:staff_detail", tracking_id=report.tracking_id)

        elif action == "upload_resolution_image":
            image_form = ResolutionImageForm(request.POST, request.FILES)
            if image_form.is_valid():
                img_obj = image_form.save(commit=False)
                img_obj.report = report
                img_obj.uploaded_by = request.user
                img_obj.save()
                messages.success(request, "Resolution image uploaded.")
                return redirect("reports:staff_detail", tracking_id=report.tracking_id)

        elif action == "claim_report":
            report.assigned_to = request.user
            if not report.assigned_department and request.user.get_department():
                report.assigned_department = request.user.get_department()
            if report.status in (Report.STATUS_SUBMITTED, Report.STATUS_AI_REVIEWED):
                report.status = Report.STATUS_ASSIGNED
            report.save()
            ReportAssignment.objects.create(
                report=report,
                department=report.assigned_department,
                assigned_to=request.user,
                assigned_by=request.user,
                note="Claimed by staff member.",
            )
            messages.success(request, "Report assigned to you.")
            return redirect("reports:staff_detail", tracking_id=report.tracking_id)

        elif action == "admin_override" and request.user.is_administrator:
            override_form = AdminReportOverrideForm(request.POST)
            if override_form.is_valid():
                old_assignee = report.assigned_to_id
                report.assigned_department = override_form.cleaned_data["assigned_department"]
                report.assigned_to = override_form.cleaned_data["assigned_to"]
                report.priority = override_form.cleaned_data["priority"]
                report.priority_overridden = override_form.cleaned_data["override_ai_priority"]
                if report.status in (Report.STATUS_SUBMITTED, Report.STATUS_AI_REVIEWED) and (
                    report.assigned_department or report.assigned_to
                ):
                    report.status = Report.STATUS_ASSIGNED
                report.save()

                override_notes = sanitize_text(
                    override_form.cleaned_data.get("override_notes"), max_length=500
                )
                if report.ai_analysis:
                    report.ai_analysis.overridden_by = request.user
                    report.ai_analysis.override_notes = override_notes
                    report.ai_analysis.save(update_fields=["overridden_by", "override_notes"])

                recalculate_report_priority(report, save=True)
                ReportAssignment.objects.create(
                    report=report,
                    department=report.assigned_department,
                    assigned_to=report.assigned_to,
                    assigned_by=request.user,
                    note=override_notes or "Administrator assignment/override.",
                )
                if report.assigned_to and report.assigned_to_id != old_assignee:
                    create_notification(
                        recipient=report.assigned_to,
                        notification_type=Notification.TYPE_ASSIGNED,
                        title=f"Assigned report {report.short_tracking_code}",
                        message=f"Administrator assigned '{report.title}' ({report.get_priority_display()}) to you.",
                        report=report,
                    )
                messages.success(request, "Administrator override and assignment saved.")
                return redirect("reports:staff_detail", tracking_id=report.tracking_id)

    return render(
        request,
        "reports/staff_report_detail.html",
        {
            "report": report,
            "status_form": status_form,
            "note_form": note_form,
            "image_form": image_form,
            "override_form": override_form,
            "internal_notes": report.internal_notes.select_related("author"),
            "updates": report.updates.select_related("author"),
            "status_history": report.status_history.select_related("changed_by"),
            "images": report.images.all(),
        },
    )
