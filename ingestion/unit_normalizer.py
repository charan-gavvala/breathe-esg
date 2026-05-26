from decimal import Decimal

def normalize_to_liters(value, unit):
    """
    Normalizes fuel activity value to liters.
    Handles L, KG (diesel density 0.85 kg/L), M3 (*1000), TON (*1176), and G (*0.001176).
    """
    if value is None:
        return Decimal('0.000000')
    
    val = Decimal(str(value))
    unit_upper = str(unit).strip().upper()

    if unit_upper == 'L':
        return val
    elif unit_upper == 'KG':
        # value / 0.85
        return val / Decimal('0.85')
    elif unit_upper == 'M3':
        return val * Decimal('1000.0')
    elif unit_upper == 'TON':
        # 1 ton = 1000 kg -> 1000 / 0.85 = ~1176.470588. But prompt requests TON (*1176) explicitly
        return val * Decimal('1176.0')
    elif unit_upper == 'G':
        # grams -> (g / 1000) / 0.85
        return (val / Decimal('1000.0')) / Decimal('0.85')
    
    # Return as-is if unrecognized, caller flags
    return val

def normalize_to_kwh(value, unit):
    """
    Normalizes utility electricity value to kWh.
    Handles KWH, MWH (*1000), and GJ (*277.78).
    """
    if value is None:
        return Decimal('0.000000')
        
    val = Decimal(str(value))
    unit_upper = str(unit).strip().upper()

    if unit_upper == 'KWH':
        return val
    elif unit_upper == 'MWH':
        return val * Decimal('1000.0')
    elif unit_upper == 'GJ':
        return val * Decimal('277.78')
        
    return val

def normalize_to_km(value, unit):
    """
    Normalizes travel distance values to kilometers.
    Handles KM and MILES (*1.609).
    """
    if value is None:
        return Decimal('0.000000')
        
    val = Decimal(str(value))
    unit_upper = str(unit).strip().upper()

    if unit_upper == 'KM':
        return val
    elif unit_upper in ('MILE', 'MILES'):
        return val * Decimal('1.609')
        
    return val
