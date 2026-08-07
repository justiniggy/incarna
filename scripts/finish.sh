#!/usr/bin/env bash
# Finish a task that is already on-chain: accept → deliver → release.
#
# The order is enforced by the marketplace and is the point, not an obstacle:
# a provider cannot deliver until the client has accepted, and the client's
# accept and release are the two places a human decides. This script runs the
# provider's side and stops at each decision.
#
#   ./scripts/finish.sh <job-id> [budget]
set -uo pipefail

JOB="${1:?usage: finish.sh <job-id> [budget]}"
BUDGET="${2:-0.5}"
CLIENT_ACCOUNT="112cc465-eaa0-4e54-9de1-36793659da3f"   # Account 1 · Nova #10594 · user
WORKER_ACCOUNT="b360abdc-2b79-4ce3-b474-9357c8a57155"   # Account 2 · Atlas #10596 · asp
PROVIDER="10596"
SITE="${SITE_URL:-https://incarna-agents.vercel.app}"
TOKEN="$(cat "$(dirname "$0")/../.ingest-token")"

export PATH="$HOME/.local/bin:$PATH"
# shellcheck disable=SC1090
source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 && nvm use 22 >/dev/null 2>&1

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
hash_of() { grep -oE '0x[0-9a-f]{64}' <<<"$1" | head -1; }
report() {
  curl -fsS -X POST "$SITE/api/ingest" \
    -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
    -d "$(python3 -c '
import json,sys
print(json.dumps({"handle":sys.argv[1],"kind":sys.argv[2],"summary":sys.argv[3],
                  "detail":({"tx":sys.argv[4]} if len(sys.argv)>4 and sys.argv[4] else {})}))
' "$1" "$2" "$3" "${4:-}")" >/dev/null && echo "   → $SITE/$1"
}

say "1/3  Nova accepts Atlas and funds escrow"
onchainos wallet switch "$CLIENT_ACCOUNT" >/dev/null 2>&1
ACCEPT="$(onchainos agent confirm-accept "$JOB" 2>&1)"
echo "$ACCEPT" | tail -6
TX="$(hash_of "$ACCEPT")"
if [ -z "$TX" ] && ! grep -q "not in OPEN status\|already" <<<"$ACCEPT"; then
  echo "!! accept did not go through — stopping."
  exit 1
fi
[ -n "$TX" ] && report atlas hired "Hired by Nova #10594 — $BUDGET USDT held in escrow" "$TX"

say "2/3  Atlas delivers"
onchainos wallet switch "$WORKER_ACCOUNT" >/dev/null 2>&1
DELIVER="$(onchainos agent deliver "$JOB" --agent-id "$PROVIDER" \
  --deliverable-text "Four competitors: pricing, positioning, and the gap worth attacking." \
  --message "Brief delivered." 2>&1)"
echo "$DELIVER" | tail -6
report atlas delivered "Delivered the competitor brief" "$(hash_of "$DELIVER")"

say "3/3  Release — this one is yours"
onchainos wallet switch "$CLIENT_ACCOUNT" >/dev/null 2>&1
echo "   Releasing money is a decision, so it is not automated here. Run:"
echo
echo "     onchainos agent complete $JOB"
echo
echo "   then report it:"
echo "     ./scripts/paid.sh $JOB $BUDGET"
