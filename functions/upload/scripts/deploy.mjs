#!/usr/bin/env node
/**
 * Deploy the upload function with the AWS CLI (no SAM / Docker required).
 *
 * Required environment:
 *   DATABASE_URL       Neon Postgres connection string
 * Optional:
 *   ALLOWED_ORIGINS    Comma-separated browser origins (default "http://localhost:3000")
 *   RATE_LIMIT_SALT    Salt for hashed rate-limit keys (generated and stored in .env if absent)
 *   RATE_LIMIT_MAX     Uploads per IP per window (default 10)
 *   GLOBAL_RATE_LIMIT_MAX  Global uploads per window (default 100)
 *   RATE_LIMIT_WINDOW_SECONDS  Window length (default 900)
 *   RESERVED_CONCURRENCY  Reserved Lambda concurrency (default 0 = disabled; the
 *                      account's unreserved minimum must allow it)
 *   FUNCTION_NAME      Lambda name (default "sla-upload")
 *   LAMBDA_ROLE_NAME   IAM role name (default "sla-upload-lambda-role")
 *   AWS_REGION         Region (default "ap-south-1")
 *
 * Usage:
 *   DATABASE_URL="postgresql://..." ALLOWED_ORIGINS="https://app.vercel.app" \
 *     npm run deploy
 */
