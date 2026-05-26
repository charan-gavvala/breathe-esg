from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import Tenant, User, PlantCode, DataSource, EmissionRecord, AuditLog

@admin.register(Tenant)
class TenantAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'created_at')
    search_fields = ('name',)

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'tenant', 'is_staff', 'is_superuser')
    list_filter = ('tenant', 'is_staff', 'is_superuser')
    fieldsets = UserAdmin.fieldsets + (
        (None, {'fields': ('tenant',)}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        (None, {'fields': ('tenant',)}),
    )

@admin.register(PlantCode)
class PlantCodeAdmin(admin.ModelAdmin):
    list_display = ('tenant', 'code', 'location_name')
    list_filter = ('tenant',)
    search_fields = ('code', 'location_name')

@admin.register(DataSource)
class DataSourceAdmin(admin.ModelAdmin):
    list_display = ('tenant', 'source_type', 'ingested_at', 'row_count', 'error_count', 'status')
    list_filter = ('status', 'source_type', 'tenant')
    search_fields = ('raw_file_path',)

@admin.register(EmissionRecord)
class EmissionRecordAdmin(admin.ModelAdmin):
    list_display = ('id', 'tenant', 'scope', 'category', 'status', 'period_start', 'activity_value')
    list_filter = ('status', 'scope', 'data_source__source_type', 'category', 'tenant')
    search_fields = ('id', 'source_row_id', 'flag_reason')
    readonly_fields = ('edit_history',)

@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('performed_by', 'action', 'performed_at')
    list_filter = ('action', 'tenant', 'performed_at')
    search_fields = ('action', 'performed_by__username')
    
    # Read-only configuration to prevent audit trail tampering
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
