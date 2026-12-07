"""Custom user model and profile models for GreenConnect."""
from django.contrib.auth.models import AbstractUser, Group
from django.db import models

ROLE_GROUP_MAP = {
    "citizen": "Citizen",
    "staff": "Authority Staff",
    "admin": "Administrator",
}


class CustomUser(AbstractUser):
    """Custom user supporting Citizen, Authority Staff, and Administrator roles."""

    ROLE_CITIZEN = "citizen"
    ROLE_STAFF = "staff"
    ROLE_ADMIN = "admin"

    ROLE_CHOICES = [
        (ROLE_CITIZEN, "Citizen"),
        (ROLE_STAFF, "Authority Staff"),
        (ROLE_ADMIN, "Administrator"),
    ]

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=16, choices=ROLE_CHOICES, default=ROLE_CITIZEN)

    class Meta:
        ordering = ["-date_joined"]
        indexes = [
            models.Index(fields=["role"]),
            models.Index(fields=["email"]),
        ]

    @property
    def is_administrator(self):
        return bool(
            self.is_superuser
            or self.role == self.ROLE_ADMIN
            or self.groups.filter(name="Administrator").exists()
        )

    @property
    def is_authority_staff(self):
        return bool(
            self.role == self.ROLE_STAFF
            or self.groups.filter(name="Authority Staff").exists()
        )

    @property
    def is_citizen(self):
        return bool(
            self.role == self.ROLE_CITIZEN
            or self.groups.filter(name="Citizen").exists()
        )

    def get_role_label(self):
        if self.is_administrator:
            return "Administrator"
        if self.is_authority_staff:
            return "Authority Staff"
        return "Citizen"

    def get_department(self):
        profile = getattr(self, "profile", None)
        return profile.department if profile else None

    def get_display_name(self):
        full = self.get_full_name().strip()
        return full or self.username

    def sync_role_group(self):
        """Ensure user belongs to the Django Group matching their role."""
        if not self.pk:
            return
        effective_role = self.ROLE_ADMIN if self.is_superuser else self.role
        target_group_name = ROLE_GROUP_MAP.get(effective_role, "Citizen")
        role_group_names = list(ROLE_GROUP_MAP.values())
        groups_to_remove = Group.objects.filter(name__in=role_group_names).exclude(
            name=target_group_name
        )
        self.groups.remove(*groups_to_remove)
        target_group, _ = Group.objects.get_or_create(name=target_group_name)
        if not self.groups.filter(pk=target_group.pk).exists():
            self.groups.add(target_group)

    def __str__(self):
        return f"{self.get_display_name()} ({self.get_role_label()})"


class UserProfile(models.Model):
    """Extended profile details for citizens, authority staff, and administrators."""

    user = models.OneToOneField(
        CustomUser,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="staff_profiles",
        help_text="Assigned municipal department for Authority Staff members.",
    )
    phone_number = models.CharField(max_length=25, blank=True)
    neighborhood = models.CharField(max_length=120, blank=True)
    city = models.CharField(max_length=100, blank=True)
    bio = models.TextField(blank=True)
    avatar = models.ImageField(upload_to="avatars/", blank=True, null=True)
    email_notifications_enabled = models.BooleanField(default=True)
    dark_mode_preference = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Profile: {self.user.username}"
