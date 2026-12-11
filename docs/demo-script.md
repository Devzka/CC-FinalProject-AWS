# Demo video outline (3 to 5 minutes)

Keep the AWS resources running until the video is recorded. Public IP of the EC2 instance changes if the instance is stopped and started, so check it first.

| Time | Show | Say |
|---|---|---|
| 0:00 | `docs/architecture.png` | Use case (equipment loans), Track B, the two containers, RDS, ECR, and why: data outside the containers, API not public |
| 0:40 | Browser: `http://<ec2-ip>/` | Create a loan, extend it, return it, delete one |
| 1:30 | AWS Console, EC2 | Cloud9 instance, public IP, security group (80 public, 22 only from Cloud9) |
| 2:00 | AWS Console, ECR | Both repositories and the pushed images |
| 2:20 | AWS Console, RDS | `equipment-loans-db`, Public access: No, `loans-db-sg` allows 3306 from the EC2 security group only |
| 2:50 | Cloud9 terminal | `docker compose ps`; `docker compose down` then `up -d`; reload the browser: data is still there |
| 3:30 | Cloud9 terminal | Failure test: `docker compose stop loans-api` (UI loads, API errors), then `start` |
| 4:00 | Trade-offs | EC2 + Compose instead of ECS, RDS instead of a DB container, no HTTPS / no load balancer (limitations), cost and lab IAM restrictions |
