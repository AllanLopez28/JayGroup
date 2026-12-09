// Server error logging without secrets or personal data: only a tag, the error class and
// a short code. Database driver messages (which can echo query parameters) are never printed.

export function logError(tag: string, err: unknown, extra?: Record<string, string | number | boolean | null | undefined>): void {
  const e = err as { name?: unknown; code?: unknown } | null;
  const name = e && typeof e.name === "string" ? e.name : typeof err;
  const code = e && (typeof e.code === "string" || typeof e.code === "number") ? String(e.code) : undefined;
  console.error(`[${tag}]`, { error: name, ...(code ? { code } : {}), ...(extra ?? {}) });
}
