"""Notification creation and dispatch services."""
import logging

from django.urls import reverse

from .models import Notification

logger = logging.getLogger(__name__)


def create_notification(
    *,
    recipient,
    notification_type,
    title,
    message,
    report=None,
    link="",
    send_email=False,
):
    """Create an in-app notification and optionally dispatch email notification hook."""
    if not recipient:
        return None

    if not link and report is not None:
        link = reverse("reports:detail", kwargs={"tracking_id": report.tracking_id})

    notification = Notification.objects.create(
        recipient=recipient,
        report=report,
        notification_type=notification_type,
        title=title[:180],
        message=message,
        link=link,
    )

    if send_email:
        _dispatch_email_hook(notification)

    return notification


def _dispatch_email_hook(notification):
    """Placeholder hook for email notifications so email delivery can be enabled later."""
    profile = getattr(notification.recipient, "profile", None)
    if profile and not profile.email_notifications_enabled:
        return
    # Structured hook: future integration can call django.core.mail.send_mail here.
    logger.debug("Email notification hook queued for notification id=%s", notification.pk)
