# Architectural Design Decisions: Breathe ESG

This document details the engineering and business rationale behind the technical choices made during the development of the Breathe ESG data ingestion engine.

---

## 1. SAP Data Ingestion Channel

### Why Flat-File Pipe-Delimited CSV over SAP IDoc / RFC Protocols
1. **Zero Middleware Overhead**: Integrating with SAP IDoc, SOAP Services, or RFC interfaces directly requires installing specialized middleware (like SAP PI/PO or SAP Datasphere) or configuring complex SAP NetWeaver gateways. A flat-file CSV format can be generated out-of-the-box by any SAP R/3 or S/4HANA ECC configuration without modifying standard database tables.
2. **Enterprise Security & IT Approval**: Direct database connections or real-time RFC gateways typically require rigorous IT security audits and opening private firewall ports. Sustainable accounting business divisions typically obtain export extracts via scheduled batch reports, making file ingestion the fastest path to onboarding.

### Research and Alignment
* **ERP Extracts**: Researched SAP transaction codes like `ME2M` (Purchasing Documents by Material) and `MB51` (Material Document List). Real-world SAP material inventories represent quantities using internal German codes (`MEINS` column) rather than standardized UNECE or ISO codes.
* **German Configuration Defaults**: European instances of SAP default column descriptions to localized German text headers (e.g. `MENGE` for Quantity, `MEINS` for Unit, `NETWR` for Net Value, `BLDAT` for Document Date) and output standard dates in `DD.MM.YYYY` format.
* **Delimiter Choice**: Selected pipe delimiters (`|`) because standard comma or tab delimiters frequently clash with material descriptions that include commas (e.g., "Diesel, High-Speed, Grade 2").

### Product Scope Clarification
* *Query for the Product Manager*: "Do all client plants export in the same German/English header format, or do they maintain custom Z-tables? Is there a central Material Master dictionary we can access to classify fuel materials dynamically?"
* *Why it matters*: Knowing if column formats vary prevents ingestion crashes. Access to a central Material Master is key to preventing non-fuel purchasing items from slipping into Scope 1 direct combustion totals.

---

## 2. Utility Electricity Billing Channels

### Why Portal CSV Exports over PDF Parsing or Utility APIs
1. **PDF Brittleness**: Scraping PDF invoices using regex, visual anchor mapping, or OCR (e.g., Tesseract) is famously fragile. Minor formatting shifts, grid alignment changes, or different local municipal formats immediately break coordinate parsing.
2. **API Scarcity**: While US utilities sometimes expose APIs via Green Button standards, Indian state utilities (such as BESCOM, MSEDCL, or Tata Power) do not offer automated customer consumption APIs. Portal CSV exports represent the highest fidelity, structured data accessible to commercial customers.

### Research and Alignment
* **State Utility Portals**: Researched Indian discom portals. Export logs typically contain active account numbers, meter numbers, billing cycles, active billing units (where `1 unit = 1 kWh`), and sanctioned loads.
* **Scanned Image Hazards**: Many Indian utility PDF exports use scanned image backgrounds rather than editable text layers. Parsing them requires full OCR vision pipelines, which introduces character reading errors (e.g. interpreting `8` as `0`).
* **Non-Calendar Boundaries**: Municipal meter reading runs occur in cycles (typically 28 to 32 days). Invoices rarely align with strict calendar month boundaries (e.g., January 1 to January 31).

### Product Scope Clarification
* *Query for the Product Manager*: "Should the system automatically prorate electricity bills that span across calendar months (e.g. splitting a Jan 15 - Feb 14 bill proportionately between January and February)?"
* *Why it matters*: Prorating based on daily averages is required to build accurate monthly carbon dashboards that correspond to corporate fiscal calendar targets.

---

## 3. Corporate Value-Chain Travel Ingestion

### Why CSV Reporting Exports over Travel Platform APIs
1. **IT Integration Friction**: Connecting directly to travel platform APIs (like Navan/TripActions or Concur API) requires enterprise administrator permissions, single sign-on (SSO) setups, and contract negotiations. Corporate sustainability departments typically act as downstream receivers of travel desk Excel sheets.
2. **Vendor Consolidation**: Large enterprises frequently utilize multiple booking agencies across regional offices (e.g., Concur in North America, local desk services in APAC). Creating a standardized travel ingestion format covers all providers with a single import pathway.

### Research and Alignment
* **Travel Ledger Structures**: Researched Navan reporting schemas and Concur travel extract structures. Flat files often contain incomplete metadata, specifically omitting distances for connecting flights or multi-leg journeys, while keeping airport IATA codes (e.g. `DEL`, `BOM`, `LHR`) intact.
* **Airport Dictionaries**: Built an in-memory dictionary of major worldwide airport latitude and longitude coordinates. When distance is missing, the system utilizes the mathematical **Haversine formula** to calculate great-circle distances:
  $$d = 2R \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta \phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta \lambda}{2}\right)}\right)$$
* **Hotel Metrics**: Hotel stays use "nights spent" as the resource activity level instead of physical distances, requiring a separate emission category mapping.

### Product Scope Clarification
* *Query for the Product Manager*: "How should the platform handle hybrid 'bleisure' trips where employees extend business trips with personal days? Are travel desk files pre-cleared of personal segments?"
* *Why it matters*: Omitting this filter runs the risk of artificially inflating Scope 3 metrics, penalizing the corporation's environmental rating for non-business emissions.

---

## 4. Operational Strategy Discovery: 5 PM Questions

To guide the next engineering milestone, the Product Manager must clarify the following requirements:

1. **How should we handle historical data updates when an emission factor is updated retroactively?**
   * *Why it matters*: If the grid emission factor for a past year (e.g. 2024 electricity) is updated by regulatory bodies in 2026, we must decide whether to automatically recalculate historical records or freeze them to maintain consistency with previously published reports.
2. **What is the exact multi-role workflow required for locking data? Should there be an independent auditor role who is the sole possessor of lock privileges?**
   * *Why it matters*: Security policies dictate that the analyst uploading data should not be authorized to lock it. Clarifying the review-approval-audit roles is required before designing Role-Based Access Control (RBAC).
3. **What is the protocol when an ingestion file contains records that overlap with already locked periods?**
   * *Why it matters*: If a facility locks Q1 and later uploads an SAP file containing delayed Q1 fuel rows, the system must either discard the overlaps, flag them for review, or raise an ingestion exception.
4. **Do we need to support localized greenhouse gases beyond $CO_2$ (e.g. $CH_4$ and $N_2O$)?**
   * *Why it matters*: The GHG Protocol separates gases. Multiplying by a global $CO_2e$ factor is sufficient for prototypes, but regulatory auditing requires tracking $CO_2$, $CH_4$, and $N_2O$ columns separately, utilizing specific Global Warming Potential (GWP) metrics.
5. **Should the platform support automated unit conversion overrides by facility managers?**
   * *Why it matters*: A factory manager in the US might upload utility bills in therms, while a European manager uses cubic meters. If the platform automatically converts all values, we must allow managers to verify and override conversion factors at the individual site level.
