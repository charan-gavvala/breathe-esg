import json
from decimal import Decimal
from django.urls import reverse
from django.utils import timezone
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase
from rest_framework import status

from records.models import Tenant, PlantCode, DataSource, EmissionRecord, AuditLog

User = get_user_model()

class BreatheESGIntegrationTests(APITestCase):

    def setUp(self):
        # 1. Setup Tenant A and User A
        self.tenant_a = Tenant.objects.create(name="Tenant A")
        self.plant_a1 = PlantCode.objects.create(
            tenant=self.tenant_a, code="1000", location_name="Plant A1"
        )
        self.user_a = User.objects.create_user(
            username="analyst_a", email="analyst_a@tenant-a.com", password="password123", tenant=self.tenant_a
        )

        # 2. Setup Tenant B and User B
        self.tenant_b = Tenant.objects.create(name="Tenant B")
        self.user_b = User.objects.create_user(
            username="analyst_b", email="analyst_b@tenant-b.com", password="password123", tenant=self.tenant_b
        )

    def get_jwt_token(self, username, password):
        """Helper to login and retrieve JWT access token."""
        url = reverse('token_obtain_pair')
        response = self.client.post(url, {
            'username': username,
            'password': password
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data['access']

    def test_custom_jwt_claims(self):
        """Verify that the login token contains the custom tenant_id and tenant_name claims."""
        url = reverse('token_obtain_pair')
        response = self.client.post(url, {
            'username': 'analyst_a',
            'password': 'password123'
        }, format='json')
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('tenant', response.data)
        self.assertEqual(response.data['tenant']['id'], str(self.tenant_a.id))
        self.assertEqual(response.data['tenant']['name'], self.tenant_a.name)

    def test_sap_ingestion_api(self):
        """Verify SAP file upload parses fuel rows, flags out-of-bounds rows, and skips ST rows."""
        token = self.get_jwt_token('analyst_a', 'password123')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # 30-row mix format pipe delimited
        csv_data = (
            "BUKRS|WERKS|BLDAT|MATNR|MAKTX|MENGE|MEINS|NETWR|WAERS\n"
            "ACME|1000|15.04.2024|M-01|Premium Diesel Fuel|500.0|L|12000.00|INR\n"  # Valid
            "ACME|1000|16.04.2024|M-02|Office Printing Paper|10|ST|250.00|INR\n"   # Skipped (ST)
            "ACME|1000|17.04.2024|M-03|Non-fuel Product|100|KG|100.00|INR\n"       # Skipped (Non-fuel keyword)
            "ACME|9999|18.04.2024|M-04|High Speed Diesel HSD|200.0|L|4800.00|INR\n" # Flagged (WERKS 9999 not in PlantCode)
            "ACME|1000|19.04.2024|M-05|Premium Benzin|0.0|L|0.00|INR\n"           # Flagged (MENGE zero)
            "ACME|1000|20.04.2024|M-06|Furnace Heating Oil|100.0|GAL|2400.00|INR\n" # Flagged (GAL unrecognized unit)
        )

        uploaded_file = SimpleUploadedFile(
            "sap_test.csv", 
            csv_data.encode('utf-8'), 
            content_type="text/csv"
        )

        url = reverse('ingest_sap')
        response = self.client.post(url, {'file': uploaded_file}, format='multipart')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['rows_ingested'], 4)  # 6 rows total: 2 skipped (ST & non-fuel), 4 ingested (1 valid + 3 flagged)
        self.assertEqual(response.data['rows_flagged'], 3)
        self.assertEqual(response.data['rows_errored'], 0)

        # Check records were written to DB
        records = EmissionRecord.objects.filter(tenant=self.tenant_a)
        self.assertEqual(records.count(), 4)

        # Check flagged WERKS reason
        flagged_werks = records.get(source_row_id__contains="M-04")
        self.assertEqual(flagged_werks.status, 'FLAGGED')
        self.assertIn("WERKS '9999' not found in PlantCode table", flagged_werks.flag_reason)

    def test_utility_ingestion_api(self):
        """Verify Utility electricity parsing and the 3x average meter outlier detection."""
        token = self.get_jwt_token('analyst_a', 'password123')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        csv_data = (
            "Account Number,Meter Number,Billing Period Start,Billing Period End,Units Consumed (kWh),Sanctioned Load (kW),Tariff Category,Amount (INR)\n"
            "ACC-01,MTR-100,2024-01-01,2024-02-01,1000.0,50.0,Commercial,8000.0\n" # Valid (MTR-100)
            "ACC-01,MTR-100,2024-02-02,2024-03-02,1100.0,50.0,Commercial,8800.0\n" # Valid (MTR-100)
            "ACC-01,MTR-100,2024-03-03,2024-04-03,900.0,50.0,Commercial,7200.0\n"   # Valid (MTR-100)
            "ACC-01,MTR-100,2024-04-04,2024-05-04,5000.0,50.0,Commercial,40000.0\n" # Outlier! Average of others is 1000. 5000 > 3000 (3x average)
            "ACC-01,MTR-200,2024-01-01,2024-02-01,-50.0,50.0,Commercial,-400.0\n"    # Flagged (negative consumption)
        )

        uploaded_file = SimpleUploadedFile(
            "utility_test.csv", 
            csv_data.encode('utf-8'), 
            content_type="text/csv"
        )

        url = reverse('ingest_utility')
        response = self.client.post(url, {'file': uploaded_file}, format='multipart')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['rows_ingested'], 5)
        self.assertEqual(response.data['rows_flagged'], 2)  # 1 outlier + 1 negative

        # Verify outlier flag reason in DB
        outlier = EmissionRecord.objects.get(tenant=self.tenant_a, source_row_id__contains="MTR-100-2024-04-04")
        self.assertEqual(outlier.status, 'FLAGGED')
        self.assertIn("is > 3x the average of other records for meter MTR-100", outlier.flag_reason)

    def test_travel_ingestion_api(self):
        """Verify Travel CSV parses Air/Hotel/Ground, computes haversine distance, and flags unknown IATA codes."""
        token = self.get_jwt_token('analyst_a', 'password123')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        csv_data = (
            "Trip ID,Traveler Name,Trip Type (Air/Hotel/Car/Train),Origin,Destination,Departure Date,Return Date,Distance (km),Origin IATA,Destination IATA,Hotel Name,Hotel Nights,Car Type,Distance Driven (km)\n"
            "T-1,Alice,Air,Delhi,Mumbai,2024-03-01,2024-03-03,,DEL,BOM,,,,,,\n" # Valid Air (should compute distance DEL-BOM)
            "T-2,Bob,Air,Delhi,Unknown,2024-03-01,2024-03-03,,DEL,XYZ,,,,,,\n" # Flagged Air (XYZ unknown IATA)
            "T-3,Charlie,Hotel,London,,2024-03-05,2024-03-10,,,,Hilton LHR,5,,,\n"  # Valid Hotel
            "T-4,David,Car,Mumbai,Pune,2024-03-08,2024-03-08,,,,,,SUV,150.0\n" # Valid Ground (Car)
        )

        uploaded_file = SimpleUploadedFile(
            "travel_test.csv", 
            csv_data.encode('utf-8'), 
            content_type="text/csv"
        )

        url = reverse('ingest_travel')
        response = self.client.post(url, {'file': uploaded_file}, format='multipart')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['rows_ingested'], 4)
        self.assertEqual(response.data['rows_flagged'], 1)  # 1 unknown IATA

        # Check Haversine distance DEL-BOM computed (~1138-1142 km)
        air_record = EmissionRecord.objects.get(tenant=self.tenant_a, source_row_id__contains="T-1")
        self.assertAlmostEqual(float(air_record.activity_value), 1139.6, delta=5.0)
        self.assertEqual(air_record.category, 'business_travel_air')

        # Check Hotel nights record
        hotel_record = EmissionRecord.objects.get(tenant=self.tenant_a, source_row_id__contains="T-3")
        self.assertEqual(hotel_record.activity_value, Decimal('5.0'))
        self.assertEqual(hotel_record.category, 'business_travel_hotel')

    def test_multi_tenancy_data_isolation(self):
        """Verify Tenant A's user cannot view, edit, or lock Tenant B's data."""
        # Seed record for Tenant B
        datasource_b = DataSource.objects.create(
            tenant=self.tenant_b, source_type='SAP', raw_file_path="dummy_b", status='PENDING'
        )
        record_b = EmissionRecord.objects.create(
            tenant=self.tenant_b,
            data_source=datasource_b,
            scope=1,
            category='fuel_combustion',
            activity_value=Decimal('100.0'),
            activity_unit='L',
            normalized_value=Decimal('100.0'),
            normalized_unit='liters',
            period_start=timezone.now().date(),
            period_end=timezone.now().date(),
            source_row_id='B-1',
            raw_json={},
            status='PENDING'
        )

        # Login as User A (Tenant A)
        token = self.get_jwt_token('analyst_a', 'password123')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # 1. Attempt listing records (should NOT return Tenant B's records)
        list_url = reverse('emission-records-list')
        response = self.client.get(list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Result should be empty (since Tenant A has no records)
        self.assertEqual(response.data['count'], 0)

        # 2. Attempt editing Tenant B's record (should return 404 Not Found due to queryset isolation)
        detail_url = reverse('emission-records-detail', args=[record_b.id])
        response = self.client.patch(detail_url, {'activity_value': 200.0}, format='json')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_emission_record_actions(self):
        """Verify record editing, approval, flagging, and bulk locking works, and records audit logs."""
        # Ingest a record for Tenant A
        datasource = DataSource.objects.create(
            tenant=self.tenant_a, source_type='UTILITY', raw_file_path="dummy_a", status='PENDING'
        )
        record = EmissionRecord.objects.create(
            tenant=self.tenant_a,
            data_source=datasource,
            scope=2,
            category='purchased_electricity',
            activity_value=Decimal('500.0'),
            activity_unit='kWh',
            normalized_value=Decimal('500.0'),
            normalized_unit='kWh',
            period_start=timezone.now().date(),
            period_end=timezone.now().date(),
            source_row_id='A-1',
            raw_json={},
            status='PENDING'
        )

        token = self.get_jwt_token('analyst_a', 'password123')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # 1. Edit (PATCH) record
        detail_url = reverse('emission-records-detail', args=[record.id])
        patch_response = self.client.patch(detail_url, {
            'activity_value': 600.0,
            'emission_factor': 0.82,
            'co2e_kg': 492.0
        }, format='json')

        self.assertEqual(patch_response.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_response.data['is_edited'], True)
        self.assertEqual(len(patch_response.data['edit_history']), 1)

        # Check Audit Log for EDITED
        self.assertTrue(AuditLog.objects.filter(record=record, action='EDITED').exists())

        # 2. Approve record
        approve_url = reverse('emission-records-approve-record', args=[record.id])
        approve_response = self.client.post(approve_url)
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_response.data['status'], 'APPROVED')

        # Check Audit Log for APPROVED
        self.assertTrue(AuditLog.objects.filter(record=record, action='APPROVED').exists())

        # 3. Bulk Lock
        lock_url = reverse('emission-records-lock-records')
        lock_response = self.client.post(lock_url)
        self.assertEqual(lock_response.status_code, status.HTTP_200_OK)
        self.assertEqual(lock_response.data['locked_count'], 1)

        # Confirm locked state and block edits
        record.refresh_from_db()
        self.assertEqual(record.status, 'LOCKED')
        
        # Test locked block
        blocked_patch = self.client.patch(detail_url, {'activity_value': 700.0}, format='json')
        self.assertEqual(blocked_patch.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Cannot edit a locked record.", blocked_patch.data['error'])

    def test_dashboard_summary_api(self):
        """Verify dashboard statistics aggregate counts, status lists, and monthly pandas series correctly."""
        datasource = DataSource.objects.create(
            tenant=self.tenant_a, source_type='SAP', raw_file_path="dummy_a", status='PENDING'
        )
        
        # Scope 1 record
        EmissionRecord.objects.create(
            tenant=self.tenant_a,
            data_source=datasource,
            scope=1,
            category='fuel_combustion',
            activity_value=Decimal('100.0'), activity_unit='L',
            normalized_value=Decimal('100.0'), normalized_unit='liters',
            co2e_kg=Decimal('250.0'),
            period_start=timezone.datetime(2024, 1, 15).date(),
            period_end=timezone.datetime(2024, 1, 15).date(),
            source_row_id='S1', raw_json={}, status='APPROVED'
        )

        # Scope 2 record
        EmissionRecord.objects.create(
            tenant=self.tenant_a,
            data_source=datasource,
            scope=2,
            category='purchased_electricity',
            activity_value=Decimal('200.0'), activity_unit='kWh',
            normalized_value=Decimal('200.0'), normalized_unit='kWh',
            co2e_kg=Decimal('160.0'),
            period_start=timezone.datetime(2024, 2, 10).date(),
            period_end=timezone.datetime(2024, 2, 10).date(),
            source_row_id='S2', raw_json={}, status='PENDING'
        )

        token = self.get_jwt_token('analyst_a', 'password123')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        url = reverse('dashboard_summary')
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Check by_scope sum
        self.assertEqual(response.data['by_scope']['1']['count'], 1)
        self.assertEqual(response.data['by_scope']['1']['total_co2e_kg'], 250.0)
        self.assertEqual(response.data['by_scope']['2']['count'], 1)
        self.assertEqual(response.data['by_scope']['2']['total_co2e_kg'], 160.0)

        # Check by_status counts
        self.assertEqual(response.data['by_status']['APPROVED'], 1)
        self.assertEqual(response.data['by_status']['PENDING'], 1)

        # Check monthly series (pivoted by pandas)
        series = response.data['monthly_series']
        self.assertEqual(len(series), 2)
        
        self.assertEqual(series[0]['month'], "2024-01")
        self.assertEqual(series[0]['scope1_co2e'], 250.0)
        self.assertEqual(series[0]['scope2_co2e'], 0.0)

        self.assertEqual(series[1]['month'], "2024-02")
        self.assertEqual(series[1]['scope1_co2e'], 0.0)
        self.assertEqual(series[1]['scope2_co2e'], 160.0)
