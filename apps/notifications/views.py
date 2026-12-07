"""Views for in-app notification center."""
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from .models import Notification


@login_required
def notification_list_view(request):
    """Display full notification center for the authenticated user."""
    filter_mode = request.GET.get("filter", "all")
    qs = Notification.objects.filter(recipient=request.user).select_related("report").order_by("-created_at")
    if filter_mode == "unread":
        qs = qs.filter(is_read=False)

    unread_count = Notification.objects.filter(recipient=request.user, is_read=False).count()
    return render(
        request,
        "notifications/list.html",
        {
            "notifications": qs[:100],
            "unread_count": unread_count,
            "filter_mode": filter_mode,
        },
    )


@login_required
@require_POST
def mark_notification_read_view(request, pk):
    """Mark a single notification as read and redirect if requested."""
    notification = get_object_or_404(Notification, pk=pk, recipient=request.user)
    notification.mark_as_read()

    if request.headers.get("x-requested-with") == "XMLHttpRequest":
        unread = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return JsonResponse({"status": "ok", "unread_count": unread})

    next_url = request.POST.get("next") or notification.link or "notifications:list"
    return redirect(next_url)


@login_required
@require_POST
def mark_all_read_view(request):
    """Mark all unread notifications for the current user as read."""
    Notification.objects.filter(recipient=request.user, is_read=False).update(
        is_read=True,
        read_at=timezone.now(),
    )
    if request.headers.get("x-requested-with") == "XMLHttpRequest":
        return JsonResponse({"status": "ok", "unread_count": 0})
    messages.success(request, "All notifications marked as read.")
    return redirect("notifications:list")
