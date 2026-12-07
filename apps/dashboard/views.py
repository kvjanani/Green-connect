"""Dashboard views for Citizens, Authority Staff, and Administrators."""
import json
from datetime import timedelta

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Avg, Count, F, Q
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone

from apps.accounts.models import CustomUser
from apps.core.permissions import admin_required, staff_required
from apps.departments.models import Department, IssueCategory, RoutingRule
from apps.notifications.models import Notification
from apps.reports.models import Comment, Report, ReportStatusHistory, ReportUpdate, ResolutionFeedback
from apps.reports.services import filter_reports_queryset

from .forms import AdminStaffCreateForm, DepartmentForm, IssueCategoryForm, RoutingRuleForm


@login_required
def dashboard_router_view(request):
    """Redirect authenticated user to their primary role dashboard."""
    if request.user.is_administrator:
        return redirect("dashboard:admin")
    if request.user.is_authority_staff:
        return redirect("dashboard:staff")
    return redirect("dashboard:citizen")


@login_required
def citizen_dashboard_view(request):
    """Citizen dashboard at /dashboard/."""
    my_reports = (
        Report.objects.filter(reporter=request.user)
        .select_related("category", "assigned_department", "resolution_feedback")
        .prefetch_related("images")
        .order_by("-created_at")
    )
    total_reports = my_reports.count()
    active_reports = my_reports.filter(status__in=Report.OPEN_STATUSES).count()
    resolved_reports = my_reports.filter(
        status__in=[Report.STATUS_RESOLVED, Report.STATUS_CLOSED]
    ).count()

    feedback_requests = my_reports.filter(
        status__in=[Report.STATUS_RESOLVED, Report.STATUS_CLOSED],
        resolution_feedback__isnull=True,
    )
    recent_updates = (
        ReportUpdate.objects.filter(report__reporter=request.user, is_public=True)
        .select_related("report", "author")
        .order_by("-created_at")[:6]
    )
    notifications = Notification.objects.filter(recipient=request.user).order_by("-created_at")[:6]

    latest_report = my_reports.first()
    latest_timeline = (
        latest_report.status_history.select_related("changed_by").order_by("created_at")
        if latest_report
        else []
    )

    return render(
        request,
        "dashboard/citizen_dashboard.html",
        {
            "total_reports": total_reports,
            "active_reports": active_reports,
            "resolved_reports": resolved_reports,
            "my_reports": my_reports[:8],
            "feedback_requests": feedback_requests,
            "recent_updates": recent_updates,
            "notifications": notifications,
            "latest_report": latest_report,
            "latest_timeline": latest_timeline,
        },
    )


@staff_required
def staff_dashboard_view(request):
    """Authority Staff dashboard at /staff/dashboard/."""
    user = request.user
    dept = user.get_department()

    base_qs = Report.objects.exclude(status=Report.STATUS_DRAFT).select_related(
        "category", "assigned_department", "assigned_to", "reporter"
    )
    if not user.is_administrator:
        if dept:
            base_qs = base_qs.filter(Q(assigned_to=user) | Q(assigned_department=dept))
        else:
            base_qs = base_qs.filter(assigned_to=user)

    now = timezone.now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    assigned_count = base_qs.filter(status__in=Report.OPEN_STATUSES).count()
    high_priority_count = base_qs.filter(
        status__in=Report.OPEN_STATUSES,
        priority__in=[Report.PRIORITY_HIGH, Report.PRIORITY_URGENT],
    ).count()
    overdue_count = base_qs.filter(
        status__in=Report.OPEN_STATUSES,
        target_resolution_date__lt=now,
    ).count()
    completed_this_month = base_qs.filter(
        status__in=[Report.STATUS_RESOLVED, Report.STATUS_CLOSED],
        resolved_at__gte=month_start,
    ).count()

    resolved_qs = base_qs.filter(resolved_at__isnull=False)
    avg_hours = None
    if resolved_qs.exists():
        durations = [
            (r.resolved_at - r.created_at).total_seconds() / 3600.0
            for r in resolved_qs[:100]
            if r.resolved_at and r.created_at
        ]
        if durations:
            avg_hours = round(sum(durations) / len(durations), 1)

    filtered_reports = filter_reports_queryset(request.GET, base_qs).order_by(
        "-priority_score", "-created_at"
    )[:15]

    recent_activity = (
        ReportStatusHistory.objects.filter(report__in=base_qs)
        .select_related("report", "changed_by")
        .order_by("-created_at")[:10]
    )

    return render(
        request,
        "dashboard/staff_dashboard.html",
        {
            "department": dept,
            "assigned_count": assigned_count,
            "high_priority_count": high_priority_count,
            "overdue_count": overdue_count,
            "completed_this_month": completed_this_month,
            "avg_response_hours": avg_hours,
            "reports": filtered_reports,
            "recent_activity": recent_activity,
            "categories": IssueCategory.objects.filter(is_active=True),
            "status_choices": Report.STATUS_CHOICES,
            "priority_choices": Report.PRIORITY_CHOICES,
        },
    )


