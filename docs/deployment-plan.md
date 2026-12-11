# Deployment Plan

Target: AWS Academy lab account, region **us-east-1**, Track B (EC2 + Docker + ECR) with **Amazon RDS MySQL** as the data store.

Lab restrictions this plan works around:

| Restriction | Workaround |
|---|---|
| `ec2:RunInstances` denied in the EC2 console | The EC2 host is created through **AWS Cloud9** (it launches a real EC2 instance). |
| `iam:PassRole` denied (no custom roles or instance profiles) | Use the temporary **voclabs** lab credentials on the instance. Turn **off** RDS Enhanced Monitoring (it needs a role). |
| Budget limit ($40) | Small sizes (t3.small, db.t3.micro), stop RDS between sessions, delete everything after grading. |

## 1. Environment setup (one time)

1. **Start the lab** and open the AWS Console. Check that the region is `us-east-1`.
2. **Create the EC2 host via Cloud9.** Cloud9 > Create environment:
   - Name `loans-ide`, type *New EC2 instance*, `t3.small`, Amazon Linux 2023
   - Connection: *Secure Shell (SSH)*
   - Network: `LabVPC`, *Public Subnet 1*
3. **Create the database.** RDS > Create database > Standard create:
   - Engine MySQL 8.0, template *Free tier* or *Dev/Test*, Single-AZ
   - Identifier `equipment-loans-db`, master user `admin`, set a master password
   - Instance `db.t3.micro`, storage 20 GB gp2, storage autoscaling **off**
   - VPC `LabVPC`, DB subnet group using the **private** subnets, Public access **No**
   - Security group: create `loans-db-sg`
   - Enhanced Monitoring **off**, Performance Insights **off**, backup retention 1 day
4. **Lock down the database security group.** Edit `loans-db-sg` inbound rules: MySQL/Aurora (3306), source = the **security group of the Cloud9 instance** (not an IP range, not 0.0.0.0/0).
5. **Open the web port.** In the Cloud9 instance's security group, add inbound HTTP (80) from `0.0.0.0/0`. Leave 22 restricted to the Cloud9 ranges. Do not open 3000 or 3306.
6. **Prepare the Cloud9 terminal:**
   ```bash
   git clone https://github.com/devzka/CC-FinalProject-AWS.git
   cd CC-FinalProject-AWS
   sudo dnf install -y mariadb105            # mysql client
   docker compose version || {               # install the Compose plugin if missing
     sudo mkdir -p /usr/local/lib/docker/cli-plugins
     sudo curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \
       -o /usr/local/lib/docker/cli-plugins/docker-compose
     sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
   }
   ```
7. **Create the schema and app user.** Replace `CHANGE_ME` in `db/schema.sql` with the app password (locally, do not commit it), then:
   ```bash
   mysql -h <rds-endpoint> -u admin -p < db/schema.sql
   mysql -h <rds-endpoint> -u loans_app -p -e "SELECT COUNT(*) FROM equipment_loans.loans;"
   ```
   The second command is the database connectivity test.
8. **Create the `.env` file:** `cp .env.example .env` and fill in the ECR registry, RDS endpoint and `loans_app` password.

Fallback if creating an RDS instance is denied: use the lab's existing RDS instance (`supplierdb`) with a **separate** database `equipment_loans`, without touching its existing tables.

## 2. Build and push images to ECR

```bash
aws ecr create-repository --repository-name equipment-loans-api --region us-east-1
aws ecr create-repository --repository-name equipment-loans-web --region us-east-1

set -a; source .env; set +a
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin "$ECR_REGISTRY"

docker compose build
docker compose push
```

## 3. Deploy

```bash
docker compose pull              # pull both images from ECR
docker compose up -d --no-build  # start loans-web and loans-api
docker compose ps                # both containers should be Up
curl -s localhost/api/health     # {"status":"ok","database":"reachable"}
```

## 4. Test (from a laptop)

```bash
bash scripts/smoke-test.sh <ec2-public-ip>
```

The script runs GET /health, POST, GET (list + one), PUT (extend, return), PUT on a returned loan (expects 409), DELETE (expects 204) and GET (expects 404). Also check:

- `http://<ec2-public-ip>/` shows the web UI with the same data.
- Port 3306 on the RDS endpoint and port 3000 on the EC2 IP are **not** reachable from the laptop.

To run every test (CRUD, persistence, security, failure and recovery) in one go, on the EC2 host:

```bash
./scripts/collect-evidence.sh <ec2-public-ip> | tee evidence-$(date +%F).log
```

Results of the last run are in [testing-evidence.md](testing-evidence.md).

## 5. Update

Change code, `git commit`, then on Cloud9: `git pull && docker compose build && docker compose push && docker compose pull && docker compose up -d --no-build`.

## 6. Cost control and cleanup

- Cloud9 stops the instance after 30 minutes idle. **Stop the RDS instance** manually after each session (RDS restarts it automatically after 7 days).
- After grading: delete the RDS instance (no final snapshot), the Cloud9 environment, both ECR repositories and `loans-db-sg`.

```bash
aws rds delete-db-instance --db-instance-identifier equipment-loans-db --skip-final-snapshot --delete-automated-backups
aws ecr delete-repository --repository-name equipment-loans-api --force
aws ecr delete-repository --repository-name equipment-loans-web --force
# after the RDS instance is gone (about 5 minutes):
aws ec2 delete-security-group --group-id <loans-db-sg-id>
```

Then delete the Cloud9 environment in the console and end the lab session.
