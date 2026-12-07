"""Database models for GreenConnect environmental reports and resolution tracking."""
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.urls import reverse
from django.utils import timezone


class AIAnalysis(models.Model):
    """Structured AI suggestion generated from report description and images."""

    SEVERITY_CHOICES = [
        ("low", "Low"),
        ("medium", "Medium"),
        ("high", "High"),
        ("critical", "Critical"),
    ]
    PRIORITY_CHOICES = [
        ("low", "Low"),
        ("medium", "Medium"),
        ("high", "High"),
        ("urgent", "Urgent"),
    ]

    category = models.CharField(max_length=32, default="other")
    confidence = models.FloatField(
        default=0.0,
        validators=[MinValueValidator(0.0), MaxValueValidator(100.0)],
    )
    severity = models.CharField(max_length=16, choices=SEVERITY_CHOICES, default="medium")
    priority = models.CharField(max_length=16, choices=PRIORITY_CHOICES, default="medium")
    suggested_department = models.CharField(max_length=120, default="Municipal Cleaning Department")
    summary = models.TextField()
    recommended_action = models.TextField()
    requires_human_review = models.BooleanField(default=True)
    is_demo_mode = models.BooleanField(default=True)
    model_name = models.CharField(max_length=80, blank=True)
    raw_response = models.JSONField(default=dict, blank=True)
    overridden_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="overridden_ai_analyses",
    )
    override_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "AI Analysis"
        verbose_name_plural = "AI Analyses"

    def __str__(self):
        mode = "Demo AI" if self.is_demo_mode else "Gemini AI"
        return f"[{mode}] {self.category} ({self.severity}/{self.priority})"


