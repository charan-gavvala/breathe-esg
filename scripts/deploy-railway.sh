#!/usr/bin/env bash
# Deploy Breathe ESG to Railway (requires: railway CLI + login)
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v railway >/dev/null 2>&1; then
  echo "Installing Railway CLI..."
  npm install -g @railway/cli
fi

echo "Checking Railway auth..."
railway whoami

if [ -z "${SECRET_KEY:-}" ]; then
  export SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(50))')"
  echo "Generated SECRET_KEY for this deploy."
fi

echo "Linking or creating Railway project (service: breathe-esg)..."
railway link 2>/dev/null || railway init --name breathe-esg

echo "Setting production environment variables..."
railway variables set \
  DJANGO_SETTINGS_MODULE=breathe_esg.settings.production \
  DEBUG=False \
  SECRET_KEY="${SECRET_KEY}"

if [ -n "${DATABASE_URL:-}" ]; then
  railway variables set DATABASE_URL="${DATABASE_URL}"
fi
if [ -n "${SUPABASE_URL:-}" ]; then
  railway variables set SUPABASE_URL="${SUPABASE_URL}"
fi
if [ -n "${SUPABASE_KEY:-}" ]; then
  railway variables set SUPABASE_KEY="${SUPABASE_KEY}"
fi

echo "Deploying..."
railway up --detach

echo "Done. Open the deployment URL:"
railway domain 2>/dev/null || railway status
