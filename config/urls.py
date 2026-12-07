"""Root URL configuration for GreenConnect."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def healthz_view(request):
    """Lightweight health check endpoint for Render/Docker load balancers."""
    return JsonResponse({"status": "ok", "service": "greenconnect"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("healthz/", healthz_view, name="healthz"),
    path("accounts/", include("apps.accounts.urls")),
    path("notifications/", include("apps.notifications.urls")),
    path("api/v1/", include("apps.reports.api_urls")),
    path("", include("apps.core.urls")),
    path("", include("apps.reports.urls")),
    path("", include("apps.dashboard.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
