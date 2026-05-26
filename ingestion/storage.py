import os
import uuid
import logging
from django.conf import settings
from supabase import create_client

logger = logging.getLogger(__name__)

def upload_raw_file(file_obj, tenant_id, source_type, filename):
    """
    Uploads a file to Supabase Storage bucket 'raw-uploads'.
    If credentials are missing or any error occurs, it falls back to saving
    locally inside the project directory under media/raw-uploads/, ensuring
    high-availability local execution.
    Returns:
      A string representing the file path (Supabase URI or local filepath)
    """
    supabase_url = getattr(settings, 'SUPABASE_URL', '')
    supabase_key = getattr(settings, 'SUPABASE_KEY', '')
    
    unique_id = uuid.uuid4()
    clean_filename = "".join(c for c in filename if c.isalnum() or c in '._-').strip()
    storage_path = f"{tenant_id}/{source_type}/{unique_id}_{clean_filename}"
    
    # 1. Try uploading to Supabase Storage
    if supabase_url and supabase_key:
        try:
            supabase = create_client(supabase_url, supabase_key)
            file_obj.seek(0)
            file_bytes = file_obj.read()
            
            # Perform upload. Note: Bucket 'raw-uploads' must exist.
            supabase.storage.from_('raw-uploads').upload(storage_path, file_bytes)
            logger.info(f"Successfully uploaded {filename} to Supabase Storage: {storage_path}")
            return f"supabase://raw-uploads/{storage_path}"
        except Exception as e:
            logger.warning(
                f"Failed to upload {filename} to Supabase Storage. Falling back to local. Error: {str(e)}"
            )
            
    # 2. Local fallback storage
    fallback_dir = os.path.join(settings.BASE_DIR, 'media', 'raw-uploads', str(tenant_id), source_type)
    os.makedirs(fallback_dir, exist_ok=True)
    
    local_path = os.path.join(fallback_dir, f"{unique_id}_{clean_filename}")
    
    file_obj.seek(0)
    with open(local_path, 'wb+') as destination:
        for chunk in file_obj.chunks():
            destination.write(chunk)
            
    relative_local_path = f"media/raw-uploads/{tenant_id}/{source_type}/{unique_id}_{clean_filename}"
    logger.info(f"Successfully saved {filename} to local fallback storage: {relative_local_path}")
    return relative_local_path
