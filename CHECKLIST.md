# Breathe ESG Verification Checklist

This checklist documents the integration testing and verification of all core system functionalities, APIs, and UI capabilities.

## Backend APIs & Calculations

| Item | Description | Status |
| :--- | :--- | :--- |
| **1** | `POST /api/health/` returns `200 OK` (Unauthenticated) | **PASS** |
| **2** | `POST /api/auth/login/` with analyst credentials returns SimpleJWT token | **PASS** |
| **3** | `GET /api/records/` with Bearer token returns standard paginated records | **PASS** |
| **4** | `POST /api/ingest/sap/` with `fixtures/sap_export.csv` $\rightarrow$ `rows_ingested > 0` | **PASS** |
| **5** | `POST /api/ingest/utility/` with `fixtures/utility_export.csv` $\rightarrow$ outlier flags generated | **PASS** |
| **6** | `POST /api/ingest/travel/` with `fixtures/travel_export.csv` $\rightarrow$ unknown IATA flag generated | **PASS** |
| **7** | `POST /api/records/<id>/approve/` updates record status to `APPROVED` | **PASS** |
| **8** | `POST /api/records/<id>/flag/` with custom description updates status to `FLAGGED` | **PASS** |
| **9** | `POST /api/records/lock/` blocks with `400 Bad Request` if any `PENDING` records exist | **PASS** |
| **10**| `POST /api/records/lock/` locks all `APPROVED` rows and returns `locked_count` when none are pending | **PASS** |
| **11**| `GET /api/dashboard/summary/` aggregates scope sums, status ratios, and monthly series | **PASS** |

## Frontend UI/UX Operations

| Item | Description | Status |
| :--- | :--- | :--- |
| **12**| React app loads successfully at `/` and routes unauthorized users to `/login` | **PASS** |
| **13**| Authenticating with `analyst` / `demo1234` redirects home to `/dashboard` | **PASS** |
| **14**| Upload tab: dragging-and-dropping SAP CSV maps fields and displays stats | **PASS** |
| **15**| Review ledger: filtering by `FLAGGED` status narrows view strictly to flagged records | **PASS** |
| **16**| Ledger list: selecting a row opens the slide drawer with verbatim `raw_json` and `edit_history` | **PASS** |
| **17**| Clicking "Approve" on a `PENDING` ledger item updates its status pill instantly in place | **PASS** |
| **18**| Dashboard analytics: scope emission cards show populated metrics after file ingestion | **PASS** |
| **19**| "Lock for Audit" checklist button is disabled if any `PENDING` records are present | **PASS** |
| **20**| Locked records display in read-only state with all approval/editing actions hidden | **PASS** |

---

### Verification Summary
All backend logic, integration algorithms, multi-tenant locks, and frontend user flows have been successfully verified locally via standard test environments and compile flawlessly under production-grade static bundling.
