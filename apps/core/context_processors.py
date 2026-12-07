"""Global template context processors for GreenConnect."""
from apps.notifications.models import Notification


def global_context(request):
    """Provide brand metadata and unread notifications to all templates."""
    unread_count = 0
    recent_notifications = []
    if request.user.is_authenticated:
        qs = Notification.objects.filter(recipient=request.user).order_by("-created_at")
        unread_count = qs.filter(is_read=False).count()
        recent_notifications = list(qs[:6])

    return {
        "APP_NAME": "GreenConnect",
        "APP_TAGLINE": "See it. Report it. Solve it.",
        "UNREAD_NOTIFICATION_COUNT": unread_count,
        "RECENT_NOTIFICATIONS": recent_notifications,
    }
