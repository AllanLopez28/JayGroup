export type PaymentsMode = "mock" | "stripe";

export interface PaymentsEnv {
  paymentsMode: PaymentsMode;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  stripeBrandLogoFile?: string;
  stripeBrandIconFile?: string;
  appUrl: string;
  bookingApprovalDays: number;
}

const DEFAULT_APP_URL = "http://localhost:3000";
// TODO(client): confirm final booking approval window (in days) with The Fleet management.
export const DEFAULT_BOOKING_APPROVAL_DAYS = 5;

function readTrimmed(name: string): string | undefined {
  const raw = process.env[name];
  if (typeof raw !== "string") {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseAppUrl(raw: string | undefined): string {
  const value = (raw ?? DEFAULT_APP_URL).replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid APP_URL: "${value}". Must be a valid http(s) URL.`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Invalid APP_URL protocol: "${parsed.protocol}". Expected http: or https:.`
    );
  }
  return value;
}

function parseBookingApprovalDays(raw: string | undefined): number {
  if (!raw) {
    return DEFAULT_BOOKING_APPROVAL_DAYS;
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 30) {
    throw new Error(
      `Invalid BOOKING_APPROVAL_DAYS: "${raw}". Expected an integer between 1 and 30.`
    );
  }
  return n;
}

export function getPaymentsEnv(): PaymentsEnv {
  const stripeSecretKey = readTrimmed("STRIPE_SECRET_KEY");
  const stripeWebhookSecret = readTrimmed("STRIPE_WEBHOOK_SECRET");
  const stripeBrandLogoFile = readTrimmed("STRIPE_BRAND_LOGO_FILE");
  const stripeBrandIconFile = readTrimmed("STRIPE_BRAND_ICON_FILE");
  const allowLive = readTrimmed("PAYMENTS_ALLOW_LIVE") === "true";

  const rawMode = readTrimmed("PAYMENTS_MODE");
  let paymentsMode: PaymentsMode;
  if (!rawMode) {
    paymentsMode = stripeSecretKey ? "stripe" : "mock";
  } else if (rawMode === "mock" || rawMode === "stripe") {
    paymentsMode = rawMode;
  } else {
    throw new Error(
      `Invalid PAYMENTS_MODE: "${rawMode}". Expected "mock" or "stripe".`
    );
  }

  if (stripeSecretKey) {
    if (stripeSecretKey.startsWith("sk_live_") && !allowLive) {
      throw new Error(
        "Refusing to start with a live Stripe key (sk_live_). Sandbox mode only: use a test key (sk_test_)."
      );
    }
    if (!stripeSecretKey.startsWith("sk_test_") && !allowLive) {
      throw new Error(
        "Invalid STRIPE_SECRET_KEY: sandbox mode requires a test key starting with sk_test_."
      );
    }
  }

  if (paymentsMode === "stripe" && !stripeSecretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY is required when PAYMENTS_MODE=stripe."
    );
  }

  if (stripeWebhookSecret && !stripeWebhookSecret.startsWith("whsec_")) {
    throw new Error(
      "Invalid STRIPE_WEBHOOK_SECRET: expected a webhook signing secret starting with whsec_."
    );
  }

  return {
    paymentsMode,
    stripeSecretKey,
    stripeWebhookSecret,
    stripeBrandLogoFile,
    stripeBrandIconFile,
    appUrl: parseAppUrl(readTrimmed("APP_URL")),
    bookingApprovalDays: parseBookingApprovalDays(
      readTrimmed("BOOKING_APPROVAL_DAYS")
    ),
  };
}

export function getBookingApprovalDays(): number {
  return parseBookingApprovalDays(readTrimmed("BOOKING_APPROVAL_DAYS"));
}

export function getPaymentsMode(): PaymentsMode {
  return getPaymentsEnv().paymentsMode;
}

/* ---------------- data, storage, sessions and demo ---------------- */

export type DataMode = "db" | "memory";

/** Data adapters: "db" (Supabase Postgres) or "memory" (in-process, used by tests). */
export function getDataMode(): DataMode {
  const raw = readTrimmed("DATA_MODE") ?? "db";
  if (raw !== "db" && raw !== "memory") {
    throw new Error(`Invalid DATA_MODE: "${raw}". Expected "db" or "memory".`);
  }
  return raw;
}

function requireEnv(name: string, hint: string): string {
  const value = readTrimmed(name);
  if (!value) {
    throw new Error(`Missing ${name}. ${hint}`);
  }
  return value;
}

/** Runtime connection (Supabase transaction pooler, port 6543). Never logged. */
export function getDatabaseUrl(): string {
  const url = requireEnv(
    "DATABASE_URL",
    "Set it to the Supabase transaction pooler connection string (port 6543)."
  );
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error("Invalid DATABASE_URL: expected a postgres:// connection string.");
  }
  return url;
}

/** Migrations and seed (Supabase session pooler, port 5432). Never logged. */
export function getDirectDatabaseUrl(): string {
  const url = requireEnv(
    "DATABASE_URL_DIRECT",
    "Set it to the Supabase session pooler connection string (port 5432). Only db:* scripts use it."
  );
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error("Invalid DATABASE_URL_DIRECT: expected a postgres:// connection string.");
  }
  return url;
}

export interface StorageEnv {
  supabaseUrl: string;
  secretKey: string;
  bucket: string;
}

export function getStorageEnv(): StorageEnv {
  const supabaseUrl =
    readTrimmed("NEXT_PUBLIC_SUPABASE_URL") ?? requireEnv("NEXT_PUBLIC_SUPABASE_URL", "Set it to https://<project>.supabase.co.");
  try {
    const parsed = new URL(supabaseUrl);
    if (parsed.protocol !== "https:") throw new Error("not https");
  } catch {
    throw new Error("Invalid NEXT_PUBLIC_SUPABASE_URL: expected https://<project>.supabase.co.");
  }
  const secretKey = requireEnv(
    "SUPABASE_SECRET_KEY",
    "Set it to the sb_secret_… key (server only, never NEXT_PUBLIC_)."
  );
  if (secretKey.startsWith("sb_publishable_")) {
    throw new Error("SUPABASE_SECRET_KEY must be a secret key (sb_secret_…), not the publishable key.");
  }
  return {
    supabaseUrl: supabaseUrl.replace(/\/+$/, ""),
    secretKey,
    bucket: readTrimmed("STORAGE_BUCKET") ?? "jaygroup-files",
  };
}

/** HMAC key for the resident and staff session cookies (32+ bytes). */
export function getSessionSecret(): string {
  const secret = requireEnv(
    "SESSION_SECRET",
    "Generate 32+ random bytes, e.g. `node -e \"console.log(require('crypto').randomBytes(32).toString('base64url'))\"`."
  );
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("SESSION_SECRET must be at least 32 bytes long.");
  }
  return secret;
}

/**
 * Demo profiles, Demo tools and reset. Off in production unless DEMO_MODE=true;
 * defaults to on outside production so local development keeps working.
 */
export function isDemoMode(): boolean {
  const raw = readTrimmed("DEMO_MODE");
  if (raw === undefined) {
    return process.env.NODE_ENV !== "production";
  }
  return raw === "true";
}
