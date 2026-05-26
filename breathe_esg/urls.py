from django.contrib import admin
from django.urls import path, include, re_path
from django.views.generic import TemplateView
from django.http import JsonResponse
from django.utils import timezone
from rest_framework_simplejwt.views import TokenRefreshView
from records.views import CustomTokenObtainPairView

def health_check(request):
    """
    GET /api/health/ -> {"status": "ok", "timestamp": "..."}
    No auth required.
    """
    return JsonResponse({
        "status": "ok",
        "timestamp": timezone.now().isoformat()
    })

urlpatterns = [
    path('admin/', admin.site.urls),
    
    # Health check
    path('api/health/', health_check, name='health_check'),
    
    # Auth endpoints
    path('api/auth/login/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    
    # App endpoints
    path('api/', include('ingestion.urls')),
    path('api/', include('records.urls')),
    path('api/', include('dashboard.urls')),
]

# React Routing Catch-all
urlpatterns += [
    re_path(r'^(?!api/|admin/).*$', TemplateView.as_view(template_name='index.html'))
]
