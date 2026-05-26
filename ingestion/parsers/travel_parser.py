import io
import math
import pandas as pd
from datetime import datetime, date
from decimal import Decimal, InvalidOperation
from django.utils import timezone
from records.models import EmissionRecord

AIRPORT_COORDS = {
    'DEL': (28.5665, 77.1031),
    'BOM': (19.0896, 72.8656),
    'BLR': (13.1986, 77.7066),
    'HYD': (17.2403, 78.4294),
    'MAA': (12.9941, 80.1709),
    'CCU': (22.6547, 88.4467),
    'DXB': (25.2532, 55.3657),
    'LHR': (51.4775, -0.4614),
    'JFK': (40.6413, -73.7781),
    'SIN': (1.3644, 103.9915),
    'CDG': (49.0097, 2.5479),
    'FRA': (50.0379, 8.5622),
    'NRT': (35.7720, 140.3929),
    'SYD': (-33.9399, 151.1753),
    'DFW': (32.8998, -97.0403),
    'ORD': (41.9742, -87.9073),
    'LAX': (33.9425, -118.4081),
    'MIA': (25.7959, -80.2870),
    'AMS': (52.3105, 4.7683),
    'ZRH': (47.4647, 8.5492)
}

def haversine(lat1, lon1, lat2, lon2):
    """
    Computes the great-circle distance between two points in kilometers.
    """
    R = 6371.0  # Earth's radius in km
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = math.sin(delta_phi / 2.0)**2 + \
        math.cos(phi1) * math.cos(phi2) * \
        math.sin(delta_lambda / 2.0)**2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c

