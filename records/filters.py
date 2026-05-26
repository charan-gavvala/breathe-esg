from rest_framework import filters

class TenantFilterBackend(filters.BaseFilterBackend):
    """
    A filter backend that automatically restricts querysets to the tenant
    of the currently authenticated user.
    """
    def filter_queryset(self, request, queryset, view):
        # Unauthenticated users get nothing
        if not request.user or not request.user.is_authenticated:
            return queryset.none()
        
        # Superuser bypass (useful for administrative debugging/superusers)
        if request.user.is_superuser:
            tenant_id = request.query_params.get('tenant')
            if tenant_id:
                return queryset.filter(tenant_id=tenant_id)
            return queryset
            
        # Regular users are strictly limited to their own tenant
        if request.user.tenant:
            return queryset.filter(tenant=request.user.tenant)
            
        # If user has no tenant, return empty queryset
        return queryset.none()
