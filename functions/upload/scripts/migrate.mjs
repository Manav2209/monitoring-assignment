/**
 * Apply db/schema.sql to the Neon database.
 *
 * Usage:
 *   DATABASE_URL="postgresql://..." node scripts/migrate.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const schemaPath = join(repoRoot, "db", "schema.sql");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const schema = readFileSync(schemaPath, "utf8");
const withoutComments = schema
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");
const statements = withoutComments
  .split(";")
  .map((statement) => statement.trim())
  .filter((statement) => statement.length > 0);

const sql = neon(url);
for (const statement of statements) {
  await sql(statement);
}

console.log(`Applied ${statements.length} statement(s) from db/schema.sql`);
