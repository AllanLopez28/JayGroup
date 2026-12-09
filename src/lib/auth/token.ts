// Signed session tokens: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
// Web Crypto only, so the same code runs in the proxy and in Server Components.

export interface ResidentTokenPayload {
  k: "resident";
  /** Resident ref (e.g. "dr"). */
  sub: string;
  /** Expiry, epoch seconds. */
  exp: number;
  /** Staff ref when a staff member is previewing the portal (read-only). */
  va?: string;
}

export interface StaffTokenPayload {
  k: "staff";
  /** Staff ref (e.g. "SU-1"). */
  sub: string;
  exp: number;
}

/** Permission to finalize one browser upload: the server-chosen storage key and its declared type. */
export interface UploadTokenPayload {
  k: "upload";
  /** Storage key the browser was allowed to write. */
  sub: string;
  exp: number;
  mime: string;
  /** Declared size in bytes (checked again against the stored object). */
  size: number;
  /** "staff:<ref>" or "resident:<ref>": only the same person can finalize it. */
  owner: string;
}

export type TokenPayload = ResidentTokenPayload | StaffTokenPayload | UploadTokenPayload;

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  try {
    const s = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signToken(payload: TokenPayload, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

/** Returns the payload only if the signature is valid, the kind matches and it has not expired. */
export async function verifyToken<K extends TokenPayload["k"]>(
  token: string | undefined | null,
  secret: string,
  kind: K
): Promise<Extract<TokenPayload, { k: K }> | null> {
  if (!token || token.length > 2048) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const sigBytes = fromB64url(sig);
  if (!sigBytes) return null;
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), sigBytes as BufferSource, enc.encode(body));
  if (!ok) return null;
  const raw = fromB64url(body);
  if (!raw) return null;
  try {
    const payload = JSON.parse(dec.decode(raw)) as TokenPayload;
    if (payload.k !== kind || typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp * 1000 <= Date.now()) return null;
    return payload as Extract<TokenPayload, { k: K }>;
  } catch {
    return null;
  }
}

export const RESIDENT_COOKIE = "jg_session";
export const RESIDENT_COOKIE_PATH = "/resident-portal";
export const STAFF_COOKIE = "jg_staff_session";
export const STAFF_COOKIE_PATH = "/admin";
