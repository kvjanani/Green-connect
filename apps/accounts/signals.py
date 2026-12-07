"""Signals for automatic UserProfile creation and Django Group synchronization."""
from django.contrib.auth.models import Group
from django.db.models.signals import post_migrate, post_save
from django.dispatch import receiver

from .models import ROLE_GROUP_MAP, CustomUser, UserProfile


@receiver(post_save, sender=CustomUser)
def create_or_update_user_profile_and_group(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.get_or_create(user=instance)
    else:
        UserProfile.objects.get_or_create(user=instance)
    instance.sync_role_group()


@receiver(post_migrate)
def ensure_role_groups_exist(sender, **kwargs):
    if sender.name == "apps.accounts":
        for group_name in ROLE_GROUP_MAP.values():
            Group.objects.get_or_create(name=group_name)
