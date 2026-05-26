import logging
from django.utils import timezone
from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView
from decimal import Decimal

from .models import EmissionRecord, AuditLog, Tenant, PlantCode
from .serializers import (
    EmissionRecordSerializer, 
    AuditLogSerializer, 
    CustomTokenObtainPairSerializer
)
from .filters import TenantFilterBackend

logger = logging.getLogger(__name__)

class CustomTokenObtainPairView(TokenObtainPairView):
    """
    Subclassed JWT Obtain Pair View to return custom claims (tenant_id).
    """
    serializer_class = CustomTokenObtainPairSerializer


from rest_framework.pagination import PageNumberPagination

class StandardResultsSetPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


class EmissionRecordViewSet(viewsets.ModelViewSet):
    """
    A viewset that provides default EmissionRecord CRUD operations,
    and supports approval, flagging, and bulk locking.
    """
    serializer_class = EmissionRecordSerializer
    queryset = EmissionRecord.objects.all().select_related('tenant', 'data_source', 'reviewed_by')
    filter_backends = [TenantFilterBackend]
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        """
        Supports listing with custom filters:
        status, scope, category, source_type, date_from, date_to, tenant.
        Enforces strict multi-tenancy filtering.
        """
        qs = super().get_queryset()
        
        # Enforce multi-tenancy strictly
        if not self.request.user.is_superuser:
            if self.request.user.tenant:
                qs = qs.filter(tenant=self.request.user.tenant)
            else:
                return qs.none()
        
        status_param = self.request.query_params.get('status')
        # Support multiple scope list parameters (e.g. ?scope=1&scope=3)
        scope_params = self.request.query_params.getlist('scope')
        category_param = self.request.query_params.get('category')
        source_type_param = self.request.query_params.get('source_type')
        date_from = self.request.query_params.get('date_from')
        date_to = self.request.query_params.get('date_to')

        if status_param:
            qs = qs.filter(status=status_param)
        if scope_params:
            try:
                scopes = [int(s) for s in scope_params]
                qs = qs.filter(scope__in=scopes)
            except ValueError:
                pass
        if category_param:
            qs = qs.filter(category=category_param)
        if source_type_param:
            qs = qs.filter(data_source__source_type=source_type_param)
        if date_from:
            qs = qs.filter(period_start__gte=date_from)
        if date_to:
            qs = qs.filter(period_end__lte=date_to)

        return qs

    def partial_update(self, request, *args, **kwargs):
        """
        PATCH /api/records/<id>/
        Updates only: activity_value, emission_factor, co2e_kg, and status rollback (APPROVED -> PENDING).
        Appends edit details to edit_history, marks is_edited=True, and generates AuditLog with action='EDITED'.
        """
        instance = self.get_object()
        
        # Verify if the record is locked
        if instance.status == 'LOCKED':
            return Response(
                {"error": "Cannot edit a locked record."}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        # Retrieve values, only allow updating specified columns
        allowed_fields = {'activity_value', 'emission_factor', 'co2e_kg', 'status'}
        payload = {k: v for k, v in request.data.items() if k in allowed_fields}

        if not payload:
            return Response(
                {"error": "Only activity_value, emission_factor, co2e_kg, and status can be modified via PATCH."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Back up old values and track exact changes for the AuditLog
        old_values = {}
        new_values = {}

        # Handle status rollback APPROVED -> PENDING
        status_update = payload.get('status')
        if status_update:
            if status_update == 'PENDING' and instance.status == 'APPROVED':
                old_values['status'] = 'APPROVED'
                new_values['status'] = 'PENDING'
                instance.status = 'PENDING'
            elif status_update != instance.status:
                return Response(
                    {"error": f"Cannot transition status from {instance.status} to {status_update} via PATCH."},
                    status=status.HTTP_400_BAD_REQUEST
                )

        # Handle activity_value, emission_factor, co2e_kg updates
        decimal_fields = {'activity_value', 'emission_factor', 'co2e_kg'}
        for field in decimal_fields:
            if field in payload:
                val = payload[field]
                old_val = getattr(instance, field)
                if val is not None:
                    decimal_val = Decimal(str(val))
                    if old_val != decimal_val:
                        old_values[field] = str(old_val) if old_val is not None else None
                        new_values[field] = str(decimal_val)
                        setattr(instance, field, decimal_val)
                else:
                    if old_val is not None:
                        old_values[field] = str(old_val)
                        new_values[field] = None
                        setattr(instance, field, None)

        if not old_values:
            # No actual values changed
            serializer = self.get_serializer(instance)
            return Response(serializer.data, status=status.HTTP_200_OK)

        instance.is_edited = True
        
        # Build edit history payload (append-only JSON array)
        history_entry = {
            'timestamp': timezone.now().isoformat(),
            'edited_by': request.user.username,
            'old_values': old_values,
            'new_values': new_values
        }

        if not instance.edit_history:
            instance.edit_history = []
        instance.edit_history.append(history_entry)
        instance.save()

        # Generate AuditLog (action="EDITED")
        AuditLog.objects.create(
            tenant=instance.tenant,
            record=instance,
            action='EDITED',
            performed_by=request.user,
            old_value=old_values,
            new_value=new_values
        )

        serializer = self.get_serializer(instance)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='approve')
    def approve_record(self, request, pk=None):
        """
        POST /api/records/<id>/approve/
        Sets status=APPROVED, reviewed_by, reviewed_at, and creates an AuditLog with action='APPROVED'.
        """
        instance = self.get_object()

        if instance.status == 'LOCKED':
            return Response(
                {"error": "Cannot approve a locked record."},
                status=status.HTTP_400_BAD_REQUEST
            )

        old_status = instance.status
        instance.status = 'APPROVED'
        instance.reviewed_by = request.user
        instance.reviewed_at = timezone.now()
        instance.save()

        # Audit Log (action="APPROVED")
        AuditLog.objects.create(
            tenant=instance.tenant,
            record=instance,
            action='APPROVED',
            performed_by=request.user,
            old_value={'status': old_status},
            new_value={'status': 'APPROVED'}
        )

        serializer = self.get_serializer(instance)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='flag')
    def flag_record(self, request, pk=None):
        """
        POST /api/records/<id>/flag/
        Sets status=FLAGGED, flag_reason from request body, and creates an AuditLog with action='FLAGGED'.
        """
        instance = self.get_object()

        if instance.status == 'LOCKED':
            return Response(
                {"error": "Cannot flag a locked record."},
                status=status.HTTP_400_BAD_REQUEST
            )

        flag_reason = request.data.get('flag_reason', '').strip()
        if not flag_reason:
            return Response(
                {"error": "flag_reason is required in request body."},
                status=status.HTTP_400_BAD_REQUEST
            )

        old_status = instance.status
        old_reason = instance.flag_reason
        
        instance.status = 'FLAGGED'
        instance.flag_reason = flag_reason
        instance.save()

        # Audit Log (action="FLAGGED", include flag_reason in new_value)
        AuditLog.objects.create(
            tenant=instance.tenant,
            record=instance,
            action='FLAGGED',
            performed_by=request.user,
            old_value={'status': old_status, 'flag_reason': old_reason},
            new_value={'status': 'FLAGGED', 'flag_reason': flag_reason}
        )

        serializer = self.get_serializer(instance)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='lock')
    def lock_records(self, request):
        """
        POST /api/records/lock/
        Sets all APPROVED records to LOCKED for the user's tenant. Logs bulk AuditLogs with action='LOCKED'.
        - Returns 400 with message "Cannot lock: X records still PENDING" if any PENDING records exist for this tenant.
        - Only locks APPROVED records
        - Idempotent
        """
        tenant = request.user.tenant
        if not tenant:
            return Response(
                {"error": "User does not belong to a tenant."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 1. Guard check: return 400 if any PENDING records exist
        pending_count = EmissionRecord.objects.filter(tenant=tenant, status='PENDING').count()
        if pending_count > 0:
            return Response(
                {"error": f"Cannot lock: {pending_count} records still PENDING"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 2. Only lock APPROVED records
        approved_records = EmissionRecord.objects.filter(tenant=tenant, status='APPROVED')
        count = approved_records.count()

        if count == 0:
            # Idempotent response: calling twice doesn't error
            return Response(
                {"message": "No APPROVED records found to lock.", "locked_count": 0},
                status=status.HTTP_200_OK
            )

        audit_logs = []
        # Construct audit logs before updating status (action="LOCKED")
        for record in approved_records:
            audit_logs.append(AuditLog(
                tenant=tenant,
                record=record,
                action='LOCKED',
                performed_by=request.user,
                old_value={'status': 'APPROVED'},
                new_value={'status': 'LOCKED'}
            ))

        # Perform bulk update
        approved_records.update(
            status='LOCKED',
            updated_at=timezone.now()
        )

        # Bulk create audit logs
        AuditLog.objects.bulk_create(audit_logs)

        return Response(
            {"message": f"Successfully locked {count} approved records.", "locked_count": count},
            status=status.HTTP_200_OK
        )
