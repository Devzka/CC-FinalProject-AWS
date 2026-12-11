#!/usr/bin/env bash
# CRUD smoke test against a running deployment.
# Usage: ./scripts/smoke-test.sh <ec2-public-ip-or-host>
set -euo pipefail
HOST="${1:?usage: $0 <host>}"
BASE="http://${HOST}/api"

echo "== GET /health";            curl -fsS "$BASE/health"; echo
echo "== POST /loans"
CREATED=$(curl -fsS -X POST "$BASE/loans" -H 'Content-Type: application/json' -d '{
  "borrower_name":"Smoke Test","borrower_id":"TEST-001",
  "equipment_name":"Arduino Uno Kit","equipment_code":"ARD-012",
  "quantity":2,"due_date":"2099-01-07"}')
echo "$CREATED"
ID=$(echo "$CREATED" | sed -E 's/.*"id":([0-9]+).*/\1/')
echo "== GET /loans";             curl -fsS "$BASE/loans"; echo
echo "== GET /loans/$ID";         curl -fsS "$BASE/loans/$ID"; echo
echo "== PUT /loans/$ID (extend)"; curl -fsS -X PUT "$BASE/loans/$ID" -H 'Content-Type: application/json' -d '{"due_date":"2099-01-14"}'; echo
echo "== PUT /loans/$ID (return)"; curl -fsS -X PUT "$BASE/loans/$ID" -H 'Content-Type: application/json' -d '{"status":"returned"}'; echo
echo "== PUT /loans/$ID (re-borrow, expect 409)"
curl -sS -o /dev/null -w '%{http_code}\n' -X PUT "$BASE/loans/$ID" -H 'Content-Type: application/json' -d '{"status":"borrowed"}'
echo "== DELETE /loans/$ID (expect 204)"
curl -sS -o /dev/null -w '%{http_code}\n' -X DELETE "$BASE/loans/$ID"
echo "== GET /loans/$ID (expect 404)"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/loans/$ID"
