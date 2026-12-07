"""Models for municipal departments, environmental issue categories, and smart routing rules."""
from django.conf import settings
from django.db import models
from django.utils.text import slugify


class Department(models.Model):
    """Municipal or environmental authority department responsible for resolving reports."""

    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=130, unique=True, blank=True)
    code = models.CharField(max_length=16, unique=True)
    description = models.TextField(blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    sla_hours = models.PositiveIntegerField(
        default=72,
        help_text="Target resolution SLA in hours for standard issues.",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["is_active", "name"]),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class IssueCategory(models.Model):
    """Environmental issue category displayed to citizens and mapped to AI output."""

    AI_KEY_CHOICES = [
        ("waste", "Waste"),
        ("water", "Water"),
        ("air", "Air"),
        ("drainage", "Drainage"),
        ("trees", "Trees"),
        ("noise", "Noise"),
        ("cleanliness", "Cleanliness"),
        ("other", "Other"),
    ]

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=110, unique=True, blank=True)
    ai_key = models.CharField(max_length=32, choices=AI_KEY_CHOICES, default="other")
    icon_class = models.CharField(max_length=60, default="bi-exclamation-circle")
    color_hex = models.CharField(max_length=12, default="#198754")
    description = models.TextField(blank=True)
    base_severity_weight = models.PositiveSmallIntegerField(
        default=2,
        help_text="Base category weight (1=Low, 2=Medium, 3=High, 4=Critical) used in priority scoring.",
    )
    default_department = models.ForeignKey(
        Department,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="default_categories",
    )
    is_active = models.BooleanField(default=True)
    display_order = models.PositiveSmallIntegerField(default=10)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name_plural = "Issue categories"
        indexes = [
            models.Index(fields=["is_active", "display_order"]),
            models.Index(fields=["ai_key"]),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class RoutingRule(models.Model):
    """Configurable smart-routing rule mapping category/keywords to a target department."""

    PRIORITY_CHOICES = [
        ("low", "Low"),
        ("medium", "Medium"),
        ("high", "High"),
        ("urgent", "Urgent"),
    ]

    name = models.CharField(max_length=140)
    category = models.ForeignKey(
        IssueCategory,
        on_delete=models.CASCADE,
        related_name="routing_rules",
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.CASCADE,
        related_name="routing_rules",
    )
    min_priority = models.CharField(max_length=16, choices=PRIORITY_CHOICES, default="low")
    priority_boost = models.IntegerField(
        default=0,
        help_text="Optional score adjustment applied when this rule matches.",
    )
    keywords = models.CharField(
        max_length=255,
        blank=True,
        help_text="Optional comma-separated keywords (e.g. 'toxic, chemical, hospital').",
    )
    auto_assign_lead = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lead_routing_rules",
        help_text="Optional default staff member to assign automatically.",
    )
    rule_order = models.PositiveSmallIntegerField(default=10)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["rule_order", "id"]
        indexes = [
            models.Index(fields=["is_active", "rule_order"]),
        ]

    def get_keyword_list(self):
        return [kw.strip().lower() for kw in self.keywords.split(",") if kw.strip()]

    def __str__(self):
        return f"{self.category.name} -> {self.department.name}"
