# Equipment Loans on AWS

Cloud Computing final project (individual). A small CRUD system for a campus lab to track **equipment loans**: who borrowed which item, when it is due and when it was returned.

**Track B (Containers): EC2 + Docker + ECR**, with **Amazon RDS MySQL** as the database.

![Architecture](docs/architecture.png)

## Architecture

| Component | Role | Reachable from |
|---|---|---|
| `loans-web` (nginx) | Serves the web UI and proxies `/api/*` to `loans-api` | Internet, port 80 |
| `loans-api` (Node.js 22 + Express) | CRUD API for the `Loan` entity | Docker network only, port 3000 |
| Amazon RDS MySQL (`db.t3.micro`) | Stores the `loans` table | EC2 security group only, port 3306 |
| Amazon ECR | Private repositories for both images | IAM (lab credentials) |
| EC2 `t3.small` via Cloud9 | Runs both containers with Docker Compose | Port 80 public, SSH 22 from Cloud9 only |

## Entity: Loan

| Field | Type | Notes |
|---|---|---|
| `id` | INT, PK | auto increment |
| `borrower_name` | VARCHAR(100) | required |
| `borrower_id` | VARCHAR(30) | student or staff ID |
| `equipment_name` | VARCHAR(100) | e.g. "Epson Projector" |
| `equipment_code` | VARCHAR(30) | asset tag, e.g. `PRJ-004` |
| `quantity` | INT | default 1, at least 1 |
| `loan_date` | DATE | default today |
| `due_date` | DATE | on or after `loan_date` |
| `status` | ENUM | `borrowed` then `returned` (final) |
| `returned_at` | DATETIME | set by the server on return |
| `notes` | VARCHAR(255) | optional |
| `created_at`, `updated_at` | DATETIME | set by MySQL |

`is_overdue` is computed in responses: status is `borrowed` and `due_date` has passed.

## API

| Method | Path | Description | Success |
|---|---|---|---|
| POST | `/loans` | Create a loan | 201 |
| GET | `/loans` | List loans, optional `?status=borrowed\|returned` | 200 |
| PUT | `/loans/{id}` | Update `due_date`, `quantity`, `notes`, or set `status` to `returned` | 200 |
| DELETE | `/loans/{id}` | Delete a loan | 204 |

Extras: `GET /loans/{id}`, `GET /health`. Errors: 400 invalid input, 404 not found, 409 change to a returned loan. Through the web service, all paths are under `/api` (for example `http://<ec2-ip>/api/loans`).

Example:

```bash
curl -X POST http://<ec2-ip>/api/loans -H 'Content-Type: application/json' -d '{
  "borrower_name": "Rina", "borrower_id": "23/512345/TK",
  "equipment_name": "Epson Projector", "equipment_code": "PRJ-004",
  "due_date": "2026-12-08"
}'
```

## Repository layout

```
compose.yaml              both services; images from ECR, DB settings from .env
.env.example              template for the .env file on the EC2 host (never commit .env)
db/schema.sql             database, loans table, least-privilege app user
services/loans-api/       Node.js API, Dockerfile, tests
services/loans-web/       nginx config, static UI, Dockerfile
scripts/smoke-test.sh     CRUD test against a deployment
docs/deployment-plan.md   step-by-step AWS setup, deploy, test, cleanup
docs/architecture.drawio/png architecture diagram
docs/design-brief.pdf    design brief (Week 12 deliverable)
```

## Run the tests locally

```bash
cd services/loans-api
npm install
npm test
```

The tests use an in-memory repository, so no database is needed.

## Deploy

Step-by-step deployment, testing and cleanup instructions: [docs/deployment-plan.md](docs/deployment-plan.md).

AWS services used: EC2 (via Cloud9), Amazon RDS for MySQL, Amazon ECR, VPC with security groups, Docker Compose on the host.

## Testing evidence

Results of the functional, data persistence, security and failure/recovery tests, with screenshots: [docs/testing-evidence.md](docs/testing-evidence.md). Run the tests again with `scripts/collect-evidence.sh <ec2-public-ip>`.

## Cleanup

Delete the billable resources when the evidence and the demo video are done (commands in [docs/deployment-plan.md](docs/deployment-plan.md#6-cost-control-and-cleanup)): RDS instance, ECR repositories, security group `loans-db-sg`, then the Cloud9 environment, and end the lab session.

## Progress

- [x] Week 12: use case, architecture, design brief, starter code, deployment plan
- [x] Week 13: provisioned on AWS, deployed, tests run and evidence collected
- [ ] Demo video (3 to 5 minutes)
- [ ] Clean up AWS resources
