#!/usr/bin/env bash
# Runs the Supabase CLI with ports picked for this checkout, so each git
# worktree gets its own local stack (experimental.stack in config.jsonc)
# without port clashes. The main checkout keeps the default ports
# (API 54321); a linked worktree gets a fixed offset derived from its path.
#   npm run supabase -- start | status | stop | db reset ...
set -euo pipefail

top=$(git rev-parse --show-toplevel)
main=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)

offset=0
if [[ "$top" != "$main" ]]; then
  # 1000..9900 in steps of 100: API ports 55321..64221.
  hash=$(printf '%s' "$top" | cksum | cut -d' ' -f1)
  offset=$(( (hash % 90 + 10) * 100 ))
fi

port() { echo $(( $1 + offset )); }
export SUPABASE_API_PORT=$(port 54321)
export SUPABASE_DB_PORT=$(port 54322)
export SUPABASE_DB_SHADOW_PORT=$(port 54320)
export SUPABASE_DB_POOLER_PORT=$(port 54329)
export SUPABASE_STUDIO_PORT=$(port 54323)
export SUPABASE_LOCAL_SMTP_PORT=$(port 54324)
export SUPABASE_ANALYTICS_PORT=$(port 54327)
export SUPABASE_EDGE_RUNTIME_INSPECTOR_PORT=$(port 8083)

cd "$top"
exec supabase "$@"
