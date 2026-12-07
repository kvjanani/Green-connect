"""In-app notification model structured for future email notification expansion."""
from django.conf import settings
from django.db import models
from django.utils import timezone


class Notification(models.Model):
    """In-app notification for citizens, authority staff, and administrators."""

    TYPE_SUBMITTED = "report_submitted"
    TYPE_ASSIGNED = "report_assigned"
    TYPE_STATUS_CHANGED = "status_changed"
    TYPE_MORE_INFO = "more_info_requested"
    TYPE_NEW_COMMENT = "new_comment"
    TYPE_RESOLVED = "report_resolved"
    TYPE_FEEDBACK_REQUESTED = "feedback_requested"

    TYPE_CHOICES = [
        (TYPE_SUBMITTED, "Report Submitted"),
        (TYPE_ASSIGNED, "Report Assigned"),
        (TYPE_STATUS_CHANGED, "Status Changed"),
        (TYPE_MORE_INFO, "More Information Requested"),
        (TYPE_NEW_COMMENT, "New Comment"),
        (TYPE_RESOLVED, "Report Resolved"),
        (TYPE_FEEDBACK_REQUESTED, "Feedback Requested"),
    ]

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    report = models.ForeignKey(
        "reports.Report",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notifications",
    )
    notification_type = models.CharField(max_length=32, choices=TYPE_CHOICES)
    title = models.CharField(max_length=180)
    message = models.TextField()
    link = models.CharField(max_length=255, blank=True)
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    email_sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient", "is_read", "-created_at"]),
            models.Index(fields=["notification_type"]),
        ]

    def mark_as_read(self):
        if not self.is_read:
            self.is_read = True
            self.read_at = timezone.now()
            self.save(update_fields=["is_read", "read_at"])

    def __str__(self):
        return f"{self.recipient.username}: {self.title}"
