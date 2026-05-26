import uuid
from django.db import models
from django.contrib.auth.models import AbstractUser

class Tenant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class User(AbstractUser):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.SET_NULL, null=True, blank=True, related_name='users')

    def __str__(self):
        return f"{self.username} ({self.tenant.name if self.tenant else 'No Tenant'})"


class PlantCode(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='plant_codes')
    code = models.CharField(max_length=20)
    location_name = models.CharField(max_length=100)

    class Meta:
        unique_together = ('tenant', 'code')

    def __str__(self):
        return f"{self.code} - {self.location_name} ({self.tenant.name})"


class DataSource(models.Model):
    SOURCE_TYPES = [
        ('SAP', 'SAP'),
        ('UTILITY', 'Utility'),
        ('TRAVEL', 'Travel'),
    ]
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('REVIEWED', 'Reviewed'),
        ('LOCKED', 'Locked'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='data_sources')
    source_type = models.CharField(max_length=10, choices=SOURCE_TYPES)
    ingested_at = models.DateTimeField(auto_now_add=True)
    ingested_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='ingested_sources')
    raw_file_path = models.TextField()
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='PENDING')
    row_count = models.IntegerField(default=0)
    error_count = models.IntegerField(default=0)

    def __str__(self):
        return f"{self.source_type} - {self.ingested_at.strftime('%Y-%m-%d %H:%M:%S')} ({self.tenant.name})"


class EmissionRecord(models.Model):
    SCOPE_CHOICES = [
        (1, 'Scope 1'),
        (2, 'Scope 2'),
        (3, 'Scope 3'),
    ]
    CATEGORY_CHOICES = [
        ('fuel_combustion', 'Fuel Combustion'),
        ('purchased_electricity', 'Purchased Electricity'),
        ('business_travel_air', 'Business Travel Air'),
        ('business_travel_hotel', 'Business Travel Hotel'),
        ('business_travel_ground', 'Business Travel Ground'),
    ]
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('FLAGGED', 'Flagged'),
        ('APPROVED', 'Approved'),
        ('LOCKED', 'Locked'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='emission_records')
    data_source = models.ForeignKey(DataSource, on_delete=models.CASCADE, related_name='records')
    scope = models.IntegerField(choices=SCOPE_CHOICES)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES)
    activity_value = models.DecimalField(max_digits=15, decimal_places=6)
    activity_unit = models.CharField(max_length=20)
    normalized_value = models.DecimalField(max_digits=15, decimal_places=6)
    normalized_unit = models.CharField(max_length=20)
    emission_factor = models.DecimalField(max_digits=15, decimal_places=6, null=True, blank=True)
    co2e_kg = models.DecimalField(max_digits=15, decimal_places=6, null=True, blank=True)
    period_start = models.DateField()
    period_end = models.DateField()
    source_row_id = models.CharField(max_length=100)
    raw_json = models.JSONField()
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='PENDING')
    flag_reason = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviewed_records')
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_edited = models.BooleanField(default=False)
    edit_history = models.JSONField(default=list, blank=True)

    def __str__(self):
        return f"{self.category} - {self.co2e_kg} kg CO2e ({self.tenant.name})"


class AuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name='audit_logs')
    record = models.ForeignKey(EmissionRecord, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    action = models.CharField(max_length=50)
    performed_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name='audit_logs')
    performed_at = models.DateTimeField(auto_now_add=True)
    old_value = models.JSONField(null=True, blank=True)
    new_value = models.JSONField(null=True, blank=True)

    def __str__(self):
        return f"{self.action} on {self.record_id if self.record else 'deleted record'} by {self.performed_by.username} ({self.tenant.name})"