class Report(models.Model):
    """Citizen-submitted environmental issue report."""

    STATUS_DRAFT = "draft"
    STATUS_SUBMITTED = "submitted"
    STATUS_AI_REVIEWED = "ai_reviewed"
    STATUS_ASSIGNED = "assigned"
    STATUS_IN_PROGRESS = "in_progress"
    STATUS_RESOLVED = "resolved"
    STATUS_CLOSED = "closed"
    STATUS_REJECTED = "rejected"
    STATUS_DUPLICATE = "duplicate"
    STATUS_NEEDS_MORE_INFO = "needs_more_info"

    STATUS_CHOICES = [
        (STATUS_DRAFT, "Draft"),
        (STATUS_SUBMITTED, "Submitted"),
        (STATUS_AI_REVIEWED, "AI Reviewed"),
        (STATUS_ASSIGNED, "Assigned"),
        (STATUS_IN_PROGRESS, "In Progress"),
        (STATUS_RESOLVED, "Resolved"),
        (STATUS_CLOSED, "Closed"),
        (STATUS_REJECTED, "Rejected"),
        (STATUS_DUPLICATE, "Duplicate"),
        (STATUS_NEEDS_MORE_INFO, "Needs More Information"),
    ]

    OPEN_STATUSES = [
        STATUS_SUBMITTED,
        STATUS_AI_REVIEWED,
        STATUS_ASSIGNED,
        STATUS_IN_PROGRESS,
        STATUS_NEEDS_MORE_INFO,
    ]
    CLOSED_STATUSES = [
        STATUS_RESOLVED,
        STATUS_CLOSED,
        STATUS_REJECTED,
        STATUS_DUPLICATE,
    ]

    PRIORITY_LOW = "low"
    PRIORITY_MEDIUM = "medium"
    PRIORITY_HIGH = "high"
    PRIORITY_URGENT = "urgent"

    PRIORITY_CHOICES = [
        (PRIORITY_LOW, "Low"),
        (PRIORITY_MEDIUM, "Medium"),
        (PRIORITY_HIGH, "High"),
        (PRIORITY_URGENT, "Urgent"),
    ]

    tracking_id = models.UUIDField(
        default=uuid.uuid4,
        unique=True,
        editable=False,
        db_index=True,
    )
    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.ForeignKey(
        "departments.IssueCategory",
        on_delete=models.PROTECT,
        related_name="reports",
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="submitted_reports",
    )
    assigned_department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reports",
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="assigned_reports",
    )
    status = models.CharField(
        max_length=24,
        choices=STATUS_CHOICES,
        default=STATUS_SUBMITTED,
        db_index=True,
    )
    priority = models.CharField(
        max_length=16,
        choices=PRIORITY_CHOICES,
        default=PRIORITY_MEDIUM,
        db_index=True,
    )
    priority_score = models.IntegerField(default=40, db_index=True)
    priority_overridden = models.BooleanField(default=False)
    ai_analysis = models.OneToOneField(
        AIAnalysis,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="report",
    )
    observed_at = models.DateTimeField(default=timezone.now)
    address = models.CharField(max_length=255)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(-90), MaxValueValidator(90)],
    )
    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(-180), MaxValueValidator(180)],
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    target_resolution_date = models.DateTimeField(null=True, blank=True)
    is_public = models.BooleanField(default=True, db_index=True)
    anonymous_public = models.BooleanField(
        default=False,
        help_text="Hide reporter identity on public pages.",
    )
    confirmed_accurate = models.BooleanField(default=True)
    resolution_notes = models.TextField(blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    support_count = models.PositiveIntegerField(default=0)
    duplicate_of = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="duplicates",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "priority", "-created_at"]),
            models.Index(fields=["category", "status"]),
            models.Index(fields=["assigned_department", "status"]),
            models.Index(fields=["assigned_to", "status"]),
            models.Index(fields=["latitude", "longitude"]),
        ]

    def get_absolute_url(self):
        return reverse("reports:detail", kwargs={"tracking_id": self.tracking_id})

    @property
    def short_tracking_code(self):
        return f"GC-{str(self.tracking_id).split('-')[0].upper()}"

    @property
    def is_open(self):
        return self.status in self.OPEN_STATUSES

    @property
    def is_resolved_or_closed(self):
        return self.status in (self.STATUS_RESOLVED, self.STATUS_CLOSED)

    @property
    def is_overdue(self):
        if not self.target_resolution_date or not self.is_open:
            return False
        return timezone.now() > self.target_resolution_date

    def get_public_reporter_name(self):
        if self.anonymous_public:
            return "Community Member (Anonymous)"
        return self.reporter.get_display_name()

    def get_primary_image(self):
        return self.images.filter(image_type=ReportImage.TYPE_EVIDENCE).first() or self.images.first()

    def get_status_badge_class(self):
        mapping = {
            self.STATUS_DRAFT: "bg-secondary",
            self.STATUS_SUBMITTED: "bg-info text-dark",
            self.STATUS_AI_REVIEWED: "bg-primary",
            self.STATUS_ASSIGNED: "bg-indigo",
            self.STATUS_IN_PROGRESS: "bg-warning text-dark",
            self.STATUS_RESOLVED: "bg-success",
            self.STATUS_CLOSED: "bg-dark",
            self.STATUS_REJECTED: "bg-danger",
            self.STATUS_DUPLICATE: "bg-secondary",
            self.STATUS_NEEDS_MORE_INFO: "bg-amber text-dark",
        }
        return mapping.get(self.status, "bg-secondary")

    def get_priority_badge_class(self):
        mapping = {
            self.PRIORITY_LOW: "badge-priority-low",
            self.PRIORITY_MEDIUM: "badge-priority-medium",
            self.PRIORITY_HIGH: "badge-priority-high",
            self.PRIORITY_URGENT: "badge-priority-urgent",
        }
        return mapping.get(self.priority, "badge-priority-medium")

    def __str__(self):
        return f"{self.short_tracking_code}: {self.title}"


