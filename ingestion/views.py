import logging
from django.db import transaction
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.parsers import MultiPartParser

from records.models import DataSource, EmissionRecord
from .storage import upload_raw_file
from .parsers.sap_parser import parse_sap_csv
from .parsers.utility_parser import parse_utility_csv
from .parsers.travel_parser import parse_travel_csv

logger = logging.getLogger(__name__)

class BaseIngestView(APIView):
    """
    Base view containing shared logic for multipart file upload,
    Supabase raw file backup, and bulk database persistence.
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser]
    source_type = None  # to be overridden by child views

    def post(self, request, *args, **kwargs):
        tenant = request.user.tenant
        if not tenant:
            return Response(
                {"error": "User is not associated with any tenant. Ingestion rejected."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if 'file' not in request.FILES:
            return Response(
                {"error": "Multipart form-data field 'file' is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        uploaded_file = request.FILES['file']
        filename = uploaded_file.name

        # 1. Upload raw file to Supabase (with local fallback)
        try:
            raw_file_path = upload_raw_file(uploaded_file, tenant.id, self.source_type, filename)
        except Exception as e:
            logger.error(f"Error during raw file upload: {str(e)}")
            return Response(
                {"error": f"Failed to upload/store raw file: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        # 2. Read file text content
        try:
            uploaded_file.seek(0)
            file_content = uploaded_file.read().decode('utf-8', errors='ignore')
        except Exception as e:
            return Response(
                {"error": f"Failed to read upload file text contents: {str(e)}"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 3. Execute specific parser
        try:
            records_to_create, errors = self.parse_content(file_content, tenant)
        except Exception as e:
            logger.exception(f"Unexpected parsing crash on {filename}")
            return Response(
                {"error": f"Parser crash: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        # 4. Save to DB under transaction safety
        try:
            with transaction.atomic():
                # Create DataSource
                datasource = DataSource.objects.create(
                    tenant=tenant,
                    source_type=self.source_type,
                    ingested_by=request.user,
                    raw_file_path=raw_file_path,
                    status='PENDING',
                    row_count=len(records_to_create),
                    error_count=len(errors)
                )

                # Set DataSource FK on all parsed records
                db_records = []
                for record_dict in records_to_create:
                    record_dict['data_source'] = datasource
                    db_records.append(EmissionRecord(**record_dict))

                # Bulk write records
                EmissionRecord.objects.bulk_create(db_records)

            rows_ingested = len(db_records)
            rows_flagged = sum(1 for r in db_records if r.status == 'FLAGGED')
            rows_errored = len(errors)

            return Response({
                "datasource_id": str(datasource.id),
                "rows_ingested": rows_ingested,
                "rows_flagged": rows_flagged,
                "rows_errored": rows_errored,
                "errors": errors
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            logger.error(f"Database write failed for {filename}: {str(e)}")
            return Response(
                {"error": f"Database insertion failed: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def parse_content(self, file_content, tenant):
        raise NotImplementedError("Child view must implement parse_content method.")


class SAPIngestView(BaseIngestView):
    """
    POST /api/ingest/sap/
    Ingests SAP pipe/tab delimited fuel exports.
    """
    source_type = 'SAP'

    def parse_content(self, file_content, tenant):
        return parse_sap_csv(file_content, tenant, self.request.user.id)


class UtilityIngestView(BaseIngestView):
    """
    POST /api/ingest/utility/
    Ingests Utility electricity invoices.
    """
    source_type = 'UTILITY'

    def parse_content(self, file_content, tenant):
        return parse_utility_csv(file_content, tenant, self.request.user.id)


class TravelIngestView(BaseIngestView):
    """
    POST /api/ingest/travel/
    Ingests Travel air/hotel/ground records.
    """
    source_type = 'TRAVEL'

    def parse_content(self, file_content, tenant):
        return parse_travel_csv(file_content, tenant, self.request.user.id)
