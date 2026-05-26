# Data Model Specification: Breathe ESG

This document details the database architecture and carbon accounting data design of the Breathe ESG ingestion system. The data model is optimized for high-volume file ingestion, automated normalization, robust multi-tenant security, and append-only financial-grade audit logging.

## Philosophy

The Breathe ESG data model is built on three core pillars:
1. **Source Preservation**: Verbatim original data is preserved in its raw state alongside parsed parameters, making every calculation completely traceable back to the source ingestion file.
2. **Deterministic Processing**: Scopes, categories, and unit normalizations are determined during the parser stage rather than dynamically in views, ensuring predictable aggregates.
3. **Rigid Isolation**: Enforces a strict multi-tenancy layer at the database and object-lookup levels, blocking unauthorized cross-organizational data visibility.

---

## Model Schema Directory

The database consists of six relational models, designed in Django and mapped to PostgreSQL:

| Model Name | Field | Type | Explanation / Purpose |
| :--- | :--- | :--- | :--- |
| **Tenant** | `id` | UUID (PK) | Unique primary key identifying an enterprise organization. |
| | `name` | Varchar(255) | Name of the tenant organization. |
| | `created_at` | DateTime | Timestamp of tenant account registration. |
| **User** | `id` | UUID (PK) | Unique identifier for an authenticated system user. |
| | `tenant` | FK (Tenant) | Cascading link associating the analyst or admin to a single Tenant workspace. |
| | *Django standard fields* | | Standard auth fields (username, email, password, active status, staff flags). |
| **PlantCode** | `id` | UUID (PK) | Unique identifier for a facility plant boundary mapping. |
| | `tenant` | FK (Tenant) | Workspace identifier restricting plant code scope to a single tenant. |
| | `code` | Varchar(20) | Internal plant code identifier from ERP systems (e.g., SAP WERKS codes). |
| | `location_name` | Varchar(100) | Human-readable name of the facility location (e.g., "Bangalore Factory"). |
| **DataSource** | `id` | UUID (PK) | Unique identifier for a tracked raw data ingestion batch. |
| | `tenant` | FK (Tenant) | Scopes this source file container to a single organization workspace. |
| | `source_type` | Choice (SAP, UTILITY, TRAVEL) | Ingestion stream category dictates parsing and calculation behavior. |
| | `ingested_at` | DateTime | Automated timestamp recording when the ingestion file upload took place. |
| | `ingested_by` | FK (User) | Audits which system user uploaded the file. |
| | `raw_file_path` | Text | Path to the storage bucket containing the uploaded verbatim flat file. |
| | `status` | Choice (PENDING, REVIEWED, LOCKED) | Processing status indicating whether its records are audited and locked. |
| | `row_count` | Integer | Total number of data rows successfully processed and written to the database. |
| | `error_count` | Integer | Total number of validation errors encountered during parsing. |
| **EmissionRecord** | `id` | UUID (PK) | The singular, granular record representing a carbon emission activity. |
| | `tenant` | FK (Tenant) | Ensures the record is isolated within the specific tenant workspace. |
| | `data_source` | FK (DataSource) | Link back to the parent file execution batch for end-to-end traceability. |
| | `scope` | Integer (1, 2, 3) | Carbon accounting scope classification under the GHG Protocol. |
| | `category` | Choice | Specific category classification (e.g., Fuel Combustion, Electricity). |
| | `activity_value` | Decimal(15, 6) | The original numerical quantity of resources consumed (as ingested). |
| | `activity_unit` | Varchar(20) | The original unit of measurement recorded in the ingestion source. |
| | `normalized_value` | Decimal(15, 6) | Calculated quantity converted to the standardized SI metric base. |
| | `normalized_unit` | Varchar(20) | Standardized unit used for consistent factor application (L, kWh, km). |
| | `emission_factor` | Decimal(15, 6) | Factor multiplied by normalized value to determine equivalent carbon mass. |
| | `co2e_kg` | Decimal(15, 6) | Total carbon dioxide equivalent output measured in kilograms. |
| | `period_start` | Date | Beginning date of the carbon emissions activity window. |
| | `period_end` | Date | Concluding date of the carbon emissions activity window. |
| | `source_row_id` | Varchar(100) | Traceable row-level key (e.g., combination of trip keys or line keys). |
| | `raw_json` | JSONB | Verbatim copies of all key-value entries inside the original ingested row. |
| | `status` | Choice | Lifecycle indicator: `PENDING`, `FLAGGED`, `APPROVED`, or `LOCKED`. |
| | `flag_reason` | Text | Technical documentation explaining why validation algorithms flagged the row. |
| | `reviewed_by` | FK (User) | Audits the individual analyst who approved or flagged the record. |
| | `reviewed_at` | DateTime | Timestamp when the record status changed from PENDING to APPROVED. |
| | `created_at` | DateTime | Automatically generated creation date. |
| | `updated_at` | DateTime | Automatically updated modification date. |
| | `is_edited` | Boolean | True if an analyst manually overrides values inside the detail edit panel. |
| | `edit_history` | JSONB (Array) | Append-only ledger auditing manual field changes directly on the record. |
| **AuditLog** | `id` | UUID (PK) | Chronological logging record capturing a state-changing transaction. |
| | `tenant` | FK (Tenant) | Scopes transaction visibility to organizational boundaries. |
| | `record` | FK (EmissionRecord) | Link to the targeted emission record (set null on deletion). |
| | `action` | Varchar(50) | State transaction verb: `EDITED`, `APPROVED`, `FLAGGED`, or `LOCKED`. |
| | `performed_by` | FK (User) | Audits which analyst triggered the state change. |
| | `performed_at` | DateTime | Timestamp of transaction execution. |
| | `old_value` | JSONB | Original values before changes occurred. |
| | `new_value` | JSONB | Updated values applied during the transaction. |