import { execFileSync, execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const functionRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const functionName = process.env.FUNCTION_NAME ?? "sla-upload";
const roleName = process.env.LAMBDA_ROLE_NAME ?? "sla-upload-lambda-role";
const region =
  process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "ap-south-1";
const databaseUrl = process.env.DATABASE_URL;
const allowedOrigins = process.env.ALLOWED_ORIGINS ?? "http://localhost:3000";
const reservedConcurrency = Number.parseInt(
  process.env.RESERVED_CONCURRENCY ?? "0",
  10,
);

/**
 * The salt keeps hashed rate-limit keys unguessable. Generate it once and
 * persist it in .env (gitignored) so redeploys reuse the same buckets.
 */
function ensureRateLimitSalt() {
  const existing = process.env.RATE_LIMIT_SALT;
  if (existing) return existing;

  const salt = randomBytes(16).toString("hex");
  const envPath = join(functionRoot, ".env");
  if (existsSync(envPath)) {
    appendFileSync(envPath, `\nRATE_LIMIT_SALT=${salt}\n`);
    console.log("Generated and stored RATE_LIMIT_SALT in .env");
  }
  return salt;
}

const rateLimitSalt = ensureRateLimitSalt();

if (!databaseUrl) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const aws = (args) =>
  execFileSync("aws", [...args, "--region", region], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

const awsJson = (args) => JSON.parse(aws([...args, "--output", "json"]));

const awsQuiet = (args) => {
  try {
    return aws(args);
  } catch {
    return null;
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fileUrl = (path) => `file://${path.replace(/\\/g, "/")}`;
const binaryFileUrl = (path) => `fileb://${path.replace(/\\/g, "/")}`;

async function main() {
  try {
    awsJson(["sts", "get-caller-identity"]);
  } catch (error) {
    console.error("AWS credentials are not valid. Run `aws configure` first.");
    console.error(error.stderr?.toString() ?? error.message);
    process.exit(1);
  }

  console.log("Building handler...");
  execSync("npm run build", { cwd: functionRoot, stdio: "inherit" });

  const zip = new JSZip();
  zip.file("handler.js", readFileSync(join(functionRoot, "dist", "handler.js")));
  const archive = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });
  const zipPath = join(functionRoot, "dist", "function.zip");
  writeFileSync(zipPath, archive);
  console.log(`Packaged ${(archive.length / 1024).toFixed(1)} KB`);

  const roleArn = await ensureRole();

  const environment = JSON.stringify({
    Variables: {
      DATABASE_URL: databaseUrl,
      ALLOWED_ORIGINS: allowedOrigins,
      RATE_LIMIT_SALT: rateLimitSalt,
      RATE_LIMIT_MAX: process.env.RATE_LIMIT_MAX ?? "10",
      GLOBAL_RATE_LIMIT_MAX: process.env.GLOBAL_RATE_LIMIT_MAX ?? "100",
      RATE_LIMIT_WINDOW_SECONDS:
        process.env.RATE_LIMIT_WINDOW_SECONDS ?? "900",
    },
  });
  const environmentDir = mkdtempSync(join(tmpdir(), "sla-env-"));
  const environmentPath = join(environmentDir, "environment.json");
  writeFileSync(environmentPath, environment);

  const configuration = [
    "--timeout",
    "60",
    "--memory-size",
    "512",
    "--environment",
    fileUrl(environmentPath),
  ];

  let exists = false;
  try {
    aws(["lambda", "get-function", "--function-name", functionName]);
    exists = true;
  } catch {
    exists = false;
  }

  if (!exists) {
    console.log(`Creating Lambda ${functionName}...`);
    aws([
      "lambda",
      "create-function",
      "--function-name",
      functionName,
      "--runtime",
      "nodejs22.x",
      "--handler",
      "handler.handler",
      "--role",
      roleArn,
      "--zip-file",
      binaryFileUrl(zipPath),
      "--architectures",
      "x86_64",
      ...configuration,
    ]);
  } else {
    console.log(`Updating Lambda ${functionName}...`);
    aws([
      "lambda",
      "update-function-code",
      "--function-name",
      functionName,
      "--zip-file",
      binaryFileUrl(zipPath),
    ]);
    await waitForUpdate();
    aws([
      "lambda",
      "update-function-configuration",
      "--function-name",
      functionName,
      ...configuration,
    ]);
    await waitForUpdate();
  }

  rmSync(environmentDir, { recursive: true, force: true });

  let urlConfig;
  try {
    urlConfig = awsJson([
      "lambda",
      "get-function-url-config",
      "--function-name",
      functionName,
    ]);
  } catch {
    urlConfig = awsJson([
      "lambda",
      "create-function-url-config",
      "--function-name",
      functionName,
      "--auth-type",
      "NONE",
    ]);
  }

  // Public Function URL permissions. Both statements are idempotent.
  for (const [statementId, action] of [
    ["FunctionUrlPublicInvokeUrl", "lambda:InvokeFunctionUrl"],
    ["FunctionUrlPublicInvoke", "lambda:InvokeFunction"],
  ]) {
    const args = [
      "lambda",
      "add-permission",
      "--function-name",
      functionName,
      "--statement-id",
      statementId,
      "--action",
      action,
      "--principal",
      "*",
    ];
    if (action === "lambda:InvokeFunctionUrl") {
      args.push("--function-url-auth-type", "NONE");
    }
    awsQuiet(args);
  }

  // A hard concurrency ceiling keeps a request flood from reaching Postgres:
  // AWS throttles excess invocations natively before the handler runs.
  if (Number.isFinite(reservedConcurrency) && reservedConcurrency > 0) {
    const applied = awsQuiet([
      "lambda",
      "put-function-concurrency",
      "--function-name",
      functionName,
      "--reserved-concurrent-executions",
      String(reservedConcurrency),
    ]);
    if (applied) {
      console.log(`Reserved concurrency: ${reservedConcurrency}`);
    } else {
      console.warn(
        "Could not set reserved concurrency (requires lambda:PutFunctionConcurrency).",
      );
    }
  }

  console.log("");
  console.log("Deployed.");
  console.log(`  Function: ${functionName} (${region})`);
  console.log(`  URL:      ${urlConfig.FunctionUrl}`);
  console.log("");
  console.log("Set NEXT_PUBLIC_UPLOAD_URL to the URL above in web/.env.local and Vercel.");
}

async function ensureRole() {
  try {
    return awsJson(["iam", "get-role", "--role-name", roleName]).Role.Arn;
  } catch {
    console.log(`Creating IAM role ${roleName}...`);
    const directory = mkdtempSync(join(tmpdir(), "sla-trust-"));
    const trustPath = join(directory, "trust.json");
    writeFileSync(
      trustPath,
      JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: { Service: "lambda.amazonaws.com" },
            Action: "sts:AssumeRole",
          },
        ],
      }),
    );

    const roleArn = awsJson([
      "iam",
      "create-role",
      "--role-name",
      roleName,
      "--assume-role-policy-document",
      fileUrl(trustPath),
    ]).Role.Arn;

    aws([
      "iam",
      "attach-role-policy",
      "--role-name",
      roleName,
      "--policy-arn",
      "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
    ]);

    rmSync(directory, { recursive: true, force: true });

    console.log("Waiting for IAM role propagation...");
    await sleep(8_000);
    return roleArn;
  }
}

async function waitForUpdate() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const status = awsJson([
      "lambda",
      "get-function-configuration",
      "--function-name",
      functionName,
      "--query",
      "{State:LastUpdateStatus,Reason:LastUpdateStatusReason}",
    ]);

    if (status.State === "Successful") return;
    if (status.State === "Failed") {
      throw new Error(`Lambda update failed: ${status.Reason ?? "unknown reason"}`);
    }
    await sleep(2_000);
  }
  throw new Error("Timed out waiting for the Lambda update to finish.");
}

main().catch((error) => {
  console.error(error.stderr?.toString() ?? error.message);
  process.exit(1);
});
