import io
import pandas as pd
from datetime import datetime, date
from decimal import Decimal, InvalidOperation
from django.utils import timezone
from records.models import PlantCode, EmissionRecord

FUEL_KEYWORDS = ["diesel", "benzin", "petrol", "hsd", "lpg", "cng", "furnace", "kerosene"]

MEINS_MAP = {
    'L': ('liters', Decimal('1.0')),
    'KG': ('liters', Decimal('1.190476')),  # approx liquid fuel density (0.84 kg/L) -> 1/0.84 = 1.190476 L
    'M3': ('liters', Decimal('1000.0')),
    'TON': ('liters', Decimal('1190.476')), # 1000 kg / 0.84 = 1190.476 L
    'G': ('liters', Decimal('0.001190476')), # 1 g = 0.001190476 L
}

def parse_sap_csv(file_content, tenant, user_id=None):
    """
    Parses a pipe or tab delimited SAP CSV file content.
    Returns: (records_to_create, errors)
      - records_to_create: list of dicts/EmissionRecord objects ready for bulk create
      - errors: list of dicts with {'row': index, 'reason': message}
    """
    # Detect delimiter: read first line
    sample = file_content[:2000]
    delimiter = '|'
    if '\t' in sample and sample.count('\t') > sample.count('|'):
        delimiter = '\t'

    try:
        df = pd.read_csv(io.StringIO(file_content), sep=delimiter, dtype=str, index_col=False)
    except Exception as e:
        return [], [{'row': 'File Header', 'reason': f"Invalid CSV file format: {str(e)}"}]

    required_columns = {'BUKRS', 'WERKS', 'BLDAT', 'MATNR', 'MAKTX', 'MENGE', 'MEINS', 'NETWR', 'WAERS'}
    missing_cols = required_columns - set(df.columns)
    if missing_cols:
        return [], [{'row': 'Columns check', 'reason': f"Missing columns in CSV file: {list(missing_cols)}"}]

    # Fetch active plant codes for tenant to validate WERKS
    active_plant_codes = set(
        PlantCode.objects.filter(tenant=tenant).values_list('code', flat=True)
    )

    records_to_create = []
    errors = []

    for index, row in df.iterrows():
        row_num = index + 1
        raw_json = {k: (None if pd.isna(v) else v) for k, v in row.to_dict().items()}

        # Extract values
        bukrs = str(row.get('BUKRS', '')).strip()
        werks = str(row.get('WERKS', '')).strip()
        bldat_str = str(row.get('BLDAT', '')).strip()
        matnr = str(row.get('MATNR', '')).strip()
        maktx = str(row.get('MAKTX', '')).strip()
        menge_str = str(row.get('MENGE', '')).strip()
        meins = str(row.get('MEINS', '')).strip().upper()

        # 1. Skip if ST (pieces)
        if meins == 'ST':
            # ST represents pieces, skip this row entirely
            continue

        # 2. Filter rows by MAKTX fuel keywords (case insensitive)
        maktx_lower = maktx.lower()
        if not any(keyword in maktx_lower for keyword in FUEL_KEYWORDS):
            # Non-fuel rows are filtered out (skipped silently)
            continue

        flag_reasons = []
        status = 'PENDING'

        # 3. Parse date (BLDAT is DD.MM.YYYY format)
        record_date = None
        try:
            record_date = datetime.strptime(bldat_str, '%d.%m.%Y').date()
            if record_date.year < 2000:
                flag_reasons.append(f"Date {bldat_str} is before year 2000.")
                status = 'FLAGGED'
            if record_date > date.today():
                flag_reasons.append(f"Date {bldat_str} is in the future.")
                status = 'FLAGGED'
        except Exception:
            flag_reasons.append(f"Date {bldat_str} is unparseable or not in DD.MM.YYYY format.")
            status = 'FLAGGED'
            # If the date is unparseable, use today's date for record structure but flag it
            record_date = date.today()

        # 4. Parse quantity (MENGE)
        activity_value = Decimal('0.000000')
        try:
            if not menge_str or menge_str.lower() in ['nan', 'none', 'null', '']:
                raise ValueError("Quantity is empty")
            # Handle possible comma as decimal separator in SAP exports
            menge_clean = menge_str.replace(',', '.')
            activity_value = Decimal(menge_clean)
            if activity_value <= 0:
                flag_reasons.append(f"Quantity {menge_str} is zero or negative.")
                status = 'FLAGGED'
        except (ValueError, InvalidOperation):
            flag_reasons.append(f"Quantity '{menge_str}' is missing or invalid.")
            status = 'FLAGGED'
            activity_value = Decimal('0.000000')

        # 5. Map units & Normalize
        from ingestion.unit_normalizer import normalize_to_liters
        if meins in ['L', 'KG', 'M3', 'TON', 'G']:
            normalized_unit = 'liters'
            normalized_value = normalize_to_liters(activity_value, meins)
        else:
            normalized_unit = meins
            normalized_value = activity_value
            flag_reasons.append(f"Unit {meins} is unrecognized.")
            status = 'FLAGGED'

        # 6. Verify WERKS in PlantCode table
        if werks not in active_plant_codes:
            flag_reasons.append(f"WERKS '{werks}' not found in PlantCode table.")
            status = 'FLAGGED'

        # Construct raw source row ID
        source_row_id = f"SAP-{bukrs}-{matnr}-{bldat_str}-{index}"

        # Setup EmissionRecord dictionary
        record_data = {
            'tenant': tenant,
            'scope': 1,
            'category': 'fuel_combustion',
            'activity_value': activity_value,
            'activity_unit': meins,
            'normalized_value': normalized_value,
            'normalized_unit': normalized_unit,
            'period_start': record_date,
            'period_end': record_date,
            'source_row_id': source_row_id,
            'raw_json': raw_json,
            'status': status,
            'flag_reason': "; ".join(flag_reasons) if flag_reasons else "",
            'is_edited': False,
            'edit_history': []
        }
        
        records_to_create.append(record_data)

    return records_to_create, errors
