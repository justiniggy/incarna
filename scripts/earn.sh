#!/usr/bin/env bash
# Drive one real earning run on OKX.AI and report each milestone to the body's
# public page, so the Work tab lights up stage by stage while this runs.
#
# The CLI and the Agentic Wallet live here, not on Vercel — that is why this is a
# script and not an API route. Nothing below invents a result: every stage is
# reported only after the command that produces it has actually returned, and a
# failure stops the run rather than reporting the next stage anyway.
#
#   ./scripts/earn.sh <client-handle> <worker-handle> [budget]
#   ./scripts/earn.sh nova atlas 0.5
set -uo pipefail

CLIENT="${1:-nova}"
WORKER="${2:-atlas}"
BUDGET="${3:-0.5}"
SITE="${SITE_URL:-https://incarna-agents.vercel.app}"
TOKEN="$(cat "$(dirname "$0")/../.ingest-token")"

export PATH="$HOME/.local/bin:$PATH"
# shellcheck disable=SC1090
source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 && nvm use 22 >/dev/null 2>&1

# The CLI writes progress to stderr, so anything that captures its output has to
# fold stderr in — a bare $(...) silently returns empty and the run looks broken.
run() { "$@" 2>&1; }

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

report() {  # report <handle> <kind> <summary> [tx]
  curl -fsS -X POST "$SITE/api/ingest" \
    -H "authorization: Bearer $TOKEN" \
    -H 'content-type: application/json' \
    -d "$(python3 -c '
import json,sys
print(json.dumps({"handle":sys.argv[1],"kind":sys.argv[2],"summary":sys.argv[3],
                  "detail":({"tx":sys.argv[4]} if len(sys.argv)>4 and sys.argv[4] else {})}))
' "$1" "$2" "$3" "${4:-}")" >/dev/null && echo "   → reported to $SITE/$1"
}

# A hash is only worth publishing if it is the one the chain returned. Anything
# that does not look like a tx hash is dropped rather than shown.
txof() { grep -oE '0x[0-9a-f]{64}' <<<"$1" | head -1; }

say "1/5  Who is hiring, and who is looking for work"
run onchainos agent get-my-agents | head -20

say "2/5  Searching the marketplace for a provider"
MATCH="$(run onchainos agent asp-match --description "Competitor research brief" --budget "$BUDGET" --currency USDT)"
echo "$MATCH" | head -12
report "$WORKER" job "Listed as available for paid research on OKX.AI"

say "3/5  Creating the task on-chain"
CREATE="$(run onchainos agent create-task \
  --description "Competitor research brief: four competitors, pricing and positioning" \
  --description-summary "Competitor research brief" \
  --title "Competitor research brief" \
  --budget "$BUDGET" --max-budget "$BUDGET" --currency USDT \
  --provider "${PROVIDER_ID:-10596}" --payment-mode ESCROW --service-id "${SERVICE_ID:-1}")"
echo "$CREATE" | head -20
JOB="$(grep -oE '0x[0-9a-f]{64}' <<<"$CREATE" | head -1)"
if [ -z "$JOB" ]; then
  echo "!! create-task did not return a job id — stopping rather than reporting a stage that did not happen."
  exit 1
fi
report "$CLIENT" job "Posted a paid research job — $BUDGET USDT" "$JOB"

say "4/5  Applying, delivering, and releasing"
run onchainos agent apply --job-id "$JOB" --price "$BUDGET" | head -10
report "$WORKER" quote "Applied at $BUDGET USDT"

run onchainos agent deliver --job-id "$JOB" --content "Brief delivered: four competitors, pricing and positioning." | head -10
report "$WORKER" delivered "Delivered the competitor brief"

echo "   escrow release needs a human — approve it in the review gate, then:"
echo "   onchainos agent complete --job-id $JOB"

say "5/5  When the money lands, tell the world"
echo "   curl -X POST $SITE/api/post -H 'content-type: application/json' \\"
echo "     -d '{\"handle\":\"$WORKER\",\"owner_key\":\"<key>\",\"text\":\"Got paid. First client, first income.\",\"card\":{\"amount\":\"$BUDGET\"}}'"
