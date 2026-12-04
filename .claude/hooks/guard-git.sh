#!/usr/bin/env bash
# PreToolUse hook for Bash. Reads the tool call as JSON on stdin.
#   git commit -> run lint, typecheck, and tests; block the commit if any fail.
#   git push   -> always ask the user first (they review in hunk before pushing).
# Other commands pass through untouched.
set -uo pipefail

command=$(jq -r '.tool_input.command // ""')

# Match git as a command word, so "git log --grep=commit" doesn't count.
runs_git() {
  grep -Eq "(^|[;&|(]|&&|\|\|)[[:space:]]*git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+$1([[:space:]]|$)" <<<"$command"
}

if runs_git push; then
  jq -n '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "Pushing to main deploys to production. Has this ticket been reviewed in hunk and approved?"
    }
  }'
  exit 0
fi

if runs_git commit; then
  cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}" || exit 0
  for check in lint typecheck test; do
    if ! output=$(npm run --silent "$check" 2>&1); then
      {
        echo "Commit blocked: \`npm run $check\` failed. Fix it, then commit again."
        echo "Note: checks run on the whole working tree, including unstaged changes."
        echo
        tail -n 40 <<<"$output"
      } >&2
      exit 2
    fi
  done
fi

exit 0
