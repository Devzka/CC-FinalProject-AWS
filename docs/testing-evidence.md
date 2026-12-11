# Testing evidence

All tests were run against the deployed system in AWS Academy Learner Lab (us-east-1) on 2026-12-11, using `scripts/collect-evidence.sh`. The screenshots are in `docs/evidence/`.

Deployment under test: EC2 `t3.small` (Cloud9 host) running `loans-web` and `loans-api` from ECR, with Amazon RDS MySQL 8.0 `db.t3.micro` (`equipment-loans-db`, Public access: No).

## 1. Functional tests (API)

Screenshot: `evidence/01-crud-and-persistence.jpg`

| Test | Request | Expected | Result |
|---|---|---|---|
| Health and database connection | `GET /api/health` | 200, `{"status":"ok","database":"reachable"}` | Pass |
| Create | `POST /api/loans` | 201, status `borrowed` | Pass |
| List | `GET /api/loans` | 200, list with `is_overdue` | Pass |
| Read one | `GET /api/loans/{id}` | 200 | Pass |
| Update (extend due date) | `PUT /api/loans/{id}` `{"due_date": ...}` | 200 | Pass |
| Update (return) | `PUT /api/loans/{id}` `{"status":"returned"}` | 200 | Pass |
| Change a returned loan | `PUT /api/loans/{id}` `{"status":"borrowed"}` | 409 | Pass |
| Delete | `DELETE /api/loans/{id}` | 204 | Pass |
| Read a deleted loan | `GET /api/loans/{id}` | 404 | Pass |
| Missing required fields | `POST /api/loans` with only `borrower_name` | 400 with field messages | Pass |
| Due date before loan date | `POST /api/loans` | 400 `due_date must be on or after loan_date` | Pass |

Web UI (`evidence/04-web-ui.jpg`): the page at `http://<ec2-public-ip>/` was opened from a laptop browser and lists the same loans as the API, with the overdue loan marked **Overdue**.

## 2. Data persistence

Screenshots: `evidence/01-crud-and-persistence.jpg`, `evidence/02-security.jpg` (top)

1. Created a loan (`Persistence Test`, `OSC-001`).
2. Ran `docker compose down`, which removed both containers and the Docker network.
3. Ran `docker compose up -d --no-build`, which created new containers from the ECR images.
4. `GET /api/loans/{id}` returned HTTP 200 with the same record.

Result: **Pass**. The data lives in Amazon RDS, outside the containers.

## 3. Security

Screenshots: `evidence/02-security.jpg`, `evidence/03-failure-recovery.jpg` (top)

| Check | Result |
|---|---|
| Published Docker ports | Only `loans-web` publishes `80`. `loans-api` shows `3000/tcp` (internal only, not published) |
| Port 3000 on the EC2 public IP | Not reachable |
| Port 3306 on the EC2 public IP | Not reachable |
| RDS Public access | `False` (`aws rds describe-db-instances`) |
| RDS security group `loans-db-sg` inbound | One rule: TCP 3306 from the EC2 security group (no CIDR rule) |
| SQL injection attempts (`/loans/1 OR 1=1`, `?status=borrowed' OR '1'='1`) | HTTP 400 validation errors, no SQL error and no data returned |
| Least privilege | `loans_app` tried `DROP TABLE loans` and got `ERROR 1142 (42000): DROP command denied` |

The same ports were also tested from outside AWS, from a laptop browser (`http://<ec2-public-ip>:3000/loans` did not respond).

## 4. Failure and recovery

Screenshot: `evidence/03-failure-recovery.jpg`

| Scenario | Observation | Recovery |
|---|---|---|
| API container stopped (`docker compose stop loans-api`) | `GET /api/health` returned a gateway error (502/504) from nginx; `GET /` still returned 200 (static UI served) | `docker compose start loans-api`: health 200 again, existing loan still readable |
| API process crashed (`kill -9` on the container's main process, like an out-of-memory kill) | Container exited and was restarted by `restart: unless-stopped` within about a second; health returned 200 | Automatic, no manual step; the loan was still readable |
| Containers replaced | See section 2 | Data intact |

Note on the crash test: `docker kill` and `docker stop` count as a manual stop, so `restart: unless-stopped` does **not** restart those. A process that dies by itself (crash, OOM kill) is restarted. The test therefore kills the process from the host instead of using `docker kill`.

Not tested: database failure. RDS is Single-AZ (see design limitations in the design brief), so a database outage means the API is unavailable until RDS is back. Whether the API reconnects by itself afterwards was not tested.

## 5. AWS Console evidence

| Screenshot | What it shows |
|---|---|
| `evidence/05-rds-console-summary.jpg` | RDS `equipment-loans-db`: Available, MySQL, db.t3.micro, us-east-1b, endpoint |
| `evidence/06-rds-security-group-rule.jpg` | `loans-db-sg` inbound rule: 3306 only from the EC2 security group |
| `evidence/07-rds-not-public.jpg` | Publicly accessible = No, LabVPC, private subnets, `loans-db-sg` active |
| `evidence/08-ecr-repositories.jpg` | ECR repositories `equipment-loans-api` and `equipment-loans-web` (the `customer` and `employee` repos are from the earlier microservices lab) |
| `evidence/09-ec2-security-group.jpg` | Inbound rules of the Cloud9/EC2 security group (port 80 open for the web UI) |
| `evidence/10-lab-budget.png` | Lab budget panel: used $12.6 of $40 at the time of capture |

Note: the EC2 security group also has ports 8080 and 8081 open to `0.0.0.0/0` and two SSH rules for the Cloud9 service range. These come from the Cloud9 environment and the earlier microservices lab, not from this project. Nothing in this project listens on 8080/8081. They should be removed or the environment deleted at cleanup.

## 6. As-built differences from the design brief

| Brief | As built | Why |
|---|---|---|
| New Cloud9 environment (t3.small) | Reused the existing Cloud9 environment in `LabVPC` / Public Subnet 1 (also `t3.small`) | Saves budget; the instance already had Docker |
| New DB subnet group | Reused the lab's existing DB subnet group (both private subnets) | `rds:CreateDBSubnetGroup` is denied by the lab policy |
| Docker Compose preinstalled | Compose v2 plugin installed manually on Amazon Linux 2023 | Not included in the Cloud9 image |
| `./scripts/smoke-test.sh` | Run as `bash scripts/smoke-test.sh` or after `chmod +x` | File mode was not executable in git (fixed in this commit) |
| Port 80 security group rule | Added `0.0.0.0/0` on port 80 to the Cloud9 instance security group | Needed for the web UI |

## 7. How to reproduce

On the EC2 (Cloud9) host, from the repository root:

```bash
./scripts/collect-evidence.sh <ec2-public-ip> | tee evidence-$(date +%F).log
```

Passwords and the database endpoint are read from `.env`; no credentials are printed.