---

## Multi-Tenancy Isolation Architecture

To guarantee strict organizational boundaries, the application implements multi-tenant isolation at both the ORM level and the controller view layer:

```mermaid
graph TD
    UserA[Analyst User A] -->|1. Authenticates & Obtains JWT| TokenPair[SimpleJWT Custom Claims]
    TokenPair -->|2. Injects tenant_id into request.user| ViewSet[DRF ViewSet get_queryset]
    ViewSet -->|3. filter(tenant=request.user.tenant)| Database[(Isolated Postgres Tenant A Data)]
    
    UserB[Analyst User B] -->|1. Authenticates & Obtains JWT| TokenPairB[SimpleJWT Custom Claims]
    TokenPairB -->|2. Injects tenant_id| ViewSet
    ViewSet -->|3. filter(tenant=request.user.tenant)| DatabaseB[(Isolated Postgres Tenant B Data)]
```

### 1. Token JWT Integration
When a user authenticates via `/api/auth/login/`, the custom JWT claim generator retrieves the user's `tenant_id` and `tenant_name` and encodes them directly inside the token payload. 

### 2. ViewSet Controller Safeguards
In `records/views.py`, the `get_queryset()` method dynamically restricts queries for non-superusers using active session variables:
```python
def get_queryset(self):
    qs = super().get_queryset()
    if not self.request.user.is_superuser:
        if self.request.user.tenant:
            qs = qs.filter(tenant=self.request.user.tenant)
        else:
            return qs.none()
    return qs
```
Even if a user manually modifies query parameters or attempts to hit `/api/records/<uuid>/` passing a foreign UUID, the query raises a `404 Not Found` response because the queryset is scoped explicitly to the user's tenant context. Cross-tenant access is impossible.

---

## Ingest-Time Scope Assignment Rules

When a raw data file is uploaded, the parser maps each row to a Scope Level under the GHG Protocol rules:

1. **Scope 1 (Direct Emissions)**: Assigned to **SAP** fuel imports. These direct emissions come from combustion sources owned or controlled by the organization (diesel, petrol, heating fuel).
2. **Scope 2 (Indirect Purchased Energy)**: Assigned to **Utility** electricity consumption datasets. This represents indirect greenhouse gas emissions resulting from purchased power generated offsite.
3. **Scope 3 (Indirect Value Chain)**: Assigned to **Travel** data (flights, hotel stays, rental cars). This encompasses travel activities in vehicles owned or operated by third-party carriers.

