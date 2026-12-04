#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import Stripe from "stripe";

const ENV_LOCAL_PATH = path.resolve(process.cwd(), ".env.local");
const BRAND_DIR = path.resolve(process.cwd(), "public", "brand");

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

function resolveBrandSource() {
  const preferred = [
    path.join(BRAND_DIR, "presentacion-12.png"),
    path.join(BRAND_DIR, "blanco-12.png"),
  ];
  for (const candidate of preferred) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `No brand logo found in ${BRAND_DIR}. Expected presentacion-12.png or blanco-12.png.`
  );
}

async function buildLogoPng(sourcePath) {
  return sharp(sourcePath)
    .trim()
    .resize({ width: 512, height: 256, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function buildIconPng(sourcePath) {
  // Crop the architectural bars mark on the left of presentacion-12.png into a 256x256 square PNG.
  const meta = await sharp(sourcePath).metadata();
  const width = meta.width ?? 2396;
  const height = meta.height ?? 1295;
  const extractWidth = Math.floor(width * 0.32);

  // Extract first into a buffer so sharp does not reorder trim() ahead of extract().
  const croppedBuffer = await sharp(sourcePath)
    .extract({ left: 0, top: 0, width: extractWidth, height })
    .toBuffer();

  const markBuffer = await sharp(croppedBuffer).trim().toBuffer();

  return sharp(markBuffer)
    .resize(200, 200, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .extend({
      top: 28,
      bottom: 28,
      left: 28,
      right: 28,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function main() {
  const envMap = readEnvMap(ENV_LOCAL_PATH);
  const secretKey = (
    envMap.get("STRIPE_SECRET_KEY") ??
    process.env.STRIPE_SECRET_KEY ??
    ""
  ).trim();

  if (!secretKey) {
    console.error(
      "Error: STRIPE_SECRET_KEY is not set in .env.local. Add a sandbox key starting with sk_test_ first."
    );
    process.exit(1);
  }
  if (!secretKey.startsWith("sk_test_")) {
    console.error(
      "Safety refusal: STRIPE_SECRET_KEY must start with sk_test_. Refusing to run with a non-sandbox key."
    );
    process.exit(1);
  }

  const existingLogo = (envMap.get("STRIPE_BRAND_LOGO_FILE") ?? "").trim();
  const existingIcon = (envMap.get("STRIPE_BRAND_ICON_FILE") ?? "").trim();

  if (existingLogo && existingIcon) {
    console.log(
      `Stripe brand assets already configured (logo=${existingLogo}, icon=${existingIcon}). Nothing to upload.`
    );
    return;
  }

  const stripe = new Stripe(secretKey, {
    appInfo: { name: "JayGroup Resident Portal" },
  });

  const sourcePath = resolveBrandSource();

  if (!existingLogo) {
    const logoBuffer = await buildLogoPng(sourcePath);
    const logoFile = await stripe.files.create({
      purpose: "business_logo",
      file: {
        data: logoBuffer,
        name: "the-jay-group-logo.png",
        type: "image/png",
      },
    });
    upsertEnvVar(ENV_LOCAL_PATH, "STRIPE_BRAND_LOGO_FILE", logoFile.id);
    console.log(`Uploaded business_logo -> ${logoFile.id}`);
  } else {
    console.log(`Keeping existing STRIPE_BRAND_LOGO_FILE=${existingLogo}`);
  }

  if (!existingIcon) {
    const iconBuffer = await buildIconPng(sourcePath);
    const iconFile = await stripe.files.create({
      purpose: "business_icon",
      file: {
        data: iconBuffer,
        name: "the-jay-group-icon.png",
        type: "image/png",
      },
    });
    upsertEnvVar(ENV_LOCAL_PATH, "STRIPE_BRAND_ICON_FILE", iconFile.id);
    console.log(`Uploaded business_icon -> ${iconFile.id}`);
  } else {
    console.log(`Keeping existing STRIPE_BRAND_ICON_FILE=${existingIcon}`);
  }

  console.log("Updated .env.local with Stripe brand file IDs.");
}

main().catch((err) => {
  console.error(
    "Stripe brand setup failed:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
