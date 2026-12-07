from django.contrib import admin

from .models import (
    AIAnalysis,
    Comment,
    InternalNote,
    Report,
    ReportAssignment,
    ReportImage,
    ReportStatusHistory,
    ReportUpdate,
    ResolutionFeedback,
    SupportVote,
)


class ReportImageInline(admin.TabularInline):
    model = ReportImage
    extra = 0


class ReportStatusHistoryInline(admin.TabularInline):
    model = ReportStatusHistory
    extra = 0
    readonly_fields = ("from_status", "to_status", "changed_by", "note", "created_at")


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = (
        "short_tracking_code",
        "title",
        "category",
        "status",
        "priority",
        "priority_score",
        "assigned_department",
        "assigned_to",
        "created_at",
    )
    list_filter = ("status", "priority", "category", "assigned_department", "is_public", "created_at")
    search_fields = ("title", "description", "address", "tracking_id", "reporter__username")
    readonly_fields = ("tracking_id", "created_at", "updated_at")
    inlines = [ReportImageInline, ReportStatusHistoryInline]


@admin.register(AIAnalysis)
class AIAnalysisAdmin(admin.ModelAdmin):
    list_display = ("id", "category", "severity", "priority", "confidence", "is_demo_mode", "requires_human_review", "created_at")
    list_filter = ("is_demo_mode", "severity", "priority", "requires_human_review")


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("report", "author", "is_hidden", "created_at")
    list_filter = ("is_hidden", "created_at")
    search_fields = ("body", "author__username", "report__title")


admin.site.register(ReportImage)
admin.site.register(ReportStatusHistory)
admin.site.register(ReportAssignment)
admin.site.register(ReportUpdate)
admin.site.register(InternalNote)
admin.site.register(SupportVote)
admin.site.register(ResolutionFeedback)
