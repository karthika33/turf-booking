import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const schemaPath = new URL("../database/schema.sql", import.meta.url);
const sql = await readFile(fileURLToPath(schemaPath), "utf8");
const connection = await mysql.createConnection({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  multipleStatements: true,
});

try {
  await connection.query(sql);
  console.info("MySQL database, schema, and sample turfs are ready.");
} finally {
  await connection.end();
}
