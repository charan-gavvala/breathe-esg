from django.urls import path
from .views import DashboardSummaryView, DataSourceListView

urlpatterns = [
    path('dashboard/summary/', DashboardSummaryView.as_view(), name='dashboard_summary'),
    path('datasources/', DataSourceListView.as_view(), name='datasource_list'),
]
