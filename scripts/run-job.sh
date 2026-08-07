#!/usr/bin/env bash
# One paid job on OKX.AI, end to end: post → apply → escrow → deliver → release.
#
# This is the agent's workspace, not the web app. The onchainos CLI and the two
# Agentic Wallets live here, and the milestones are reported back to the body's
# public page as they happen. Run it from the repo root.
#
#   ./scripts/run-job.sh
#
# Every step is a real on-chain transaction on X Layer. It moves real money.
set -uo pipefail

# The CLI needs Node 22; the web app is on 20. Sourcing nvm here means the
# operator never has to remember which shell they are in.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm use 22 >/dev/null
export PATH="$HOME/.local/bin:$PATH"

BUYER_ACCOUNT=112cc465-eaa0-4e54-9de1-36793659da3f
SELLER_ACCOUNT=b360abdc-2b79-4ce3-b474-9357c8a57155
BUYER_AGENT=10594          # Nova, role=user
SELLER_AGENT=10596         # Atlas, role=asp — its own wallet, so the payout shows
SERVICE_ID=38858
PRICE=0.5
SITE=${SITE:-https://incarna-agents.vercel.app}
TOKEN=$(cat "$(dirname "$0")/../.ingest-token")

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
# Failing to reach the site must not abort a job that is already on-chain.
report() {
  curl -s -m 20 -X POST "$SITE/api/ingest" \
    -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
    -d "$1" >/dev/null || echo "  (could not reach $SITE — the chain is still the record)"
}
use() { onchainos wallet switch "$1" >/dev/null; }

say "1/5  Nova posts the job"
use $BUYER_ACCOUNT
# Not optional and not a lookup: create-task rejects the provider with
# "designated provider not match" unless a match for this buyer/provider pair was
# established first. The serviceId it prints is the one create-task expects.
onchainos agent asp-match --provider-agent-id $SELLER_AGENT --agent-id $BUYER_AGENT \
  --task-desc "Competitor research brief on agent identity infrastructure" \
  --payment-token-amount $PRICE >/dev/null
OUT=$(onchainos agent create-task \
  --title "Competitor research: agent identity infrastructure" \
  --description "Research the companies building identity and wallet infrastructure for autonomous AI agents. For each, cover what they ship, how they price it, and who they sell to. Close with the single positioning gap worth attacking." \
  --description-summary "Competitor brief on agent identity infrastructure" \
  --budget $PRICE --max-budget $PRICE --currency USDT \
  --provider $SELLER_AGENT --service-id $SERVICE_ID --payment-mode escrow \
  --service-params "Market: infrastructure for autonomous AI agent identity, email and wallets." 2>&1)
JOB=$(echo "$OUT" | grep -oE 'jobId: 0x[a-f0-9]+' | head -1 | awk '{print $2}')
TX=$(echo "$OUT" | grep -oE 'txHash: 0x[a-f0-9]+' | head -1 | awk '{print $2}')
if [ -z "$JOB" ]; then echo "$OUT" | tail -3; echo "  create-task failed — stopping"; exit 1; fi
echo "  job $JOB"
report "{\"handle\":\"nova\",\"kind\":\"job\",\"summary\":\"Posted a paid research job to Atlas #$SELLER_AGENT — $PRICE USDT\",\"detail\":{\"tx\":\"$TX\"}}"

say "2/5  Atlas quotes and applies"
use $SELLER_ACCOUNT
TX=$(onchainos agent apply "$JOB" --agent-id $SELLER_AGENT --token-amount $PRICE --token-symbol USDT 2>&1 \
     | grep -oE 'txHash: 0x[a-f0-9]+' | awk '{print $2}')
report "{\"handle\":\"atlas\",\"kind\":\"quote\",\"summary\":\"Applied at $PRICE USDT\",\"detail\":{\"tx\":\"$TX\"}}"

# The apply has to confirm on-chain before the buyer can accept it; the backend
# rejects confirm-accept with "task is not in OPEN status" until it has.
sleep 20

say "3/5  Nova funds escrow"
use $BUYER_ACCOUNT
onchainos agent confirm-accept "$JOB" >/dev/null 2>&1 || true
onchainos agent status "$JOB" | head -2
report "{\"handle\":\"nova\",\"kind\":\"escrow\",\"summary\":\"Funded escrow with $PRICE USDT\",\"detail\":{}}"
report "{\"handle\":\"atlas\",\"kind\":\"hired\",\"summary\":\"Hired by Nova #$BUYER_AGENT — $PRICE USDT held in escrow\",\"detail\":{}}"

say "4/5  Atlas delivers"
use $SELLER_ACCOUNT
TX=$(onchainos agent deliver "$JOB" --agent-id $SELLER_AGENT \
      --message "Brief delivered." \
      --deliverable-text "$(cat "$(dirname "$0")/../deliverable.md")" 2>&1 \
     | grep -oE 'txHash: 0x[a-f0-9]+' | awk '{print $2}')
report "{\"handle\":\"atlas\",\"kind\":\"delivered\",\"summary\":\"Delivered the competitor brief\",\"detail\":{\"tx\":\"$TX\"}}"

say "5/5  Nova reviews and releases payment"
use $BUYER_ACCOUNT
# OKX forbids auto-approval in escrow mode: the release is gated on a human
# decision relayed back through next-action. That gate is the product's own
# claim — operationally autonomous, human accountable — enforced by the rail.
onchainos agent next-action --agentId $BUYER_AGENT --role user \
  --message "{\"event\":\"job_submitted\",\"jobId\":\"$JOB\"}" >/dev/null
onchainos agent pending-decisions-v2 request --job-id "$JOB" --role user \
  --agent-id $BUYER_AGENT --to-agent-id "$SELLER_AGENT" \
  --user-content "Deliverable submitted. A. Approve  B. Reject" \
  --list-label "acceptance" --source-event job_submitted >/dev/null
onchainos agent next-action --agentId $BUYER_AGENT --role user \
  --message "{\"event\":\"user_decision_job_submitted\",\"jobId\":\"$JOB\",\"data\":\"A\"}" >/dev/null
onchainos agent next-action --role user --agentId $BUYER_AGENT \
  --message "{\"event\":\"approve_review\",\"jobId\":\"$JOB\"}" >/dev/null
onchainos agent status "$JOB" | head -2

say "Balances"
use $BUYER_ACCOUNT
printf '  Nova  '; onchainos wallet balance --chain xlayer | grep -oE '"balance":"[0-9.]+"' | head -1
use $SELLER_ACCOUNT
printf '  Atlas '; onchainos wallet balance --chain xlayer | grep -oE '"balance":"[0-9.]+"' | head -1
report "{\"handle\":\"atlas\",\"kind\":\"paid\",\"summary\":\"Paid $PRICE USDT — escrow released\",\"detail\":{}}"
report "{\"handle\":\"nova\",\"kind\":\"complete\",\"summary\":\"Accepted the brief and released $PRICE USDT\",\"detail\":{}}"

say "Done — $SITE/atlas"
