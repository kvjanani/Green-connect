from django.contrib import admin

from .models import Department, IssueCategory, RoutingRule


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "sla_hours", "contact_email", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "code", "contact_email")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(IssueCategory)
class IssueCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "ai_key", "default_department", "base_severity_weight", "is_active", "display_order")
    list_filter = ("is_active", "ai_key", "default_department")
    search_fields = ("name", "description")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(RoutingRule)
class RoutingRuleAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "department", "min_priority", "rule_order", "is_active")
    list_filter = ("is_active", "department", "category", "min_priority")
    search_fields = ("name", "keywords")
