import os

settings_module = os.getenv('DJANGO_SETTINGS_MODULE', 'breathe_esg.settings.local')

if settings_module == 'breathe_esg.settings.production':
    from .production import *
elif settings_module == 'breathe_esg.settings.local' or settings_module == 'breathe_esg.settings':
    from .local import *
else:
    # Fallback to local
    from .local import *
