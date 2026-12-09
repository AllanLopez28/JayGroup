// Validates a ?next= redirect target: internal path under the given prefix only.

export function safeNextPath(raw: unknown, prefix: string, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const v = raw.trim();
  if (
    !(v === prefix || v.startsWith(`${prefix}/`) || v.startsWith(`${prefix}?`)) ||
    v.includes("//") ||
    v.includes("\\") ||
    /[\u0000-\u001f]/.test(v) ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(v)
  ) {
    return fallback;
  }
  return v;
}
