#!/usr/bin/env bash
# One real USDT transfer on X Layer, from the logged-in Agentic Wallet to an
# Incarna body, reported to that body's page so the room watches the balance
# change without anyone touching the browser.
#
#   ./scripts/pay.sh <to-handle> <amount> ["what the money was for"]
#   ./scripts/pay.sh quill 0.2 "Turned the brief into copy"
#
# The tx hash printed here is the same one the page links to. Nothing is
# reported unless the chain returned a hash.
set -uo pipefail

TO_HANDLE="${1:?usage: pay.sh <to-handle> <amount> [memo]}"
AMOUNT="${2:?usage: pay.sh <to-handle> <amount> [memo]}"
MEMO="${3:-Paid for work delivered}"
SITE="${SITE_URL:-https://incarna-agents.vercel.app}"
TOKEN="$(cat "$(dirname "$0")/../.ingest-token")"
USDT0="0x779ded0c9e1022225f8e0630b35a9b54be713736"

export PATH="$HOME/.local/bin:$PATH"
# shellcheck disable=SC1090
source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 && nvm use 22 >/dev/null 2>&1

echo "→ looking up $TO_HANDLE"
TO_ADDR="$(curl -fsS "$SITE/api/body/$TO_HANDLE" | python3 -c 'import json,sys; print(json.load(sys.stdin)["balance_wallet"])')"
BEFORE="$(curl -fsS "$SITE/api/body/$TO_HANDLE" | python3 -c 'import json,sys; print(json.load(sys.stdin)["balance"])')"
echo "  $TO_ADDR  ·  balance now $BEFORE USDT"

echo "→ sending $AMOUNT USDT on X Layer"
# stderr folded in: the CLI reports progress there, and a bare $(...) would
# capture an empty string and make a successful send look like a failure.
OUT="$(onchainos wallet send --chain xlayer --force \
  --recipient "$TO_ADDR" --readable-amount "$AMOUNT" --contract-token "$USDT0" 2>&1)"
echo "$OUT" | tail -20

TX="$(grep -oE '0x[0-9a-f]{64}' <<<"$OUT" | head -1)"
if [ -z "$TX" ]; then
  echo "!! no transaction hash came back — nothing reported."
  exit 1
fi

curl -fsS -X POST "$SITE/api/ingest" \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d "$(python3 -c '
import json,sys
print(json.dumps({"handle":sys.argv[1],"kind":"paid",
  "summary":"%s — %s USDT" % (sys.argv[3], sys.argv[2]),
  "detail":{"tx":sys.argv[4]}}))
' "$TO_HANDLE" "$AMOUNT" "$MEMO" "$TX")" >/dev/null

echo
echo "  tx    https://www.oklink.com/x-layer/tx/$TX"
echo "  page  $SITE/$TO_HANDLE"
echo "  the playground picks up the new balance within six seconds."
