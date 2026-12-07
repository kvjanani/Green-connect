"""Role-based and object-level permission helpers and decorators."""
from functools import wraps

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.shortcuts import redirect


def user_is_admin(user):
    return bool(user and user.is_authenticated and user.is_administrator)


def user_is_staff_member(user):
    return bool(user and user.is_authenticated and (user.is_authority_staff or user.is_administrator))


def role_required(*allowed_roles):
    """Decorator requiring user to match one of the given logical roles ('citizen', 'staff', 'admin')."""
    def decorator(view_func):
        @login_required
        @wraps(view_func)
        def _wrapped(request, *args, **kwargs):
            user = request.user
            has_role = False
            if "admin" in allowed_roles and user.is_administrator:
                has_role = True
            if "staff" in allowed_roles and (user.is_authority_staff or user.is_administrator):
                has_role = True
            if "citizen" in allowed_roles and (user.is_citizen or user.is_authority_staff or user.is_administrator):
                has_role = True

            if not has_role:
                messages.error(request, "You do not have permission to access this area.")
                raise PermissionDenied("Insufficient role permissions.")
            return view_func(request, *args, **kwargs)

        return _wrapped

    return decorator


def staff_required(view_func):
    return role_required("staff", "admin")(view_func)


def admin_required(view_func):
    return role_required("admin")(view_func)


def can_staff_access_report(user, report):
    """Staff can access only reports assigned to them or their department; admins can access all."""
    if not user or not user.is_authenticated:
        return False
    if user.is_administrator:
        return True
    if not user.is_authority_staff:
        return False
    if report.assigned_to_id == user.id:
        return True
    user_dept = user.get_department()
    if user_dept and report.assigned_department_id == user_dept.id:
        return True
    return False


def can_citizen_modify_report(user, report):
    """Citizens can modify only their own reports; admins can modify any."""
    if not user or not user.is_authenticated:
        return False
    if user.is_administrator:
        return True
    return report.reporter_id == user.id