---

## Source of Truth Architecture

To establish audit readiness, each row is parsed into three distinct database attributes:
* **`raw_json`**: Verbatim original row key-values stored as a Postgres JSONB object. If a dispute arises about manual edits, an auditor can inspect `raw_json` to review the exact unparsed ingestion string.
* **`source_row_id`**: A unique, traceable identifier constructed by joining key fields (e.g., `T-1` for travel logs, `MTR-100-2024-04-04` for utility accounts). It allows duplicate checking and connects records back to specific document rows.
* **`is_edited`**: A Boolean flag that automatically flips to `True` when an analyst overrides values (like adjusting activity value or emission factor) inside the detail edit panel. This alerts auditors to focus on manual modifications.

---

## Unit Normalization and standard SI metrics

We utilize a two-column system for high-integrity calculations:
1. **`activity_unit`**: The raw unit ingested directly from the document (e.g. `GAL`, `miles`, `MWh`). This is displayed to analysts to keep inputs familiar.
2. **`normalized_value`**: The conversion into the standardized SI unit. All downstream carbon intensity calculations and factor applications are executed strictly on this normalized value to prevent conversion issues.

```
Ingestion Unit   --->   Conversion Logic   --->   Normalized Metric Base
------------------------------------------------------------------------
Litres / KG      --->   Diesel Density     --->   Liters (L)
kWh / MWh / GJ   --->   Multiplier Base    --->   Kilowatt-hour (kWh)
KM / Miles       --->   1.60934 Multiplier --->   Kilometers (km)
```

Conversion calculations are isolated inside a central shared module [unit_normalizer.py](file:///Users/charangavvala/Desktop/BreatheESG/ingestion/unit_normalizer.py) using high-precision Decimal math to prevent floating point drift.

---

## Auditing and Forensic Trail Architecture

We divide auditing into two complementary patterns to serve different operational needs:

```mermaid
graph LR
    Sub[Change Event] -->|Append-Only| Hist[edit_history JSONB Array]
    Sub -->|Insert Row| Aud[AuditLog Table]
    
    Hist -->|Internal Record View| UI[Detail Drawer Timeline]
    Aud -->|External Forensics| Admin[Compliance & Reporting Ledger]
```

### 1. Granular Edit History (`edit_history` JSONB Array)
* **What**: An append-only JSON array stored directly inside the `EmissionRecord` database model row.
* **Why**: It is optimized for fast, single-row inspectability. When a user opens the detail drawer in the UI ledger, it fetches the record's `edit_history` array instantly, displaying a localized timeline of who modified what field and when.

### 2. Forensic Transaction Log (`AuditLog` Relational Table)
* **What**: A dedicated SQL table that records every single state change across all records in the tenant space.
* **Why**: Built for cross-record forensics and compliance reporting. It is structured to allow SQL querying, filtering by action type (e.g. `LOCKED`), and tracking bulk operations. It is globally read-only to ensure absolute tamper-proofing.

---

## Structural Tradeoffs & Future Enhancements

With more development time, the following changes would be implemented:
1. **Database Schema Partitioning**: Introduce database-level schemas or partition tables by `tenant_id`. While the current ORM `get_queryset` filter provides application-level security, tenant-specific schemas provide hardware-level assurance, making database corruption and query leaks impossible.
2. **Composite Normalization Constants**: Move conversion rates (like diesel density `0.85 kg/L`) and utility tariffs out of python utility code and into database-stored tables. This would allow administrators to adjust conversion factors dynamically through a settings UI without re-deploying code.
3. **Change-Data-Capture (CDC) Audit Logs**: Replace Django-level audit logging with database-level triggers or CDC tools (such as Debezium). Currently, audit records are written by views. If a developer runs `EmissionRecord.objects.filter(...).update(...)` in a management command, no audit log is created. Database-level triggers guarantee 100% auditing coverage.
