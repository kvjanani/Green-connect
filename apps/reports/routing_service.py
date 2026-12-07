"""Configurable smart department routing service."""
from datetime import timedelta

from django.utils import timezone

from apps.departments.models import Department, RoutingRule


def find_matching_routing_rule(report):
    """Find the highest-priority active RoutingRule matching category and optional keywords."""
    rules = RoutingRule.objects.filter(
        is_active=True,
        category=report.category,
    ).select_related("department", "auto_assign_lead").order_by("rule_order", "id")

    text_blob = f"{report.title} {report.description}".lower()
    fallback_rule = None

    for rule in rules:
        keywords = rule.get_keyword_list()
        if keywords:
            if any(kw in text_blob for kw in keywords):
                return rule
        elif fallback_rule is None:
            fallback_rule = rule

    return fallback_rule


def route_report_to_department(report):
    """
    Assign department, optional auto-lead, and SLA target resolution date
    using configurable RoutingRule entries or category default department.
    Returns (department, matching_rule).
    """
    rule = find_matching_routing_rule(report)
    department = None

    if rule and rule.department and rule.department.is_active:
        department = rule.department
    elif report.category and report.category.default_department and report.category.default_department.is_active:
        department = report.category.default_department
    elif report.ai_analysis and report.ai_analysis.suggested_department:
        department = Department.objects.filter(
            name__iexact=report.ai_analysis.suggested_department,
            is_active=True,
        ).first()

    if department:
        report.assigned_department = department
        sla_hours = department.sla_hours or 72
        if not report.target_resolution_date:
            report.target_resolution_date = timezone.now() + timedelta(hours=sla_hours)

    if rule and rule.auto_assign_lead and not report.assigned_to:
        report.assigned_to = rule.auto_assign_lead

    return department, rule
