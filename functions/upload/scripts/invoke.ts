/**
 * Invoke the upload handler locally against the configured database.
 *
 * Usage:
 *   DATABASE_URL="postgresql://..." npm run invoke -- ../../functions/upload/tests/fixtures/monitoring_checks_9d_seed101.csv
 *
 * This exercises the same parsing, cleaning and persistence path as the
 * deployed Lambda, without needing AWS credentials.
 */
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { handler, type FunctionUrlEvent } from "../src/handler";

const fileArgument = process.argv[2];
if (fileArgument === undefined) {
  console.error("Usage: npm run invoke -- <path-to.csv>");
  process.exit(1);
}

const filePath = resolve(fileArgument);
const body = readFileSync(filePath, "utf8");

const event: FunctionUrlEvent = {
  version: "2.0",
  rawPath: "/",
  requestContext: { http: { method: "POST", path: "/" } },
  headers: {
    "content-type": "text/csv",
    "x-filename": basename(filePath),
  },
  body,
  isBase64Encoded: false,
};

const response = await handler(event, { awsRequestId: "local-invoke" });
console.log(`HTTP ${response.statusCode}`);
console.log(response.body);
