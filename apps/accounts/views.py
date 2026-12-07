"""Authentication and profile views for GreenConnect."""
from django.contrib import messages
from django.contrib.auth import login
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import LoginView, LogoutView
from django.shortcuts import redirect, render

from .forms import CitizenRegistrationForm, CustomLoginForm, UserAccountForm, UserProfileForm


def register_view(request):
    """Register a new citizen account and redirect to dashboard."""
    if request.user.is_authenticated:
        return redirect("dashboard:router")

    if request.method == "POST":
        form = CitizenRegistrationForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user)
            messages.success(request, "Welcome to GreenConnect! Your citizen account is ready.")
            return redirect("dashboard:citizen")
    else:
        form = CitizenRegistrationForm()

    return render(request, "accounts/register.html", {"form": form})


class GreenConnectLoginView(LoginView):
    """Login view supporting username or email and role-aware redirect."""

    template_name = "accounts/login.html"
    authentication_form = CustomLoginForm
    redirect_authenticated_user = True

    def get_success_url(self):
        next_url = self.get_redirect_url()
        if next_url:
            return next_url
        user = self.request.user
        if user.is_administrator:
            return "/admin-dashboard/"
        if user.is_authority_staff:
            return "/staff/dashboard/"
        return "/dashboard/"


class GreenConnectLogoutView(LogoutView):
    """Logout view redirecting to landing page."""

    next_page = "/"


@login_required
def profile_view(request):
    """View and update user account and profile details."""
    profile = request.user.profile
    if request.method == "POST":
        user_form = UserAccountForm(request.POST, instance=request.user)
        profile_form = UserProfileForm(request.POST, request.FILES, instance=profile)
        if user_form.is_valid() and profile_form.is_valid():
            user_form.save()
            profile_form.save()
            messages.success(request, "Your profile settings have been updated.")
            return redirect("accounts:profile")
    else:
        user_form = UserAccountForm(instance=request.user)
        profile_form = UserProfileForm(instance=profile)

    return render(
        request,
        "accounts/profile.html",
        {
            "user_form": user_form,
            "profile_form": profile_form,
            "profile": profile,
        },
    )
