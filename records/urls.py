from django.urls import path, include
from rest_framework.routers import SimpleRouter
from .views import EmissionRecordViewSet

router = SimpleRouter()
router.register(r'records', EmissionRecordViewSet, basename='emission-records')

urlpatterns = [
    path('', include(router.urls)),
]
