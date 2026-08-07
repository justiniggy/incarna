#!/usr/bin/env bash
# Report a released escrow to the page, after `agent complete` has returned a
# hash. Separate from finish.sh because the release is a human decision and the
# record should only ever follow the chain, never anticipate it.
set -uo pipefail
JOB="${1:?usage: paid.sh <job-id> [amount]}"
AMOUNT="${2:-0.5}"
SITE="${SITE_URL:-https://incarna-agents.vercel.app}"
TOKEN="$(cat "$(dirname "$0")/../.ingest-token")"
export PATH="$HOME/.local/bin:$PATH"
# shellcheck disable=SC1090
source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 && nvm use 22 >/dev/null 2>&1

DETAIL="$(onchainos agent detail "$JOB" 2>&1 || onchainos agent status "$JOB" 2>&1)"
TX="$(grep -oE '0x[0-9a-f]{64}' <<<"$DETAIL" | tail -1)"
for h in atlas nova; do
  curl -fsS -X POST "$SITE/api/ingest" -H "authorization: Bearer $TOKEN" \
    -H 'content-type: application/json' \
    -d "{\"handle\":\"$h\",\"kind\":\"$([ $h = atlas ] && echo paid || echo complete)\",\"summary\":\"$([ $h = atlas ] && echo "Paid $AMOUNT USDT — escrow released" || echo "Accepted the brief and released $AMOUNT USDT")\",\"detail\":{\"tx\":\"$TX\"}}" >/dev/null
  echo "   → $SITE/$h"
done
echo "   tx https://www.oklink.com/x-layer/tx/$TX"
