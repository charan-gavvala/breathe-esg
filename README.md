# Breathe ESG — Prototype

## What it does

Breathe ESG is a comprehensive, enterprise-grade greenhouse gas (GHG) emissions data ingestion and reporting platform. The application solves the critical business problem of manual data collection and validation friction by automating the parsing and audit-readiness indexing of carbon activities. It consumes three primary enterprise data streams—Direct Fuel Purchasing (SAP), Municipal Purchased Electricity Billing (Utility), and Value-Chain Business Trips (Travel)—organizing them into standard Scope 1, 2, and 3 classifications. Analysts follow a structured workflow to ingest raw CSV exports, inspect statistical outliers or plant configuration errors in an interactive review ledger, modify details through sliding panels with live factor recalculations, and lock finalized data periods to ensure tamper-proof external compliance reporting.

---

## Architecture

* **Backend**: Django REST Framework (DRF), configured for high-performance multi-tenant querying and deployment on Railway.
* **Database**: Supabase (PostgreSQL), managing relational schemas, unique organization UUIDs, and transactional histories.
* **File Storage**: Supabase Storage, storing raw uploaded flat files to guarantee end-to-end data lineage auditing.
* **Frontend**: React + Vite + Tailwind CSS, compiled and bundled into static files hosted directly by Django using WhiteNoise for highly performant single-container delivery.
* **Authentication**: JSON Web Tokens (JWT) via Django REST Framework SimpleJWT, featuring custom claims decoding and secure in-memory token state containment to protect against XSS leaks.

---

## Local Development Setup

To run the full-stack platform locally, execute the following commands in sequence. Ensure you have Python 3.11+, Node.js 20+, and standard virtual environment tools installed.

### 1. Clone & Set Up Python Environment
```bash
# Clone the repository and navigate to root
cd BreatheESG

# Create a virtual environment
python3 -m venv venv

# Activate the virtual environment
source venv/bin/activate

# Install all backend and parsing dependencies
pip install -r requirements.txt
```

### 2. Configure Local Environment File
Create a `.env` file in the root directory based on the `.env.example` template:
```bash
cp .env.example .env
```
*(By default, the platform will fall back to local SQLite database and mock Supabase storage services if remote Supabase parameters are omitted in the `.env` file).*

### 3. Initialize Django Database & Seeding
```bash
# Execute database schema migrations
python manage.py migrate

# Seed standard plant codes, enterprise tenants, and demo users
python manage.py seed_demo
```

### 4. Compile React Frontend Assets
```bash
# Navigate to the frontend folder
cd frontend

# Install npm packages
npm install

# Compile production assets (outputs directly to django static root)
npm run build

# Return to root directory
cd ..
```

### 5. Launch Local Django Web Daemon
```bash
# Gather and map all compiled static assets
python manage.py collectstatic --noinput

# Launch the Django local development server
python manage.py runserver
```
Visit `http://127.0.0.1:8000/` in your browser. The catch-all router will serve the React login interface directly!

---

## Demo Credentials

* **URL**: [https://breathe-esg-production-c937.up.railway.app](https://breathe-esg-production-c937.up.railway.app)
* **Username**: `analyst`
* **Password**: `demo1234`

---

## Data Ingestion Channels

### SAP Purchasing (Scope 1)
Direct fuel emissions are uploaded using pipe-delimited flat-file CSV exports originating from standard ERP purchase ledger transactions (e.g. `ME2M` or `MB51`). We chose this format because SAP configurations natively generate scheduled CSV extracts, allowing sustainability managers to import transactional quantities (converting internal German `MEINS` units like `L`, `KG`, `M3`, and `TON` to liters at standard fuel density ratios) without configuring complex middleware, SOAP integrations, or direct firewalled database links.

### Utility Invoices (Scope 2)
Indirect power emissions are uploaded using CSV exports downloaded from regional electricity distribution company customer portals (such as BESCOM or MSEDCL). Because portal exports provide structured meter numbers, cycles, active consumption units (where `1 unit = 1 kWh`), and peak loads, using Portal CSV avoids the severe fragility associated with OCR parsing of visual PDF bills, whose layouts shift constantly across municipal grids.

### Corporate Travel Logs (Scope 3)
Indirect travel emissions are ingested via standardized CSV travel registers exported from booking aggregators (like Concur or Navan/TripActions). Because travel logs frequently omit distance metrics for connecting flights or multi-leg journeys, the parsing engine identifies origin and destination airport codes and automatically computes Great-Circle distances using the **Haversine formula** based on standard geographical coordinate lookup maps.

---

## Known Limitations

1. **No Embedded Emission Factor Catalog**: The platform lacks a system-wide, regional database of carbon emission factors (e.g. EPA, CEA, DEFRA). Analysts must input factor scales manually in the edit drawer. See `TRADEOFFS.md` for our factor service design roadmap.
2. **Batch Upload Only**: Integrations are restricted to manual CSV file uploads. The prototype lacks automated scheduler feeds or live Webhook collectors.
3. **No Role-Based Access Control (RBAC)**: Operating permissions are mapped to a single analyst persona. There is no separation of operator data-entry roles from auditor lock execution roles.
4. **Local SQLite File Locking in Multi-Worker Envs**: Local SQLite database configurations do not support concurrent lock requests. Setting up a production PostgreSQL database (via `DATABASE_URL`) is required for multi-analyst environments.