class ReportImage(models.Model):
    """Photo evidence or before/after resolution images attached to a report."""

    TYPE_EVIDENCE = "evidence"
    TYPE_BEFORE = "before"
    TYPE_AFTER = "after"

    TYPE_CHOICES = [
        (TYPE_EVIDENCE, "Citizen Evidence"),
        (TYPE_BEFORE, "Before Resolution"),
        (TYPE_AFTER, "After Resolution"),
    ]

    report = models.ForeignKey(
        Report,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image = models.ImageField(upload_to="reports/%Y/%m/")
    image_type = models.CharField(
        max_length=16,
        choices=TYPE_CHOICES,
        default=TYPE_EVIDENCE,
    )
    caption = models.CharField(max_length=200, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["uploaded_at"]

    def __str__(self):
        return f"{self.get_image_type_display()} for {self.report.short_tracking_code}"


class ReportStatusHistory(models.Model):
    """Immutable audit log of every status transition on a report."""

    report = models.ForeignKey(
        Report,
        on_delete=models.CASCADE,
        related_name="status_history",
    )
    from_status = models.CharField(max_length=24, blank=True)
    to_status = models.CharField(max_length=24)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        verbose_name_plural = "Report status histories"

    def get_to_status_label(self):
        return dict(Report.STATUS_CHOICES).get(self.to_status, self.to_status)

    def get_from_status_label(self):
        return dict(Report.STATUS_CHOICES).get(self.from_status, self.from_status)

    def __str__(self):
        return f"{self.report.short_tracking_code}: {self.from_status or 'new'} -> {self.to_status}"


class ReportAssignment(models.Model):
    """Tracks department and staff assignment history for a report."""

    report = models.ForeignKey(
        Report,
        on_delete=models.CASCADE,
        related_name="assignments",
    )
    department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="assignment_records",
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="delegated_assignments",
    )
    note = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        target = self.assigned_to.username if self.assigned_to else (self.department.name if self.department else "Unassigned")
        return f"{self.report.short_tracking_code} -> {target}"


class ReportUpdate(models.Model):
    """Public progress updates posted by authority staff or administrators."""

    report = models.ForeignKey(
        Report,
        on_delete=models.CASCADE,
        related_name="updates",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    title = models.CharField(max_length=160)
    message = models.TextField()
    is_public = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Update on {self.report.short_tracking_code}: {self.title}"


class InternalNote(models.Model):
    """Private staff/admin-only operational notes never visible to citizens."""

    report = models.ForeignKey(
        Report,
        on_delete=models.CASCADE,
        related_name="internal_notes",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    note = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Internal note on {self.report.short_tracking_code}"


class Comment(models.Model):
    """Public community comments on an environmental report."""

    report = models.ForeignKey(
        Report,
        on_delete=models.CASCADE,
        related_name="comments",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="report_comments",
    )
    body = models.TextField(max_length=1500)
    is_hidden = models.BooleanField(default=False)
    moderated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="moderated_comments",
    )
    moderation_reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["report", "is_hidden", "created_at"]),
        ]

    def __str__(self):
        return f"Comment by {self.author.username} on {self.report.short_tracking_code}"


class SupportVote(models.Model):
    """Unique community upvote/support record (one per user per report)."""

    report = models.ForeignKey(
        Report,
        on_delete=models.CASCADE,
        related_name="support_votes",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="support_votes",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["report", "user"], name="unique_report_user_support")
        ]
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user.username} supports {self.report.short_tracking_code}"


class ResolutionFeedback(models.Model):
    """Citizen satisfaction rating submitted after a report is resolved or closed."""

    report = models.OneToOneField(
        Report,
        on_delete=models.CASCADE,
        related_name="resolution_feedback",
    )
    citizen = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="resolution_feedbacks",
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    feedback_text = models.TextField(blank=True, max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def clean(self):
        if self.report and self.report.status not in (Report.STATUS_RESOLVED, Report.STATUS_CLOSED):
            raise ValidationError("Feedback can only be submitted for resolved or closed reports.")

    def __str__(self):
        return f"{self.rating}/5 rating for {self.report.short_tracking_code}"
