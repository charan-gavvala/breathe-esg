import io
import pandas as pd
from datetime import datetime, date
from decimal import Decimal, InvalidOperation
from django.utils import timezone
from records.models import EmissionRecord

def parse_utility_csv(file_content, tenant, user_id=None):
    """
    Parses a Utility CSV file.
    Returns: (records_to_create, errors)
    """
    try:
        df = pd.read_csv(io.StringIO(file_content), dtype=str, index_col=False)
    except Exception as e:
        return [], [{'row': 'File Header', 'reason': f"Invalid CSV file format: {str(e)}"}]

    required_columns = {
        'Account Number', 'Meter Number', 'Billing Period Start', 
        'Billing Period End', 'Units Consumed (kWh)', 'Sanctioned Load (kW)', 
        'Tariff Category', 'Amount (INR)'
    }
    missing_cols = required_columns - set(df.columns)
    if missing_cols:
        return [], [{'row': 'Columns check', 'reason': f"Missing columns in CSV file: {list(missing_cols)}"}]

    records_to_create = []
    errors = []

    # First pass: parse basic values to calculate meter-level averages for the 3x outlier flag
    valid_consumptions = []  # list of tuples (index, meter_number, consumption_float)
    
    # Simple helper to try parsing dates in multiple formats
    def parse_date(date_str):
        for fmt in ('%Y-%m-%d', '%d-%m-%Y', '%d/%m/%Y', '%m/%d/%Y', '%d-%b-%y', '%d-%b-%Y'):
            try:
                return datetime.strptime(date_str, fmt).date()
            except ValueError:
                continue
        raise ValueError(f"Unparseable date: {date_str}")

    for index, row in df.iterrows():
        meter_num = str(row.get('Meter Number', '')).strip()
        units_str = str(row.get('Units Consumed (kWh)', '')).strip()
        try:
            if units_str and units_str.lower() not in ['nan', 'none', 'null', '']:
                units_clean = units_str.replace(',', '')
                val = float(units_clean)
                valid_consumptions.append((index, meter_num, val))
        except ValueError:
            pass

    # Create a lookup for "other records" average per meter number
    # For a row 'i' with meter 'M', other consumptions are those in valid_consumptions with index != 'i' and meter == 'M'
    def get_other_average_and_count(row_idx, meter_num):
        others = [val for idx, met, val in valid_consumptions if met == meter_num and idx != row_idx]
        if not others:
            return 0.0, 0
        return sum(others) / len(others), len(others)

    for index, row in df.iterrows():
        row_num = index + 1
        raw_json = {k: (None if pd.isna(v) else v) for k, v in row.to_dict().items()}

        # Extract fields
        account_num = str(row.get('Account Number', '')).strip()
        meter_num = str(row.get('Meter Number', '')).strip()
        period_start_str = str(row.get('Billing Period Start', '')).strip()
        period_end_str = str(row.get('Billing Period End', '')).strip()
        units_str = str(row.get('Units Consumed (kWh)', '')).strip()

        flag_reasons = []
        status = 'PENDING'

        # 1. Parse start and end dates
        start_date = None
        end_date = None
        
        try:
            start_date = parse_date(period_start_str)
            if start_date.year < 2000:
                flag_reasons.append(f"Start date {period_start_str} is before year 2000.")
                status = 'FLAGGED'
            if start_date > date.today():
                flag_reasons.append(f"Start date {period_start_str} is in the future.")
                status = 'FLAGGED'
        except Exception:
            flag_reasons.append(f"Billing Period Start '{period_start_str}' is unparseable.")
            status = 'FLAGGED'
            start_date = date.today()

        try:
            end_date = parse_date(period_end_str)
            if end_date.year < 2000:
                flag_reasons.append(f"End date {period_end_str} is before year 2000.")
                status = 'FLAGGED'
            if end_date > date.today():
                flag_reasons.append(f"End date {period_end_str} is in the future.")
                status = 'FLAGGED'
        except Exception:
            flag_reasons.append(f"Billing Period End '{period_end_str}' is unparseable.")
            status = 'FLAGGED'
            end_date = date.today()

        # Check if period_end is before period_start
        if start_date and end_date and end_date < start_date:
            flag_reasons.append(f"Billing Period End ({period_end_str}) is before Billing Period Start ({period_start_str}).")
            status = 'FLAGGED'

        # 2. Parse quantity (Units Consumed)
        activity_value = Decimal('0.000000')
        try:
            if not units_str or units_str.lower() not in ['nan', 'none', 'null', '']:
                units_clean = units_str.replace(',', '')
                activity_value = Decimal(units_clean)
                if activity_value <= 0:
                    flag_reasons.append(f"Units Consumed {units_str} is zero or negative.")
                    status = 'FLAGGED'
            else:
                flag_reasons.append("Units Consumed is empty.")
                status = 'FLAGGED'
        except (ValueError, InvalidOperation):
            flag_reasons.append(f"Units Consumed '{units_str}' is invalid.")
            status = 'FLAGGED'
            activity_value = Decimal('0.000000')

        # 3. Check 3x average outlier rule for the same Meter Number in this upload
        if activity_value > 0:
            avg_others, count_others = get_other_average_and_count(index, meter_num)
            if count_others > 0:
                threshold = 3 * avg_others
                if float(activity_value) > threshold:
                    flag_reasons.append(
                        f"Units Consumed ({activity_value}) is > 3x the average of other records for meter {meter_num} in this upload (avg = {avg_others:.2f})."
                    )
                    status = 'FLAGGED'

        source_row_id = f"UTIL-{account_num}-{meter_num}-{period_start_str}"

        from ingestion.unit_normalizer import normalize_to_kwh
        normalized_value = normalize_to_kwh(activity_value, 'kWh')

        record_data = {
            'tenant': tenant,
            'scope': 2,
            'category': 'purchased_electricity',
            'activity_value': activity_value,
            'activity_unit': 'kWh',
            'normalized_value': normalized_value,
            'normalized_unit': 'kWh',
            'period_start': start_date,
            'period_end': end_date,
            'source_row_id': source_row_id,
            'raw_json': raw_json,
            'status': status,
            'flag_reason': "; ".join(flag_reasons) if flag_reasons else "",
            'is_edited': False,
            'edit_history': []
        }

        records_to_create.append(record_data)

    return records_to_create, errors
