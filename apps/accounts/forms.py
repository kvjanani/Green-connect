"""Forms for user registration, login, and profile management."""
from django import forms
from django.contrib.auth import authenticate
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm

from apps.core.utils import sanitize_text, validate_uploaded_image

from .models import CustomUser, UserProfile


class CitizenRegistrationForm(UserCreationForm):
    """Citizen sign-up form with unique email enforcement and Bootstrap styling."""

    first_name = forms.CharField(max_length=80, required=True)
    last_name = forms.CharField(max_length=80, required=False)
    email = forms.EmailField(required=True)
    neighborhood = forms.CharField(max_length=120, required=False)

    class Meta:
        model = CustomUser
        fields = ("username", "first_name", "last_name", "email", "password1", "password2")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for name, field in self.fields.items():
            field.widget.attrs.setdefault("class", "form-control")
        self.fields["username"].widget.attrs["placeholder"] = "Choose a username"
        self.fields["first_name"].widget.attrs["placeholder"] = "First name"
        self.fields["last_name"].widget.attrs["placeholder"] = "Last name"
        self.fields["email"].widget.attrs["placeholder"] = "you@example.com"
        self.fields["neighborhood"].widget.attrs["placeholder"] = "Neighborhood or Ward (optional)"

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if CustomUser.objects.filter(email__iexact=email).exists():
            raise forms.ValidationError("An account with this email address already exists.")
        return email

    def save(self, commit=True):
        user = super().save(commit=False)
        user.email = self.cleaned_data["email"].strip().lower()
        user.first_name = sanitize_text(self.cleaned_data.get("first_name"), max_length=80)
        user.last_name = sanitize_text(self.cleaned_data.get("last_name"), max_length=80)
        user.role = CustomUser.ROLE_CITIZEN
        if commit:
            user.save()
            neighborhood = sanitize_text(self.cleaned_data.get("neighborhood"), max_length=120)
            if neighborhood:
                user.profile.neighborhood = neighborhood
                user.profile.save(update_fields=["neighborhood"])
        return user


class CustomLoginForm(AuthenticationForm):
    """Login form allowing either username or email address."""

    username = forms.CharField(
        label="Username or Email",
        widget=forms.TextInput(attrs={"class": "form-control", "placeholder": "Username or email", "autofocus": True}),
    )
    password = forms.CharField(
        label="Password",
        strip=False,
        widget=forms.PasswordInput(attrs={"class": "form-control", "placeholder": "Enter password"}),
    )

    def clean(self):
        identifier = (self.cleaned_data.get("username") or "").strip()
        password = self.cleaned_data.get("password")

        if identifier and password:
            lookup_username = identifier
            if "@" in identifier:
                matched = CustomUser.objects.filter(email__iexact=identifier).first()
                if matched:
                    lookup_username = matched.username

            self.user_cache = authenticate(
                self.request,
                username=lookup_username,
                password=password,
            )
            if self.user_cache is None:
                raise self.get_invalid_login_error()
            else:
                self.confirm_login_allowed(self.user_cache)

        return self.cleaned_data


class UserAccountForm(forms.ModelForm):
    """Update core user account details."""

    class Meta:
        model = CustomUser
        fields = ("first_name", "last_name", "email")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.widget.attrs.setdefault("class", "form-control")

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        qs = CustomUser.objects.filter(email__iexact=email).exclude(pk=self.instance.pk)
        if qs.exists():
            raise forms.ValidationError("This email address is already in use.")
        return email


class UserProfileForm(forms.ModelForm):
    """Update extended profile details and notification/theme preferences."""

    class Meta:
        model = UserProfile
        fields = (
            "phone_number",
            "neighborhood",
            "city",
            "bio",
            "avatar",
            "email_notifications_enabled",
            "dark_mode_preference",
        )
        widgets = {
            "bio": forms.Textarea(attrs={"rows": 3}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for name, field in self.fields.items():
            if isinstance(field.widget, forms.CheckboxInput):
                field.widget.attrs.setdefault("class", "form-check-input")
            else:
                field.widget.attrs.setdefault("class", "form-control")

    def clean_avatar(self):
        avatar = self.cleaned_data.get("avatar")
        if avatar and hasattr(avatar, "size"):
            validate_uploaded_image(avatar)
        return avatar
