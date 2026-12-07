"""Forms for administrator management of users, departments, categories, and routing rules."""
from django import forms
from django.contrib.auth.forms import UserCreationForm

from apps.accounts.models import CustomUser
from apps.departments.models import Department, IssueCategory, RoutingRule


class DepartmentForm(forms.ModelForm):
    class Meta:
        model = Department
        fields = ("name", "code", "description", "contact_email", "contact_phone", "sla_hours", "is_active")
        widgets = {
            "description": forms.Textarea(attrs={"rows": 2}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            if isinstance(field.widget, forms.CheckboxInput):
                field.widget.attrs.setdefault("class", "form-check-input")
            else:
                field.widget.attrs.setdefault("class", "form-control")


class IssueCategoryForm(forms.ModelForm):
    class Meta:
        model = IssueCategory
        fields = (
            "name",
            "ai_key",
            "icon_class",
            "color_hex",
            "description",
            "base_severity_weight",
            "default_department",
            "display_order",
            "is_active",
        )
        widgets = {
            "description": forms.Textarea(attrs={"rows": 2}),
            "color_hex": forms.TextInput(attrs={"type": "color", "class": "form-control form-control-color"}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for name, field in self.fields.items():
            if name == "color_hex":
                continue
            if isinstance(field.widget, forms.CheckboxInput):
                field.widget.attrs.setdefault("class", "form-check-input")
            elif isinstance(field.widget, forms.Select):
                field.widget.attrs.setdefault("class", "form-select")
            else:
                field.widget.attrs.setdefault("class", "form-control")


class RoutingRuleForm(forms.ModelForm):
    class Meta:
        model = RoutingRule
        fields = (
            "name",
            "category",
            "department",
            "min_priority",
            "priority_boost",
            "keywords",
            "auto_assign_lead",
            "rule_order",
            "is_active",
        )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["auto_assign_lead"].queryset = CustomUser.objects.filter(
            role__in=[CustomUser.ROLE_STAFF, CustomUser.ROLE_ADMIN],
            is_active=True,
        ).order_by("username")
        for field in self.fields.values():
            if isinstance(field.widget, forms.CheckboxInput):
                field.widget.attrs.setdefault("class", "form-check-input")
            elif isinstance(field.widget, forms.Select):
                field.widget.attrs.setdefault("class", "form-select")
            else:
                field.widget.attrs.setdefault("class", "form-control")


class AdminStaffCreateForm(UserCreationForm):
    """Form for administrators to provision new Authority Staff or Admin accounts."""

    email = forms.EmailField(required=True)
    first_name = forms.CharField(max_length=80, required=True)
    last_name = forms.CharField(max_length=80, required=False)
    role = forms.ChoiceField(
        choices=[
            (CustomUser.ROLE_STAFF, "Authority Staff"),
            (CustomUser.ROLE_ADMIN, "Administrator"),
            (CustomUser.ROLE_CITIZEN, "Citizen"),
        ]
    )
    department = forms.ModelChoiceField(
        queryset=Department.objects.filter(is_active=True).order_by("name"),
        required=False,
    )

    class Meta:
        model = CustomUser
        fields = ("username", "first_name", "last_name", "email", "role", "password1", "password2")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            if isinstance(field.widget, forms.Select):
                field.widget.attrs.setdefault("class", "form-select")
            else:
                field.widget.attrs.setdefault("class", "form-control")

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if CustomUser.objects.filter(email__iexact=email).exists():
            raise forms.ValidationError("A user with this email already exists.")
        return email

    def save(self, commit=True):
        user = super().save(commit=False)
        user.email = self.cleaned_data["email"].strip().lower()
        user.role = self.cleaned_data["role"]
        if commit:
            user.save()
            dept = self.cleaned_data.get("department")
            if dept:
                user.profile.department = dept
                user.profile.save(update_fields=["department"])
        return user