def parse_travel_csv(file_content, tenant, user_id=None):
    """
    Parses a Travel CSV file containing Air, Hotel, Ground (Car/Train) travel data.
    Returns: (records_to_create, errors)
    """
    try:
        df = pd.read_csv(io.StringIO(file_content), dtype=str, index_col=False)
    except Exception as e:
        return [], [{'row': 'File Header', 'reason': f"Invalid CSV file format: {str(e)}"}]

    required_columns = {
        'Trip ID', 'Traveler Name', 'Trip Type (Air/Hotel/Car/Train)', 'Origin', 'Destination',
        'Departure Date', 'Return Date', 'Distance (km)', 'Origin IATA', 'Destination IATA',
        'Hotel Name', 'Hotel Nights', 'Car Type', 'Distance Driven (km)'
    }
    missing_cols = required_columns - set(df.columns)
    if missing_cols:
        return [], [{'row': 'Columns check', 'reason': f"Missing columns in CSV file: {list(missing_cols)}"}]

    records_to_create = []
    errors = []

    def parse_date(date_str):
        for fmt in ('%Y-%m-%d', '%d-%m-%Y', '%d/%m/%Y', '%m/%d/%Y', '%d-%b-%y', '%d-%b-%Y'):
            try:
                return datetime.strptime(date_str, fmt).date()
            except ValueError:
                continue
        raise ValueError(f"Unparseable date: {date_str}")

    for idx, (index, row) in enumerate(df.iterrows()):
        row_num = idx + 1
        raw_json = {k: (None if pd.isna(v) else v) for k, v in row.to_dict().items()}

        # Extract values
        trip_id = str(row.get('Trip ID', '')).strip()
        trip_type = str(row.get('Trip Type (Air/Hotel/Car/Train)', '')).strip()
        origin_iata = str(row.get('Origin IATA', '')).strip().upper()
        destination_iata = str(row.get('Destination IATA', '')).strip().upper()
        departure_date_str = str(row.get('Departure Date', '')).strip()
        return_date_str = str(row.get('Return Date', '')).strip()
        
        distance_str = str(row.get('Distance (km)', '')).strip()
        hotel_nights_str = str(row.get('Hotel Nights', '')).strip()
        distance_driven_str = str(row.get('Distance Driven (km)', '')).strip()

        flag_reasons = []
        status = 'PENDING'

        # 1. Parse dates (Departure and Return)
        dep_date = None
        ret_date = None
        
        try:
            dep_date = parse_date(departure_date_str)
            if dep_date.year < 2000:
                flag_reasons.append(f"Departure Date {departure_date_str} is before year 2000.")
                status = 'FLAGGED'
            if dep_date > date.today():
                flag_reasons.append(f"Departure Date {departure_date_str} is in the future.")
                status = 'FLAGGED'
        except Exception:
            flag_reasons.append(f"Departure Date '{departure_date_str}' is unparseable.")
            status = 'FLAGGED'
            dep_date = date.today()

        try:
            ret_date = parse_date(return_date_str)
            if ret_date.year < 2000:
                flag_reasons.append(f"Return Date {return_date_str} is before year 2000.")
                status = 'FLAGGED'
            if ret_date > date.today():
                flag_reasons.append(f"Return Date {return_date_str} is in the future.")
                status = 'FLAGGED'
        except Exception:
            # We don't strictly require Return Date for single day trips, but try to parse if present
            if return_date_str and return_date_str.lower() not in ['nan', 'none', 'null', '']:
                flag_reasons.append(f"Return Date '{return_date_str}' is unparseable.")
                status = 'FLAGGED'
            ret_date = dep_date

        if dep_date and ret_date and ret_date < dep_date:
            flag_reasons.append(f"Return Date ({return_date_str}) is before Departure Date ({departure_date_str}).")
            status = 'FLAGGED'

        # 2. Determine trip categories, units, and values
        category = ""
        activity_value = Decimal('0.000000')
        activity_unit = ""
        normalized_value = Decimal('0.000000')
        normalized_unit = ""

        trip_type_lower = trip_type.lower()
        if "air" in trip_type_lower:
            category = "business_travel_air"
            activity_unit = "km"
            normalized_unit = "km"
            
            # Check if Distance is provided
            has_valid_distance = False
            try:
                if distance_str and distance_str.lower() not in ['nan', 'none', 'null', '']:
                    activity_value = Decimal(distance_str.replace(',', ''))
                    if activity_value <= 0:
                        flag_reasons.append(f"Air Distance {distance_str} is zero or negative.")
                        status = 'FLAGGED'
                    has_valid_distance = True
            except (ValueError, InvalidOperation):
                pass
                
            if not has_valid_distance:
                # Compute great-circle distance from IATA codes
                if not origin_iata or not destination_iata:
                    flag_reasons.append("IATA codes missing for great-circle air distance computation.")
                    status = 'FLAGGED'
                elif origin_iata not in AIRPORT_COORDS or destination_iata not in AIRPORT_COORDS:
                    flag_reasons.append(
                        f"IATA codes {origin_iata}->{destination_iata} not found in airport dictionary."
                    )
                    status = 'FLAGGED'
                    # Flag if IATA not in dict
                else:
                    try:
                        lat1, lon1 = AIRPORT_COORDS[origin_iata]
                        lat2, lon2 = AIRPORT_COORDS[destination_iata]
                        computed_dist = haversine(lat1, lon1, lat2, lon2)
                        activity_value = Decimal(f"{computed_dist:.6f}")
                    except Exception as e:
                        flag_reasons.append(f"Failed to compute air distance: {str(e)}")
                        status = 'FLAGGED'
            
            normalized_value = activity_value

        elif "hotel" in trip_type_lower:
            category = "business_travel_hotel"
            activity_unit = "nights"
            normalized_unit = "nights"
            
            try:
                if hotel_nights_str and hotel_nights_str.lower() not in ['nan', 'none', 'null', '']:
                    activity_value = Decimal(hotel_nights_str.replace(',', ''))
                    if activity_value <= 0:
                        flag_reasons.append(f"Hotel nights {hotel_nights_str} is zero or negative.")
                        status = 'FLAGGED'
                else:
                    flag_reasons.append("Hotel nights is empty.")
                    status = 'FLAGGED'
            except (ValueError, InvalidOperation):
                flag_reasons.append(f"Hotel nights '{hotel_nights_str}' is invalid.")
                status = 'FLAGGED'
                
            normalized_value = activity_value

        elif "car" in trip_type_lower or "train" in trip_type_lower or "ground" in trip_type_lower:
            category = "business_travel_ground"
            activity_unit = "km"
            normalized_unit = "km"
            
            try:
                if distance_driven_str and distance_driven_str.lower() not in ['nan', 'none', 'null', '']:
                    activity_value = Decimal(distance_driven_str.replace(',', ''))
                    if activity_value <= 0:
                        flag_reasons.append(f"Distance driven {distance_driven_str} is zero or negative.")
                        status = 'FLAGGED'
                else:
                    flag_reasons.append("Distance driven is empty.")
                    status = 'FLAGGED'
            except (ValueError, InvalidOperation):
                flag_reasons.append(f"Distance driven '{distance_driven_str}' is invalid.")
                status = 'FLAGGED'
                
            normalized_value = activity_value
            
        else:
            # Fallback for generic travel types (treat as ground)
            category = "business_travel_ground"
            activity_unit = "km"
            normalized_unit = "km"
            flag_reasons.append(f"Trip type '{trip_type}' is unrecognized. Defaulted to ground.")
            status = 'FLAGGED'

        source_row_id = f"TRAVEL-{trip_id}-{trip_type}"

        from ingestion.unit_normalizer import normalize_to_km
        if category in ('business_travel_air', 'business_travel_ground'):
            normalized_value = normalize_to_km(activity_value, activity_unit)
        else:
            normalized_value = activity_value

        record_data = {
            'tenant': tenant,
            'scope': 3,
            'category': category,
            'activity_value': activity_value,
            'activity_unit': activity_unit,
            'normalized_value': normalized_value,
            'normalized_unit': normalized_unit,
            'period_start': dep_date,
            'period_end': ret_date,
            'source_row_id': source_row_id,
            'raw_json': raw_json,
            'status': status,
            'flag_reason': "; ".join(flag_reasons) if flag_reasons else "",
            'is_edited': False,
            'edit_history': []
        }

        records_to_create.append(record_data)

    return records_to_create, errors