def _build_admin_chart_payload():
    """Aggregate Chart.js datasets for Administrator dashboard and analytics."""
    all_reports = Report.objects.exclude(status=Report.STATUS_DRAFT)

    by_category = list(
        all_reports.values("category__name")
        .annotate(count=Count("id"))
        .order_by("-count")
    )

    status_labels_map = dict(Report.STATUS_CHOICES)
    by_status_raw = list(
        all_reports.values("status").annotate(count=Count("id")).order_by("-count")
    )
    by_status = [
        {"label": status_labels_map.get(item["status"], item["status"]), "count": item["count"]}
        for item in by_status_raw
    ]

    # Average resolution time (hours) per category for resolved/closed reports
    resolution_by_cat = {}
    for rep in all_reports.filter(resolved_at__isnull=False).select_related("category"):
        hrs = max(0.5, (rep.resolved_at - rep.created_at).total_seconds() / 3600.0)
        cat_name = rep.category.name if rep.category else "Other"
        resolution_by_cat.setdefault(cat_name, []).append(hrs)
    resolution_chart = [
        {"label": k, "hours": round(sum(v) / len(v), 1)}
        for k, v in sorted(resolution_by_cat.items())
    ]

    # Staff workload (open reports assigned per staff user)
    staff_workload = list(
        CustomUser.objects.filter(role__in=[CustomUser.ROLE_STAFF, CustomUser.ROLE_ADMIN], is_active=True)
        .annotate(
            open_count=Count(
                "assigned_reports",
                filter=Q(assigned_reports__status__in=Report.OPEN_STATUSES),
            )
        )
        .values("username", "first_name", "last_name", "open_count")
        .order_by("-open_count")[:8]
    )

    # Community support by category
    support_by_cat = list(
        all_reports.values("category__name")
        .annotate(votes=Count("support_votes"))
        .order_by("-votes")[:8]
    )

    return {
        "category_labels": [x["category__name"] or "Other" for x in by_category],
        "category_counts": [x["count"] for x in by_category],
        "status_labels": [x["label"] for x in by_status],
        "status_counts": [x["count"] for x in by_status],
        "resolution_labels": [x["label"] for x in resolution_chart],
        "resolution_hours": [x["hours"] for x in resolution_chart],
        "staff_labels": [
            (f"{x['first_name']} {x['last_name']}".strip() or x["username"])
            for x in staff_workload
        ],
        "staff_counts": [x["open_count"] for x in staff_workload],
        "support_labels": [x["category__name"] or "Other" for x in support_by_cat],
        "support_counts": [x["votes"] for x in support_by_cat],
    }


