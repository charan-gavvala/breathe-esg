import os
from django.core.management.base import BaseCommand
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction

from records.models import Tenant, PlantCode, DataSource, EmissionRecord
from ingestion.parsers.sap_parser import parse_sap_csv
from ingestion.parsers.utility_parser import parse_utility_csv
from ingestion.parsers.travel_parser import parse_travel_csv

User = get_user_model()

class Command(BaseCommand):
    help = "Seeds the database with Acme Corp tenant, analyst user, and parsed emission fixtures."

    def handle(self, *args, **options):
        self.stdout.write(self.style.WARNING("Starting database seeding..."))
        
        try:
            with transaction.atomic():
                # 1. Create or retrieve Tenant
                tenant, tenant_created = Tenant.objects.get_or_create(
                    name="Acme Corp"
                )
                if tenant_created:
                    self.stdout.write(self.style.SUCCESS(f"Created Tenant: '{tenant.name}'"))
                else:
                    self.stdout.write(f"Tenant '{tenant.name}' already exists.")

                # 2. Create or retrieve PlantCodes for the Tenant
                plants = [
                    {"code": "1000", "location_name": "Mumbai Plant"},
                    {"code": "1001", "location_name": "Delhi Warehouse"}
                ]
                for plant_data in plants:
                    plant, p_created = PlantCode.objects.get_or_create(
                        tenant=tenant,
                        code=plant_data["code"],
                        defaults={"location_name": plant_data["location_name"]}
                    )
                    if p_created:
                        self.stdout.write(self.style.SUCCESS(f"Created PlantCode: {plant.code} ({plant.location_name})"))
                    else:
                        self.stdout.write(f"PlantCode {plant.code} already exists.")

                # 3. Create or retrieve User linked to Tenant
                user, user_created = User.objects.get_or_create(
                    username="analyst",
                    defaults={
                        "email": "analyst@acme.com",
                        "tenant": tenant,
                        "is_staff": True
                    }
                )
                if user_created:
                    user.set_password("demo1234")
                    user.save()
                    self.stdout.write(self.style.SUCCESS("Created User: 'analyst' with password 'demo1234'"))
                else:
                    self.stdout.write("User 'analyst' already exists.")

                # Clean up existing data to allow clean re-runs
                DataSource.objects.filter(tenant=tenant).delete()
                self.stdout.write(self.style.WARNING("Cleared existing DataSources and EmissionRecords to prepare fresh seed..."))

                # 4. Load & Ingest SAP export
                sap_file_path = os.path.join(settings.BASE_DIR, 'fixtures', 'sap_export.csv')
                if os.path.exists(sap_file_path):
                    with open(sap_file_path, 'r', encoding='utf-8') as f:
                        sap_content = f.read()
                    
                    records_to_create, errors = parse_sap_csv(sap_content, tenant, user.id)
                    
                    datasource = DataSource.objects.create(
                        tenant=tenant,
                        source_type='SAP',
                        ingested_by=user,
                        raw_file_path=sap_file_path,
                        status='PENDING',
                        row_count=len(records_to_create),
                        error_count=len(errors)
                    )

                    db_records = []
                    for record_dict in records_to_create:
                        record_dict['data_source'] = datasource
                        db_records.append(EmissionRecord(**record_dict))
                    
                    EmissionRecord.objects.bulk_create(db_records)
                    self.stdout.write(self.style.SUCCESS(
                        f"Ingested SAP Export: {len(db_records)} records created, {len(errors)} errors recorded."
                    ))
                else:
                    self.stdout.write(self.style.ERROR(f"SAP fixture not found at: {sap_file_path}"))

                # 5. Load & Ingest Utility export
                utility_file_path = os.path.join(settings.BASE_DIR, 'fixtures', 'utility_export.csv')
                if os.path.exists(utility_file_path):
                    with open(utility_file_path, 'r', encoding='utf-8') as f:
                        utility_content = f.read()

                    records_to_create, errors = parse_utility_csv(utility_content, tenant, user.id)

                    datasource = DataSource.objects.create(
                        tenant=tenant,
                        source_type='UTILITY',
                        ingested_by=user,
                        raw_file_path=utility_file_path,
                        status='PENDING',
                        row_count=len(records_to_create),
                        error_count=len(errors)
                    )

                    db_records = []
                    for record_dict in records_to_create:
                        record_dict['data_source'] = datasource
                        db_records.append(EmissionRecord(**record_dict))

                    EmissionRecord.objects.bulk_create(db_records)
                    self.stdout.write(self.style.SUCCESS(
                        f"Ingested Utility Export: {len(db_records)} records created, {len(errors)} errors recorded."
                    ))
                else:
                    self.stdout.write(self.style.ERROR(f"Utility fixture not found at: {utility_file_path}"))

                # 6. Load & Ingest Travel export
                travel_file_path = os.path.join(settings.BASE_DIR, 'fixtures', 'travel_export.csv')
                if os.path.exists(travel_file_path):
                    with open(travel_file_path, 'r', encoding='utf-8') as f:
                        travel_content = f.read()

                    records_to_create, errors = parse_travel_csv(travel_content, tenant, user.id)

                    datasource = DataSource.objects.create(
                        tenant=tenant,
                        source_type='TRAVEL',
                        ingested_by=user,
                        raw_file_path=travel_file_path,
                        status='PENDING',
                        row_count=len(records_to_create),
                        error_count=len(errors)
                    )

                    db_records = []
                    for record_dict in records_to_create:
                        record_dict['data_source'] = datasource
                        db_records.append(EmissionRecord(**record_dict))

                    EmissionRecord.objects.bulk_create(db_records)
                    self.stdout.write(self.style.SUCCESS(
                        f"Ingested Travel Export: {len(db_records)} records created, {len(errors)} errors recorded."
                    ))
                else:
                    self.stdout.write(self.style.ERROR(f"Travel fixture not found at: {travel_file_path}"))

            self.stdout.write(self.style.SUCCESS("Database seeding completed successfully!"))
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Database seeding failed: {str(e)}"))
