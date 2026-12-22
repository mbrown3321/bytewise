#!/usr/bin/env bash
# Runs the Supabase CLI with ports picked for this checkout, so each git
# worktree gets its own local stack (experimental.stack.enabled in config.jsonc)
# without port clashes. The main checkout keeps the default ports
# (API 54321); a linked worktree gets a fixed offset derived from its path.
#   npm run supabase -- start | status | stop | db reset ...
set -euo pipefail

top=$(git rev-parse --show-toplevel)
main=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)

offset=0
if [[ "$top" != "$main" ]]; then
  # The offset is picked once per worktree and saved, so it stays stable while
  # the stack runs. Start from a hash of the path (1000..9900 in steps of 100:
  # API ports 55321..64221) and skip offsets whose API port is already taken.
  saved="$top/supabase/.temp/port-offset"
  if [[ -f "$saved" ]]; then
    offset=$(cat "$saved")
  else
    hash=$(printf '%s' "$top" | cksum | cut -d' ' -f1)
    slot=$(( hash % 90 ))
    for _ in $(seq 90); do
      offset=$(( (slot + 10) * 100 ))
      lsof -iTCP:$(( 54321 + offset )) -sTCP:LISTEN >/dev/null 2>&1 || break
      slot=$(( (slot + 1) % 90 ))
    done
    mkdir -p "$(dirname "$saved")"
    echo "$offset" > "$saved"
  fi
fi

port() { echo $(( $1 + offset )); }
export SUPABASE_API_PORT=$(port 54321)
export SUPABASE_DB_PORT=$(port 54322)
export SUPABASE_DB_SHADOW_PORT=$(port 54320)
export SUPABASE_DB_POOLER_PORT=$(port 54329)
export SUPABASE_STUDIO_PORT=$(port 54323)
export SUPABASE_LOCAL_SMTP_PORT=$(port 54324)
export SUPABASE_ANALYTICS_PORT=$(port 54327)
# The CLI reserves 10000-19999, so the inspector moves to 28083 + offset.
if (( offset )); then
  export SUPABASE_EDGE_RUNTIME_INSPECTOR_PORT=$(( 28083 + offset ))
else
  export SUPABASE_EDGE_RUNTIME_INSPECTOR_PORT=8083
fi

cd "$top"
exec supabase "$@"
