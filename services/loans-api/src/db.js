// MySQL connection pool for Amazon RDS. All settings come from environment variables.
const mysql = require('mysql2/promise');

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function createPool() {
  return mysql.createPool({
    host: required('DB_HOST'),
    port: Number(process.env.DB_PORT || 3306),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
    database: required('DB_NAME'),
    connectionLimit: 5,
    dateStrings: true, // return DATE/DATETIME as strings, e.g. "2026-12-01"
  });
}

module.exports = { createPool };
