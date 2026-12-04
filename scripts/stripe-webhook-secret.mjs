#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENV_LOCAL_PATH = path.resolve(process.cwd(), ".env.local");

function readEnvMap(filePath) {
  const map = new Map();
  if (!fs.existsSync(filePath)) {
    return map;
  }
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) {
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed
      .slice(eqIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    map.set(key, val);
  }
  return map;
}

function upsertEnvVar(filePath, key, value) {
  const line = `${key}=${value}`;
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, `${line}\n`, "utf8");
    return;
  }
  const content = fs.readFileSync(filePath, "utf8");
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  let replaced = false;
  const updated = lines.map((existing) => {
    if (existing.trimStart().startsWith(`${key}=`)) {
      replaced = true;
      return line;
    }
    return existing;
  });

  if (!replaced) {
    if (updated.length > 0 && updated[updated.length - 1] === "") {
      updated.splice(updated.length - 1, 0, line);
    } else {
      updated.push(line);
    }
  }

  let output = updated.join(eol);
  if (!output.endsWith(eol)) {
    output += eol;
  }
  fs.writeFileSync(filePath, output, "utf8");
}

function assertTestKey(envMap) {
  const key = (
    envMap.get("STRIPE_SECRET_KEY") ??
    process.env.STRIPE_SECRET_KEY ??
    ""
  ).trim();

  if (!key) {
    console.error(
      "Error: STRIPE_SECRET_KEY is not set in .env.local. Add a sandbox key starting with sk_test_ first."
    );
    process.exit(1);
  }
  if (!key.startsWith("sk_test_")) {
    console.error(
      "Safety refusal: STRIPE_SECRET_KEY must start with sk_test_. Refusing to run with a non-sandbox key."
    );
    process.exit(1);
  }
}

function runStripePrintSecret() {
  const candidates =
    process.platform === "win32"
      ? [
          path.resolve(process.cwd(), "node_modules", ".bin", "stripe.cmd"),
          "stripe.exe",
          "stripe",
        ]
      : [
          path.resolve(process.cwd(), "node_modules", ".bin", "stripe"),
          "stripe",
        ];

  let lastError;
  for (const bin of candidates) {
    if (bin.includes(path.sep) && !fs.existsSync(bin)) {
      continue;
    }
    try {
      const stdout = execFileSync(bin, ["listen", "--print-secret"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        shell: process.platform === "win32" && bin.endsWith(".cmd"),
      });
      return stdout.trim();
    } catch (err) {
      lastError = err;
    }
  }

  const stderr =
    lastError && typeof lastError === "object" && "stderr" in lastError
      ? String(lastError.stderr ?? "").trim()
      : "";
  console.error(
    "Error: Could not run `stripe listen --print-secret`. Ensure the Stripe CLI is installed and you have run `stripe login`."
  );
  if (stderr) {
    console.error(stderr);
  }
  process.exit(1);
}

const envMap = readEnvMap(ENV_LOCAL_PATH);
assertTestKey(envMap);

const secret = runStripePrintSecret();
if (!secret.startsWith("whsec_")) {
  console.error(
    "Error: Stripe CLI did not return a valid webhook signing secret (expected whsec_...)."
  );
  process.exit(1);
}

upsertEnvVar(ENV_LOCAL_PATH, "STRIPE_WEBHOOK_SECRET", secret);
console.log(
  "Saved STRIPE_WEBHOOK_SECRET to .env.local (value redacted for security)."
);
