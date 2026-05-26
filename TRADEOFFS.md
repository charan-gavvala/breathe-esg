# Engineering Tradeoffs & Omissions: Breathe ESG

This document details exactly three deliberate technical and product omissions made in the Breathe ESG prototype, including their rationale, architectural impacts, and long-term risk mitigations.

---

## 1. No Embedded Emission Factor Library

### What Was Omitted
We did not embed standard global emission factor libraries (such as IPCC, DEFRA, US EPA eGRID, or India's CEA factors) within the application database or parsing engine. Analysts must manually input the applicable emission factors in the ledger detail panel before approving records.

### Rationale
* **Geographical & Temporal Volatility**: Emission factors are highly dynamic. A purchased electricity grid factor ($kg CO_2e / kWh$) varies significantly by geography (e.g. Karnataka's coal-heavy grid vs. France's nuclear-heavy grid) and changes annually. Hardcoding a static set of DEFRA 2023 factors directly in the python engine would yield incorrect results for US-based clients or future reporting years.
* **Methodological Differences**: Companies use different assessment methodologies (location-based vs. market-based accounting).
* **Scope Definition**: Designing a true multi-tenant factor management service with regional variations, effective dates, and proper authorization is a complex project. For a prototype, focusing on the core ingestion and validation pipeline was prioritized.

### Risk if Left As-Is
* **Data Inconsistency**: Without system-enforced standards, different analysts might input slightly different factors for the same activity category (e.g. one analyst inputs `0.82` for purchased electricity while another uses `0.85`), corrupting corporate aggregate reports.
* **Audit Liability**: Lacking a system-controlled factor catalog makes auditing difficult. Independent auditors must inspect every single record manually rather than validating a central factor catalog.

### Production Solution
Develop a **Factor Library Service** where administrators load authorized factors. Incoming ingestion streams will automatically match and pull the correct factor based on plant location, activity category, and transaction date.

---

## 2. File-Upload Only (No Live API Connectors)

### What Was Omitted
The ingestion channel is strictly limited to flat-file CSV uploads. We did not build live, real-time API integrations or webhooks (e.g., SAP OData feeds, Concur Travel Webhooks, or Utility green-button integrations).

### Rationale
* **System Integration Barriers**: Creating direct connections with SAP ERP or enterprise travel systems requires specialized IT support, setting up secure firewalls, and managing complex authentication flows (such as OAuth 2.0). 
* **Corporate Operational Realities**: During initial client onboarding, corporate sustainability teams typically do not have direct access to automated ERP feeds. Instead, they request CSV extracts from their procurement, facilities, and travel managers. File upload covers 90% of real-world onboarding scenarios and requires zero IT setup.
* **Engineering Focus**: Designing robust, queue-based, real-time streaming workers would divert attention from creating the parsing, validation, and multi-tenant ledger systems.

### Risk if Left As-Is
* **Scalability Bottlenecks**: Manual uploads do not scale as clients grow. An enterprise with 100+ facilities and weekly billing updates would face significant administrative friction preparing and uploading files manually.
* **Data Latency**: Emissions statistics are only refreshed when a user uploads a new file. Real-time monitoring of carbon targets becomes impossible.

### Production Solution
Build a scheduled integration worker using Celery. Clients will configure secure S3 bucket paths or SFTP directories where their ERP systems automatically drop scheduled CSV exports, enabling automated batch processing.

---

## 3. Single User Persona (No Role-Based Access Control)

### What Was Omitted
The application operates on a single authenticated user persona (the "Analyst"). We did not implement Role-Based Access Control (RBAC) separating data entry operators, reviewers, compliance managers, and third-party auditors.

### Rationale
* **UI/UX and Backend Simplicity**: Implementing robust RBAC requires designing multi-state review flows (e.g., "operator drafts, manager approves, auditor locks"), managing complex permissions on every endpoint, and building user-management administration screens.
* **Rapid Prototyping**: For a prototype, verifying the end-to-end flow—from data ingestion to ledger review and final locking—using a single authenticated analyst role provides the fastest way to test system capabilities.

### Risk if Left As-Is
* **Lack of Segregation of Duties**: In a real corporate environment, allowing the same analyst who uploads and edits records to also approve and lock them violates basic internal financial controls. 
* **Accidental Audits**: Any logged-in user can click "Lock" and permanently freeze data across the entire tenant workspace, blocking legitimate corrections before official audits are finalized.

### Production Solution
Define four strict user groups with clear permissions:
1. **Operator**: Uploads files, views records, and enters raw data details. Cannot approve or lock.
2. **Sustainability Manager (Reviewer)**: Approves or flags records, and overrides manual factors.
3. **Internal Auditor**: Executes the bulk lock action after review is complete.
4. **Tenant Admin**: Registers plant codes and manages user accounts.
