import logging
import pandas as pd
from django.db.models import Sum, Count
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions, generics

from records.models import EmissionRecord, DataSource
from records.serializers import DataSourceSerializer
from records.filters import TenantFilterBackend

logger = logging.getLogger(__name__)

class DashboardSummaryView(APIView):
    """
    GET /api/dashboard/summary/
    Aggregates emissions data for the authenticated user's tenant:
    - total co2e_kg and count grouped by Scope (1, 2, 3)
    - counts grouped by status (PENDING, FLAGGED, APPROVED, LOCKED)
    - counts grouped by datasource source type (SAP, UTILITY, TRAVEL)
    - chronological monthly series of scope 1, 2, and 3 emissions
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        tenant = request.user.tenant
        if not tenant:
            return Response(
                {"error": "User does not belong to a tenant."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 1. Aggregate by Scope
        scope_qs = (
            EmissionRecord.objects.filter(tenant=tenant)
            .values('scope')
            .annotate(count=Count('id'), total_co2e=Sum('co2e_kg'))
        )
        by_scope = {
            1: {"count": 0, "total_co2e_kg": 0.0},
            2: {"count": 0, "total_co2e_kg": 0.0},
            3: {"count": 0, "total_co2e_kg": 0.0}
        }
        for entry in scope_qs:
            sc = entry['scope']
            if sc in by_scope:
                by_scope[sc] = {
                    "count": entry['count'],
                    "total_co2e_kg": float(entry['total_co2e']) if entry['total_co2e'] is not None else 0.0
                }

        # 2. Aggregate by Status
        status_qs = (
            EmissionRecord.objects.filter(tenant=tenant)
            .values('status')
            .annotate(count=Count('id'))
        )
        by_status = {
            "PENDING": 0,
            "FLAGGED": 0,
            "APPROVED": 0,
            "LOCKED": 0
        }
        for entry in status_qs:
            st = entry['status']
            if st in by_status:
                by_status[st] = entry['count']

        # 3. Aggregate by Source
        source_qs = (
            EmissionRecord.objects.filter(tenant=tenant)
            .values('data_source__source_type')
            .annotate(count=Count('id'))
        )
        by_source = {
            "SAP": 0,
            "UTILITY": 0,
            "TRAVEL": 0
        }
        for entry in source_qs:
            src = entry['data_source__source_type']
            if src in by_source:
                by_source[src] = entry['count']

        # 4. Generate Monthly Series (Database-Agnostic using pandas)
        records_values = list(
            EmissionRecord.objects.filter(tenant=tenant)
            .values('period_start', 'scope', 'co2e_kg')
        )

        monthly_series = []
        if records_values:
            try:
                # Load values to DataFrame
                df = pd.DataFrame(records_values)
                
                # Make sure co2e_kg is float, filling NaNs
                df['co2e_kg'] = df['co2e_kg'].apply(lambda x: float(x) if x is not None else 0.0)
                
                # Group period_start into 'YYYY-MM' month buckets
                df['month'] = df['period_start'].apply(lambda d: d.strftime('%Y-%m') if hasattr(d, 'strftime') else str(d)[:7])
                
                # Group by month and scope and sum emissions
                grouped = df.groupby(['month', 'scope'])['co2e_kg'].sum().reset_index()
                
                # Pivot scope columns
                pivoted = grouped.pivot(index='month', columns='scope', values='co2e_kg').fillna(0.0).reset_index()
                
                for _, row in pivoted.iterrows():
                    monthly_series.append({
                        'month': str(row['month']),
                        'scope1_co2e': float(row.get(1, 0.0)),
                        'scope2_co2e': float(row.get(2, 0.0)),
                        'scope3_co2e': float(row.get(3, 0.0))
                    })
                
                # Sort series ascending chronologically
                monthly_series.sort(key=lambda x: x['month'])
            except Exception as e:
                logger.error(f"Failed to generate pandas monthly series: {str(e)}")

        return Response({
            "by_scope": {str(k): v for k, v in by_scope.items()},
            "by_status": by_status,
            "by_source": by_source,
            "monthly_series": monthly_series
        }, status=status.HTTP_200_OK)


class DataSourceListView(generics.ListAPIView):
    """
    GET /api/datasources/
    Lists all ingestion DataSources for the authenticated tenant,
    ordered by ingested_at chronologically descending.
    """
    serializer_class = DataSourceSerializer
    filter_backends = [TenantFilterBackend]
    permission_classes = [permissions.IsAuthenticated]
    queryset = DataSource.objects.all().select_related('tenant', 'ingested_by')

    def get_queryset(self):
        # Order by ingested_at desc
        return super().get_queryset().order_by('-ingested_at')
