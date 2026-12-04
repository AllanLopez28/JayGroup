#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENV_LOCAL_PATH = path.resolve(process.cwd(), ".env.local");

function readSecretKey() {
  if (fs.existsSync(ENV_LOCAL_PATH)) {
    const content = fs.readFileSync(ENV_LOCAL_PATH, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }
      if (trimmed.startsWith("STRIPE_SECRET_KEY=")) {
        return trimmed
          .slice("STRIPE_SECRET_KEY=".length)
          .trim()
          .replace(/^["']|["']$/g, "");
      }
    }
  }
  return (process.env.STRIPE_SECRET_KEY ?? "").trim();
}

const key = readSecretKey();
if (!key) {
  console.error(
    "Error: STRIPE_SECRET_KEY is not set in .env.local. Add a sandbox key starting with sk_test_ first."
  );
  process.exit(1);
}
if (!key.startsWith("sk_test_")) {
  console.error(
    "Safety refusal: STRIPE_SECRET_KEY must start with sk_test_. Refusing to forward webhooks with a non-sandbox key."
  );
  process.exit(1);
}

const localBin = path.resolve(
  process.cwd(),
  "node_modules",
  ".bin",
  process.platform === "win32" ? "stripe.cmd" : "stripe"
);
const bin = fs.existsSync(localBin) ? localBin : "stripe";

const child = spawn(
  bin,
  ["listen", "--forward-to", "localhost:3000/api/stripe/webhook"],
  {
    stdio: "inherit",
    shell: process.platform === "win32" && bin.endsWith(".cmd"),
  }
);

child.on("exit", (code) => {
  process.exit(code ?? 0);
});

child.on("error", (err) => {
  console.error(
    "Error starting Stripe CLI listener. Ensure the Stripe CLI is installed and you have run `stripe login`.",
    err.message
  );
  process.exit(1);
});
