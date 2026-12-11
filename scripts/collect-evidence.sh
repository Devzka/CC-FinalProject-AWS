#!/usr/bin/env bash
# Runs the functional, persistence, security and failure/recovery tests and prints
# the output so it can be saved as evidence.
# Run it on the EC2 (Cloud9) host from the repository root:
#   ./scripts/collect-evidence.sh <ec2-public-ip> | tee evidence-$(date +%F).log
set -uo pipefail
HOST="${1:?usage: $0 <ec2-public-ip>}"
BASE="http://${HOST}/api"
JSON='Content-Type: application/json'
hr() { printf '\n==================== %s ====================\n' "$1"; }

hr "1. FUNCTIONAL: CRUD via smoke-test.sh"
bash ./scripts/smoke-test.sh "$HOST"

hr "1b. FUNCTIONAL: validation errors (expect 400)"
curl -sS -w '  -> HTTP %{http_code}\n' -X POST "$BASE/loans" -H "$JSON" -d '{"borrower_name":"X"}'
curl -sS -w '  -> HTTP %{http_code}\n' -X POST "$BASE/loans" -H "$JSON" -d '{"borrower_name":"X","borrower_id":"1","equipment_name":"E","equipment_code":"E1","loan_date":"2026-12-10","due_date":"2026-12-01"}'

hr "2. DATA PERSISTENCE: create a loan, recreate the containers, read it back"
ID=$(curl -fsS -X POST "$BASE/loans" -H "$JSON" -d '{"borrower_name":"Persistence Test","borrower_id":"PERSIST-01","equipment_name":"Oscilloscope","equipment_code":"OSC-001","due_date":"2099-02-01"}' | sed -E 's/.*"id":([0-9]+).*/\1/')
echo "created loan id=$ID"
echo "--- docker compose down (removes both containers) ---"
docker compose down
echo "--- docker compose up -d --no-build (new containers) ---"
docker compose up -d --no-build
for i in $(seq 1 20); do curl -fsS "$BASE/health" >/dev/null 2>&1 && break; sleep 2; done
echo "--- GET /loans/$ID after the containers were replaced ---"
curl -sS -w '\n  -> HTTP %{http_code}\n' "$BASE/loans/$ID"

hr "3. SECURITY"
echo "--- published ports (only 80 should be published) ---"
docker compose ps --format 'table {{.Service}}\t{{.Ports}}'
echo "--- port 3000 (loans-api) on the public IP: expect refused/timeout ---"
timeout 5 bash -c "</dev/tcp/${HOST}/3000" 2>&1 && echo "OPEN (unexpected)" || echo "not reachable (expected)"
echo "--- port 3306 on the public IP: expect refused/timeout ---"
timeout 5 bash -c "</dev/tcp/${HOST}/3306" 2>&1 && echo "OPEN (unexpected)" || echo "not reachable (expected)"
echo "--- RDS: Public access and security group ---"
aws rds describe-db-instances --db-instance-identifier equipment-loans-db \
  --query 'DBInstances[0].{PubliclyAccessible:PubliclyAccessible,Status:DBInstanceStatus,Engine:Engine,Class:DBInstanceClass,MultiAZ:MultiAZ}' --output table
echo "--- RDS security group inbound rules ---"
SG=$(aws rds describe-db-instances --db-instance-identifier equipment-loans-db --query 'DBInstances[0].VpcSecurityGroups[0].VpcSecurityGroupId' --output text)
aws ec2 describe-security-groups --group-ids "$SG" \
  --query 'SecurityGroups[0].IpPermissions[].{Port:FromPort,FromSG:UserIdGroupPairs[0].GroupId,FromCidr:IpRanges[0].CidrIp}' --output table
echo "--- SQL injection attempt is handled safely (expect 400, not 500) ---"
curl -sS -w '  -> HTTP %{http_code}\n' "$BASE/loans/1%20OR%201=1"
curl -sS -w '  -> HTTP %{http_code}\n' "$BASE/loans?status=borrowed'%20OR%20'1'='1"
echo "--- app user has no DDL rights (expect ERROR 1142) ---"
set -a; . ./.env; set +a
mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" -e "DROP TABLE loans;" 2>&1 | grep -E "ERROR|denied" | head -1

hr "4. FAILURE AND RECOVERY"
echo "--- 4a. stop loans-api: the web tier stays up, the API is unavailable ---"
docker compose stop loans-api
curl -sS -o /dev/null -w '  GET /api/health -> HTTP %{http_code}\n' "$BASE/health"
curl -sS -o /dev/null -w '  GET /          -> HTTP %{http_code} (static UI still served)\n' "http://${HOST}/"
echo "--- start loans-api again: service recovers, data intact ---"
docker compose start loans-api
for i in $(seq 1 20); do curl -fsS "$BASE/health" >/dev/null 2>&1 && break; sleep 2; done
curl -sS -w '\n  GET /api/health -> HTTP %{http_code}\n' "$BASE/health"
curl -sS -w '\n  GET /api/loans/'"$ID"' -> HTTP %{http_code}\n' "$BASE/loans/$ID"
echo "--- 4b. crash the API process (SIGKILL from the host, like an out-of-memory kill): restart policy brings it back ---"
# Note: 'docker kill' / 'docker stop' count as a manual stop and are NOT restarted by
# 'restart: unless-stopped'; a process that dies on its own (crash, OOM kill) is.
sudo kill -9 "$(docker inspect -f '{{.State.Pid}}' "$(docker compose ps -q loans-api)")"
sleep 1
curl -sS -o /dev/null -w '  right after the crash: GET /api/health -> HTTP %{http_code}\n' "$BASE/health"
for i in $(seq 1 30); do curl -fsS "$BASE/health" >/dev/null 2>&1 && break; sleep 2; done
curl -sS -w '\n  after automatic restart: GET /api/health -> HTTP %{http_code}\n' "$BASE/health"
docker compose ps --format 'table {{.Service}}\t{{.Status}}'

hr "CLEANUP of test rows"
curl -sS -o /dev/null -w "  DELETE /loans/$ID -> HTTP %{http_code}\n" -X DELETE "$BASE/loans/$ID"
echo "done"
