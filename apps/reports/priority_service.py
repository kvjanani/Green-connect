"""Smart priority scoring engine for GreenConnect reports."""
from django.utils import timezone

SEVERITY_SCORES = {
    "low": 10,
    "medium": 25,
    "high": 45,
    "critical": 65,
}

PRIORITY_ORDER = {
    "low": 1,
    "medium": 2,
    "high": 3,
    "urgent": 4,
}


def compute_priority_score(
    *,
    severity="medium",
    category_weight=2,
    support_count=0,
    age_days=0,
    requires_human_review=False,
    rule_boost=0,
):
    """Compute numeric priority score (0-130+) from multi-factor environmental triage signals."""
    score = 0
    score += SEVERITY_SCORES.get(severity, 25)
    score += max(1, min(4, int(category_weight or 2))) * 6
    score += min(int(support_count or 0) * 3, 25)
    score += min(max(0, int(age_days or 0)) * 2, 20)
    if requires_human_review:
        score += 5
    score += int(rule_boost or 0)
    return max(0, score)


def score_to_priority(score):
    """Map numeric priority score to low/medium/high/urgent."""
    if score >= 80:
        return "urgent"
    if score >= 58:
        return "high"
    if score >= 35:
        return "medium"
    return "low"


def max_priority(p1, p2):
    """Return the higher of two priority levels."""
    return p1 if PRIORITY_ORDER.get(p1, 2) >= PRIORITY_ORDER.get(p2, 2) else p2


def recalculate_report_priority(report, *, rule_boost=0, min_priority=None, save=True):
    """Recalculate and apply report priority unless manually overridden by an administrator."""
    severity = report.ai_analysis.severity if report.ai_analysis else "medium"
    requires_review = report.ai_analysis.requires_human_review if report.ai_analysis else False
    category_weight = report.category.base_severity_weight if report.category else 2

    age_days = 0
    if report.created_at and report.is_open:
        age_days = max(0, (timezone.now() - report.created_at).days)

    score = compute_priority_score(
        severity=severity,
        category_weight=category_weight,
        support_count=report.support_count,
        age_days=age_days,
        requires_human_review=requires_review,
        rule_boost=rule_boost,
    )
    report.priority_score = score

    if not report.priority_overridden:
        computed = score_to_priority(score)
        if min_priority:
            computed = max_priority(computed, min_priority)
        report.priority = computed

    if save and report.pk:
        report.save(update_fields=["priority_score", "priority", "updated_at"])
    return report.priority_score, report.priority
