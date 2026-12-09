#!/usr/bin/env node
/**
 * Build the Lambda bundle and write dist/function.zip without touching AWS.
 * Useful for the AWS Console upload path when CLI credentials are unavailable.
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

execSync("npm run build", { cwd: root, stdio: "inherit" });

const zip = new JSZip();
zip.file("handler.js", readFileSync(join(root, "dist", "handler.js")));
const archive = await zip.generateAsync({
  type: "nodebuffer",
  compression: "DEFLATE",
});

const output = join(root, "dist", "function.zip");
writeFileSync(output, archive);
console.log(`Wrote ${output} (${(archive.length / 1024).toFixed(1)} KB)`);