@admin_required
def admin_dashboard_view(request):
    """Administrator overview dashboard at /admin-dashboard/."""
    all_reports = Report.objects.exclude(status=Report.STATUS_DRAFT).select_related(
        "category", "assigned_department", "assigned_to"
    )
    total_reports = all_reports.count()
    open_reports = all_reports.filter(status__in=Report.OPEN_STATUSES).count()
    resolved_reports = all_reports.filter(
        status__in=[Report.STATUS_RESOLVED, Report.STATUS_CLOSED]
    ).count()
    urgent_reports = all_reports.filter(
        priority=Report.PRIORITY_URGENT, status__in=Report.OPEN_STATUSES
    ).count()

    chart_payload = _build_admin_chart_payload()

    map_items = [
        {
            "tracking_id": str(r.tracking_id),
            "code": r.short_tracking_code,
            "title": r.title,
            "category": r.category.name if r.category else "",
            "status": r.get_status_display(),
            "priority": r.get_priority_display(),
            "priority_key": r.priority,
            "address": r.address,
            "lat": float(r.latitude),
            "lng": float(r.longitude),
            "url": f"/staff/reports/{r.tracking_id}/",
        }
        for r in all_reports[:200]
    ]

    recent_activity = (
        ReportStatusHistory.objects.select_related("report", "changed_by")
        .order_by("-created_at")[:12]
    )

    return render(
        request,
        "dashboard/admin_dashboard.html",
        {
            "total_reports": total_reports,
            "open_reports": open_reports,
            "resolved_reports": resolved_reports,
            "urgent_reports": urgent_reports,
            "chart_payload_json": json.dumps(chart_payload),
            "map_items_json": json.dumps(map_items),
            "recent_activity": recent_activity,
            "recent_reports": all_reports.order_by("-priority_score", "-created_at")[:8],
        },
    )


@admin_required
def admin_users_view(request):
    """Administrator user and staff role/department management."""
    create_form = AdminStaffCreateForm()

    if request.method == "POST":
        action = request.POST.get("action")
        if action == "create_user":
            create_form = AdminStaffCreateForm(request.POST)
            if create_form.is_valid():
                user = create_form.save()
                messages.success(request, f"Account '{user.username}' created as {user.get_role_label()}.")
                return redirect("dashboard:admin_users")
        elif action == "update_user":
            target_user = get_object_or_404(CustomUser, pk=request.POST.get("user_id"))
            new_role = request.POST.get("role", target_user.role)
            dept_id = request.POST.get("department_id") or None
            is_active = request.POST.get("is_active") == "on"

            if target_user == request.user and not is_active:
                messages.error(request, "You cannot deactivate your own active admin account.")
            else:
                if new_role in dict(CustomUser.ROLE_CHOICES):
                    target_user.role = new_role
                target_user.is_active = is_active
                target_user.save()
                target_user.profile.department_id = int(dept_id) if dept_id else None
                target_user.profile.save(update_fields=["department"])
                messages.success(request, f"Updated permissions for '{target_user.username}'.")
            return redirect("dashboard:admin_users")

    users = CustomUser.objects.select_related("profile__department").order_by("-date_joined")
    departments = Department.objects.filter(is_active=True).order_by("name")
    return render(
        request,
        "dashboard/admin_users.html",
        {
            "users": users,
            "departments": departments,
            "role_choices": CustomUser.ROLE_CHOICES,
            "create_form": create_form,
        },
    )


@admin_required
def admin_departments_view(request):
    """Manage municipal departments."""
    form = DepartmentForm()
    if request.method == "POST":
        action = request.POST.get("action", "create")
        if action == "toggle":
            dept = get_object_or_404(Department, pk=request.POST.get("department_id"))
            dept.is_active = not dept.is_active
            dept.save(update_fields=["is_active"])
            messages.success(request, f"Department '{dept.name}' status updated.")
            return redirect("dashboard:admin_departments")
        else:
            dept_id = request.POST.get("department_id")
            instance = get_object_or_404(Department, pk=dept_id) if dept_id else None
            form = DepartmentForm(request.POST, instance=instance)
            if form.is_valid():
                dept = form.save()
                messages.success(request, f"Department '{dept.name}' saved.")
                return redirect("dashboard:admin_departments")

    departments = Department.objects.annotate(
        report_count=Count("reports"),
        staff_count=Count("staff_profiles"),
    ).order_by("name")
    return render(
        request,
        "dashboard/admin_departments.html",
        {"departments": departments, "form": form},
    )


