"""Forms for report submission, citizen updates, comments, feedback, and staff management."""
from django import forms
from django.utils import timezone

from apps.core.utils import sanitize_text, validate_uploaded_image
from apps.departments.models import Department, IssueCategory

from .models import Comment, InternalNote, Report, ReportImage, ReportUpdate, ResolutionFeedback


class MultiFileInput(forms.ClearableFileInput):
    allow_multiple_selected = True


class ReportCreateForm(forms.ModelForm):
    """Multi-step report submission form."""

    observed_at = forms.DateTimeField(
        initial=timezone.now,
        widget=forms.DateTimeInput(
            attrs={"type": "datetime-local", "class": "form-control"},
            format="%Y-%m-%dT%H:%M",
        ),
        input_formats=["%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"],
    )
    confirmed_accurate = forms.BooleanField(
        required=True,
        label="I confirm that the details and location provided in this report are accurate to the best of my knowledge.",
        widget=forms.CheckboxInput(attrs={"class": "form-check-input"}),
    )

    class Meta:
        model = Report
        fields = (
            "title",
            "description",
            "category",
            "observed_at",
            "anonymous_public",
            "confirmed_accurate",
            "address",
            "latitude",
            "longitude",
        )
        widgets = {
            "title": forms.TextInput(
                attrs={
                    "class": "form-control",
                    "placeholder": "e.g., Overflowing municipal garbage bin near Oak Street Park",
                }
            ),
            "description": forms.Textarea(
                attrs={
                    "class": "form-control",
                    "rows": 4,
                    "placeholder": "Describe what you observed, potential hazards, and how long it has been occurring...",
                }
            ),
            "category": forms.Select(attrs={"class": "form-select"}),
            "anonymous_public": forms.CheckboxInput(attrs={"class": "form-check-input"}),
            "address": forms.TextInput(
                attrs={
                    "class": "form-control",
                    "placeholder": "Street address, landmark, or neighborhood",
                }
            ),
            "latitude": forms.NumberInput(
                attrs={"class": "form-control", "step": "0.000001", "readonly": False}
            ),
            "longitude": forms.NumberInput(
                attrs={"class": "form-control", "step": "0.000001", "readonly": False}
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["category"].queryset = IssueCategory.objects.filter(is_active=True).order_by(
            "display_order", "name"
        )
        self.fields["latitude"].initial = self.fields["latitude"].initial or 37.774900
        self.fields["longitude"].initial = self.fields["longitude"].initial or -122.419400

    def clean_title(self):
        title = sanitize_text(self.cleaned_data.get("title"), max_length=200)
        if len(title) < 5:
            raise forms.ValidationError("Please provide a descriptive title (at least 5 characters).")
        return title

    def clean_description(self):
        desc = sanitize_text(self.cleaned_data.get("description"), max_length=3000)
        if len(desc) < 15:
            raise forms.ValidationError("Please provide a detailed description (at least 15 characters).")
        return desc

    def clean_address(self):
        return sanitize_text(self.cleaned_data.get("address"), max_length=255)


class ReportCitizenEditForm(forms.ModelForm):
    """Allows citizens to update details on their own open reports."""

    class Meta:
        model = Report
        fields = ("title", "description", "category", "address", "anonymous_public")
        widgets = {
            "title": forms.TextInput(attrs={"class": "form-control"}),
            "description": forms.Textarea(attrs={"class": "form-control", "rows": 4}),
            "category": forms.Select(attrs={"class": "form-select"}),
            "address": forms.TextInput(attrs={"class": "form-control"}),
            "anonymous_public": forms.CheckboxInput(attrs={"class": "form-check-input"}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["category"].queryset = IssueCategory.objects.filter(is_active=True)

    def clean_title(self):
        return sanitize_text(self.cleaned_data.get("title"), max_length=200)

    def clean_description(self):
        return sanitize_text(self.cleaned_data.get("description"), max_length=3000)

    def clean_address(self):
        return sanitize_text(self.cleaned_data.get("address"), max_length=255)


class CommentForm(forms.ModelForm):
    """Public community comment form with HTML sanitization."""

    class Meta:
        model = Comment
        fields = ("body",)
        widgets = {
            "body": forms.Textarea(
                attrs={
                    "class": "form-control",
                    "rows": 3,
                    "placeholder": "Share an observation, update, or community note...",
                    "maxlength": 1500,
                }
            )
        }

    def clean_body(self):
        cleaned = sanitize_text(self.cleaned_data.get("body"), max_length=1500)
        if len(cleaned) < 3:
            raise forms.ValidationError("Comment must be at least 3 characters.")
        return cleaned


class ResolutionFeedbackForm(forms.ModelForm):
    """Citizen satisfaction rating form after resolution."""

    rating = forms.ChoiceField(
        choices=[(i, f"{i} Star{'s' if i > 1 else ''}") for i in range(5, 0, -1)],
        widget=forms.Select(attrs={"class": "form-select"}),
    )

    class Meta:
        model = ResolutionFeedback
        fields = ("rating", "feedback_text")
        widgets = {
            "feedback_text": forms.Textarea(
                attrs={
                    "class": "form-control",
                    "rows": 3,
                    "placeholder": "How satisfied are you with the resolution quality and response time?",
                }
            )
        }

    def clean_rating(self):
        return int(self.cleaned_data["rating"])

    def clean_feedback_text(self):
        return sanitize_text(self.cleaned_data.get("feedback_text"), max_length=1000)


class StaffStatusUpdateForm(forms.Form):
    """Form for authority staff and admins to update status and post public/internal notes."""

    status = forms.ChoiceField(
        choices=Report.STATUS_CHOICES,
        widget=forms.Select(attrs={"class": "form-select"}),
    )
    public_update_title = forms.CharField(
        required=False,
        max_length=160,
        widget=forms.TextInput(
            attrs={"class": "form-control", "placeholder": "Optional public update headline"}
        ),
    )
    public_update_message = forms.CharField(
        required=False,
        widget=forms.Textarea(
            attrs={
                "class": "form-control",
                "rows": 3,
                "placeholder": "Public progress update visible to citizens...",
            }
        ),
    )
    resolution_notes = forms.CharField(
        required=False,
        widget=forms.Textarea(
            attrs={
                "class": "form-control",
                "rows": 2,
                "placeholder": "Summary of work completed (when marking Resolved/Closed)...",
            }
        ),
    )


class InternalNoteForm(forms.ModelForm):
    """Private staff/admin note form."""

    class Meta:
        model = InternalNote
        fields = ("note",)
        widgets = {
            "note": forms.Textarea(
                attrs={
                    "class": "form-control",
                    "rows": 3,
                    "placeholder": "Private internal note (never visible to citizens)...",
                }
            )
        }

    def clean_note(self):
        cleaned = sanitize_text(self.cleaned_data.get("note"), max_length=2000)
        if not cleaned:
            raise forms.ValidationError("Internal note cannot be empty.")
        return cleaned


class ResolutionImageForm(forms.ModelForm):
    """Upload before/after resolution evidence images."""

    image_type = forms.ChoiceField(
        choices=[
            (ReportImage.TYPE_BEFORE, "Before Resolution"),
            (ReportImage.TYPE_AFTER, "After Resolution"),
            (ReportImage.TYPE_EVIDENCE, "Additional Evidence"),
        ],
        widget=forms.Select(attrs={"class": "form-select"}),
    )

    class Meta:
        model = ReportImage
        fields = ("image_type", "image", "caption")
        widgets = {
            "image": forms.ClearableFileInput(attrs={"class": "form-control", "accept": "image/*"}),
            "caption": forms.TextInput(
                attrs={"class": "form-control", "placeholder": "Brief caption (e.g., After cleanup completed)"}
            ),
        }

    def clean_image(self):
        img = self.cleaned_data.get("image")
        validate_uploaded_image(img)
        return img

    def clean_caption(self):
        return sanitize_text(self.cleaned_data.get("caption"), max_length=200)


class AdminReportOverrideForm(forms.Form):
    """Administrator override for AI category/department/priority assignment."""

    assigned_department = forms.ModelChoiceField(
        queryset=Department.objects.filter(is_active=True).order_by("name"),
        required=False,
        widget=forms.Select(attrs={"class": "form-select"}),
    )
    assigned_to = forms.ModelChoiceField(
        queryset=None,
        required=False,
        widget=forms.Select(attrs={"class": "form-select"}),
    )
    priority = forms.ChoiceField(
        choices=Report.PRIORITY_CHOICES,
        widget=forms.Select(attrs={"class": "form-select"}),
    )
    override_ai_priority = forms.BooleanField(
        required=False,
        initial=True,
        label="Lock priority as Administrator Override",
        widget=forms.CheckboxInput(attrs={"class": "form-check-input"}),
    )
    override_notes = forms.CharField(
        required=False,
        widget=forms.Textarea(
            attrs={"class": "form-control", "rows": 2, "placeholder": "Reason for override / assignment note"}
        ),
    )

    def __init__(self, *args, **kwargs):
        from apps.accounts.models import CustomUser

        super().__init__(*args, **kwargs)
        self.fields["assigned_to"].queryset = CustomUser.objects.filter(
            role__in=[CustomUser.ROLE_STAFF, CustomUser.ROLE_ADMIN],
            is_active=True,
        ).order_by("username")
