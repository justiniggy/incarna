#!/usr/bin/env bash
# One real earning run on OKX.AI, reported to the bodies' pages as it happens.
#
# The account switching is the whole trick and it cost hours to find: a task can
# only be created by the account holding the *user* identity (Nova, Account 1),
# and only applied for / delivered by the account holding the *ASP* identity
# (Atlas, Account 2). Running it all from one account fails as
# "designated provider not match", which reads like a matching problem and is
# not one.
#
#   ./scripts/earn.sh [budget]
set -uo pipefail

BUDGET="${1:-0.5}"
# Pass an existing job id to resume — creating a second task would lock another
# 0.5 USDT in escrow for a run that only failed after the money was committed.
RESUME="${2:-}"
CLIENT_ACCOUNT="112cc465-eaa0-4e54-9de1-36793659da3f"   # Account 1 · Nova #10594 · user
WORKER_ACCOUNT="b360abdc-2b79-4ce3-b474-9357c8a57155"   # Account 2 · Atlas #10596 · asp
PROVIDER="10596"
# The service id is a uuid from `agent service-list --agent-id 10596`, not an
# index. Passing "1" fails as "designated provider does not offer serviceId: 1",
# which sounds like the provider is wrong and is really the service key.
SERVICE="0ce41691-355a-4ce9-8338-affc04a13df1"
CLIENT=nova
WORKER=atlas
SITE="${SITE_URL:-https://incarna-agents.vercel.app}"
TOKEN="$(cat "$(dirname "$0")/../.ingest-token")"

export PATH="$HOME/.local/bin:$PATH"
# shellcheck disable=SC1090
source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 && nvm use 22 >/dev/null 2>&1

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# The CLI reports to stderr, so a bare $(...) captures nothing and a success
# looks like a failure.
report() {
  curl -fsS -X POST "$SITE/api/ingest" \
    -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
    -d "$(python3 -c '
import json,sys
print(json.dumps({"handle":sys.argv[1],"kind":sys.argv[2],"summary":sys.argv[3],
                  "detail":({"tx":sys.argv[4]} if len(sys.argv)>4 and sys.argv[4] else {})}))
' "$1" "$2" "$3" "${4:-}")" >/dev/null && echo "   → $SITE/$1"
}
hash_of() { grep -oE '0x[0-9a-f]{64}' <<<"$1" | head -1; }

if [ -n "$RESUME" ]; then
  JOB="$RESUME"
  echo "resuming job $JOB"
else
say "1/4  Nova (Account 1) posts the job"
onchainos wallet switch "$CLIENT_ACCOUNT" >/dev/null 2>&1
CREATE="$(onchainos agent create-task \
  --title "Competitor research brief" \
  --description "Four competitors: pricing, positioning and the gap we can take." \
  --description-summary "Competitor research brief" \
  --budget "$BUDGET" --max-budget "$BUDGET" --currency USDT \
  --provider "$PROVIDER" --payment-mode escrow --service-id "$SERVICE" 2>&1)"
echo "$CREATE" | tail -5
JOB="$(hash_of "$CREATE")"
[ -z "$JOB" ] && JOB="$(grep -oE '"(taskId|jobId)":"?([0-9a-zA-Zx]+)' <<<"$CREATE" | head -1 | cut -d'"' -f4)"
if [ -z "$JOB" ]; then
  echo "!! no job id came back — stopping rather than reporting a stage that did not happen."
  exit 1
fi
report "$CLIENT" job "Posted a paid research job — $BUDGET USDT" "$(hash_of "$CREATE")"
fi

say "2/4  Atlas (Account 2) applies"
onchainos wallet switch "$WORKER_ACCOUNT" >/dev/null 2>&1
APPLY="$(onchainos agent apply "$JOB" --agent-id "$PROVIDER" \
  --token-amount "$BUDGET" --token-symbol USDT 2>&1)"
echo "$APPLY" | tail -4
report "$WORKER" quote "Applied at $BUDGET USDT" "$(hash_of "$APPLY")"

say "3/4  Atlas delivers"
DELIVER="$(onchainos agent deliver "$JOB" --agent-id "$PROVIDER" \
  --deliverable-text "Four competitors: pricing, positioning, and the gap worth attacking." \
  --message "Brief delivered." 2>&1)"
echo "$DELIVER" | tail -4
report "$WORKER" delivered "Delivered the competitor brief" "$(hash_of "$DELIVER")"

say "4/4  Release"
onchainos wallet switch "$CLIENT_ACCOUNT" >/dev/null 2>&1
echo "   job id: $JOB"
echo "   escrow release needs the human review gate:"
echo "     onchainos agent confirm-accept $JOB"
echo "     onchainos agent complete $JOB"
echo
echo "   watch it at $SITE/playground → atlas → Work"
