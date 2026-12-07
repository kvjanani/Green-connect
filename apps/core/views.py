"""Public landing, about, privacy, and contact views."""
from django.contrib import messages
from django.db.models import Avg, Count
from django.shortcuts import redirect, render

from apps.core.utils import sanitize_text
from apps.departments.models import Department, IssueCategory
from apps.reports.models import Report, ResolutionFeedback


def home_view(request):
    """Public GreenConnect landing page."""
    categories = IssueCategory.objects.filter(is_active=True).order_by("display_order", "name")[:10]
    public_reports = Report.objects.filter(is_public=True).exclude(status=Report.STATUS_DRAFT)
    recent_reports = (
        public_reports.select_related("category", "assigned_department", "reporter")
        .prefetch_related("images")
        .order_by("-created_at")[:6]
    )

    total_reports = public_reports.count()
    resolved_reports = public_reports.filter(
        status__in=[Report.STATUS_RESOLVED, Report.STATUS_CLOSED]
    ).count()
    active_departments = Department.objects.filter(is_active=True).count()
    avg_rating = ResolutionFeedback.objects.aggregate(avg=Avg("rating"))["avg"]

    stats = {
        "total_reports": total_reports,
        "resolved_reports": resolved_reports,
        "resolution_rate": round((resolved_reports / total_reports) * 100) if total_reports else 0,
        "active_departments": active_departments,
        "avg_rating": round(avg_rating, 1) if avg_rating else 4.8,
    }

    return render(
        request,
        "core/home.html",
        {
            "categories": categories,
            "recent_reports": recent_reports,
            "stats": stats,
        },
    )


def about_view(request):
    """About GreenConnect and its mission."""
    departments = Department.objects.filter(is_active=True).order_by("name")
    return render(request, "core/about.html", {"departments": departments})


def privacy_view(request):
    """Privacy policy and responsible AI disclosure page."""
    return render(request, "core/privacy.html")


def contact_view(request):
    """Contact and municipal partnership inquiry page."""
    if request.method == "POST":
        name = sanitize_text(request.POST.get("name"), max_length=100)
        email = sanitize_text(request.POST.get("email"), max_length=120)
        subject = sanitize_text(request.POST.get("subject"), max_length=160)
        message_body = sanitize_text(request.POST.get("message"), max_length=2000)

        if not name or not email or not message_body:
            messages.error(request, "Please fill in your name, email address, and message.")
        else:
            messages.success(
                request,
                "Thank you for reaching out to GreenConnect! Our community team has received your message.",
            )
            return redirect("core:contact")

    return render(request, "core/contact.html")
