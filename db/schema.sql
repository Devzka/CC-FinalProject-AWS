-- Equipment Loans: database and single entity (Loan)
-- Run once from the EC2 host:  mysql -h <rds-endpoint> -u admin -p < db/schema.sql

CREATE DATABASE IF NOT EXISTS equipment_loans;
USE equipment_loans;

CREATE TABLE IF NOT EXISTS loans (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  borrower_name   VARCHAR(100) NOT NULL,
  borrower_id     VARCHAR(30)  NOT NULL,          -- student or staff ID
  equipment_name  VARCHAR(100) NOT NULL,
  equipment_code  VARCHAR(30)  NOT NULL,          -- asset tag on the item
  quantity        INT UNSIGNED NOT NULL DEFAULT 1,
  loan_date       DATE         NOT NULL,
  due_date        DATE         NOT NULL,
  status          ENUM('borrowed','returned') NOT NULL DEFAULT 'borrowed',
  returned_at     DATETIME     NULL,
  notes           VARCHAR(255) NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CHECK (due_date >= loan_date),
  CHECK (quantity >= 1)
);

-- Least-privilege application user (the app never uses the RDS admin account)
CREATE USER IF NOT EXISTS 'loans_app'@'%' IDENTIFIED BY 'CHANGE_ME';
GRANT SELECT, INSERT, UPDATE, DELETE ON equipment_loans.* TO 'loans_app'@'%';
