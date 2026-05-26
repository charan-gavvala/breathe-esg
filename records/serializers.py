from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth import get_user_model
from .models import Tenant, PlantCode, DataSource, EmissionRecord, AuditLog

User = get_user_model()

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        # Store tenant ID and name in JWT token payload
        if user.tenant:
            token['tenant_id'] = str(user.tenant.id)
            token['tenant_name'] = user.tenant.name
        else:
            token['tenant_id'] = None
            token['tenant_name'] = None
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        # Also return tenant details in login JSON response
        if self.user.tenant:
            data['tenant'] = {
                'id': str(self.user.tenant.id),
                'name': self.user.tenant.name
            }
        else:
            data['tenant'] = None
        return data


class TenantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tenant
        fields = '__all__'


class UserSerializer(serializers.ModelSerializer):
    tenant_name = serializers.CharField(source='tenant.name', read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'tenant', 'tenant_name', 'is_staff', 'is_active']


class PlantCodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlantCode
        fields = '__all__'


class DataSourceSerializer(serializers.ModelSerializer):
    ingested_by_name = serializers.CharField(source='ingested_by.username', read_only=True)

    class Meta:
        model = DataSource
        fields = '__all__'


class EmissionRecordSerializer(serializers.ModelSerializer):
    reviewed_by_name = serializers.CharField(source='reviewed_by.username', read_only=True)
    source_type = serializers.CharField(source='data_source.source_type', read_only=True)

    class Meta:
        model = EmissionRecord
        fields = '__all__'


class AuditLogSerializer(serializers.ModelSerializer):
    performed_by_name = serializers.CharField(source='performed_by.username', read_only=True)

    class Meta:
        model = AuditLog
        fields = '__all__'
