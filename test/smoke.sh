#!/usr/bin/env bash
# Smoke test against a local Worker. Proves the tools work and that one client's
# credential cannot read or change another client's rows.
# Run: npx wrangler dev --local   (in another terminal, after applying migrations locally)
# Then: T1=<alpha token> T2=<bravo token> npm test
set -euo pipefail
BASE=${BASE:-http://127.0.0.1:8787}
: "${T1:?set T1 to a client-alpha token}"; : "${T2:?set T2 to a client-bravo token}"
fail=0
call() { curl -s -X POST "$BASE/mcp/$1" -H 'content-type: application/json' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$2\",\"arguments\":$3}}"; }
expect() { if echo "$2" | grep -q "$3"; then echo "PASS  $1"; else echo "FAIL  $1: $2"; fail=1; fi; }

expect "bad token is 404" "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/mcp/not-a-real-token-not-a-real-token-xx" -d '{}')" 404
expect "whoami alpha" "$(call "$T1" whoami '{}')" client-alpha
expect "whoami bravo" "$(call "$T2" whoami '{}')" client-bravo
expect "bravo cannot close alpha item" "$(call "$T2" set_item_status '{"id":1,"status":"done"}')" "No such item for this client"
expect "client_id argument is ignored" "$(call "$T2" list_open_items '{"client_id":1}')" "Draft Q1 planning agenda"
expect "short run is flagged" "$(R=$(call "$T1" start_run '{"seat":"smoke"}' | grep -o 'run_id[^0-9]*[0-9]*' | grep -o '[0-9]*$'); call "$T1" finish_run "{\"run_id\":$R,\"expected\":5,\"processed\":3}")" short
expect "untagged loop warns" "$(call "$T2" scorecard '{}')" "feedback loop is not running"
exit $fail
