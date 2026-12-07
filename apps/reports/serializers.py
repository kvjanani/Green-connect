"""Django REST Framework serializers for GreenConnect API."""
from rest_framework import serializers

from apps.core.utils import sanitize_text
from apps.departments.models import Department, IssueCategory
from apps.notifications.models import Notification

from .models import AIAnalysis, Comment, Report, ReportImage


class AIAnalysisSerializer(serializers.ModelSerializer):
    disclaimer = serializers.SerializerMethodField()

    class Meta:
        model = AIAnalysis
        fields = (
            "category",
            "confidence",
            "severity",
            "priority",
            "suggested_department",
            "summary",
            "recommended_action",
            "requires_human_review",
            "is_demo_mode",
            "model_name",
            "disclaimer",
            "created_at",
        )

    def get_disclaimer(self, obj):
        if obj.is_demo_mode:
            return "Demo AI Mode suggestion — simulated triage aid, please review."
        return "AI suggestion — informational triage aid, please review before acting."


class ReportImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ReportImage
        fields = ("id", "image_url", "image_type", "caption", "uploaded_at")

    def get_image_url(self, obj):
        request = self.context.get("request")
        if obj.image and request:
            return request.build_absolute_uri(obj.image.url)
        return obj.image.url if obj.image else ""


class CommentSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ("id", "author_name", "body", "created_at")
        read_only_fields = ("id", "author_name", "created_at")

    def get_author_name(self, obj):
        return obj.author.get_display_name()

    def validate_body(self, value):
        cleaned = sanitize_text(value, max_length=1500)
        if len(cleaned) < 3:
            raise serializers.ValidationError("Comment must be at least 3 characters.")
        return cleaned


class ReportListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    department_name = serializers.CharField(source="assigned_department.name", read_only=True, default=None)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    priority_display = serializers.CharField(source="get_priority_display", read_only=True)
    reporter_display = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = (
            "tracking_id",
            "short_tracking_code",
            "title",
            "description",
            "category",
            "category_name",
            "category_slug",
            "status",
            "status_display",
            "priority",
            "priority_display",
            "priority_score",
            "department_name",
            "address",
            "latitude",
            "longitude",
            "support_count",
            "reporter_display",
            "created_at",
            "updated_at",
        )

    def get_reporter_display(self, obj):
        return obj.get_public_reporter_name()


class ReportDetailSerializer(ReportListSerializer):
    ai_analysis = AIAnalysisSerializer(read_only=True)
    images = ReportImageSerializer(many=True, read_only=True)
    comments = serializers.SerializerMethodField()

    class Meta(ReportListSerializer.Meta):
        fields = ReportListSerializer.Meta.fields + (
            "observed_at",
            "target_resolution_date",
            "resolved_at",
            "resolution_notes",
            "ai_analysis",
            "images",
            "comments",
        )

    def get_comments(self, obj):
        qs = obj.comments.filter(is_hidden=False).select_related("author")
        return CommentSerializer(qs, many=True).data


class ReportCreateAPISerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(queryset=IssueCategory.objects.filter(is_active=True))

    class Meta:
        model = Report
        fields = (
            "title",
            "description",
            "category",
            "observed_at",
            "address",
            "latitude",
            "longitude",
            "anonymous_public",
            "confirmed_accurate",
        )

    def validate_title(self, value):
        cleaned = sanitize_text(value, max_length=200)
        if len(cleaned) < 5:
            raise serializers.ValidationError("Title must be at least 5 characters.")
        return cleaned

    def validate_description(self, value):
        cleaned = sanitize_text(value, max_length=3000)
        if len(cleaned) < 15:
            raise serializers.ValidationError("Description must be at least 15 characters.")
        return cleaned

    def validate_address(self, value):
        return sanitize_text(value, max_length=255)


class NotificationSerializer(serializers.ModelSerializer):
    report_tracking_id = serializers.UUIDField(source="report.tracking_id", read_only=True, default=None)

    class Meta:
        model = Notification
        fields = (
            "id",
            "notification_type",
            "title",
            "message",
            "link",
            "report_tracking_id",
            "is_read",
            "read_at",
            "created_at",
        )