@admin_required
def admin_categories_view(request):
    """Manage environmental issue categories."""
    form = IssueCategoryForm()
    if request.method == "POST":
        action = request.POST.get("action", "create")
        if action == "toggle":
            cat = get_object_or_404(IssueCategory, pk=request.POST.get("category_id"))
            cat.is_active = not cat.is_active
            cat.save(update_fields=["is_active"])
            messages.success(request, f"Category '{cat.name}' updated.")
            return redirect("dashboard:admin_categories")
        else:
            cat_id = request.POST.get("category_id")
            instance = get_object_or_404(IssueCategory, pk=cat_id) if cat_id else None
            form = IssueCategoryForm(request.POST, instance=instance)
            if form.is_valid():
                cat = form.save()
                messages.success(request, f"Category '{cat.name}' saved.")
                return redirect("dashboard:admin_categories")

    categories = IssueCategory.objects.select_related("default_department").annotate(
        report_count=Count("reports")
    ).order_by("display_order", "name")
    return render(
        request,
        "dashboard/admin_categories.html",
        {"categories": categories, "form": form},
    )


@admin_required
def admin_routing_rules_view(request):
    """Manage configurable smart-routing rules."""
    form = RoutingRuleForm()
    if request.method == "POST":
        action = request.POST.get("action", "create")
        if action == "delete":
            rule = get_object_or_404(RoutingRule, pk=request.POST.get("rule_id"))
            rule.delete()
            messages.success(request, "Routing rule removed.")
            return redirect("dashboard:admin_routing_rules")
        elif action == "toggle":
            rule = get_object_or_404(RoutingRule, pk=request.POST.get("rule_id"))
            rule.is_active = not rule.is_active
            rule.save(update_fields=["is_active"])
            messages.success(request, f"Routing rule '{rule.name}' updated.")
            return redirect("dashboard:admin_routing_rules")
        else:
            form = RoutingRuleForm(request.POST)
            if form.is_valid():
                rule = form.save()
                messages.success(request, f"Routing rule '{rule.name}' created.")
                return redirect("dashboard:admin_routing_rules")

    rules = RoutingRule.objects.select_related("category", "department", "auto_assign_lead").order_by(
        "rule_order", "id"
    )
    return render(
        request,
        "dashboard/admin_routing_rules.html",
        {"rules": rules, "form": form},
    )


@admin_required
def admin_analytics_view(request):
    """Detailed administrator analytics, AI performance summary, comment moderation, and CSV export."""
    chart_payload = _build_admin_chart_payload()
    all_reports = Report.objects.exclude(status=Report.STATUS_DRAFT)
    avg_rating = ResolutionFeedback.objects.aggregate(avg=Avg("rating"))["avg"]
    ai_demo_count = all_reports.filter(ai_analysis__is_demo_mode=True).count()
    ai_live_count = all_reports.filter(ai_analysis__is_demo_mode=False).count()
    overridden_count = all_reports.filter(priority_overridden=True).count()
    recent_comments = Comment.objects.select_related("report", "author").order_by("-created_at")[:15]

    return render(
        request,
        "dashboard/admin_analytics.html",
        {
            "chart_payload_json": json.dumps(chart_payload),
            "total_reports": all_reports.count(),
            "avg_rating": round(avg_rating, 2) if avg_rating else None,
            "ai_demo_count": ai_demo_count,
            "ai_live_count": ai_live_count,
            "overridden_count": overridden_count,
            "recent_comments": recent_comments,
        },
    )
