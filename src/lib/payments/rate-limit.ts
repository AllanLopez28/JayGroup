const MAX_CHECKOUTS_PER_WINDOW = 5;
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes

const globalForRateLimit = globalThis as unknown as {
  __jayGroupCheckoutRateLimit?: Map<string, number[]>;
};

function getRateLimitMap(): Map<string, number[]> {
  if (!globalForRateLimit.__jayGroupCheckoutRateLimit) {
    globalForRateLimit.__jayGroupCheckoutRateLimit = new Map<string, number[]>();
  }
  return globalForRateLimit.__jayGroupCheckoutRateLimit;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
}

export function checkCheckoutRateLimit(
  residentId: string,
  nowMs = Date.now()
): RateLimitResult {
  const map = getRateLimitMap();
  const cutoff = nowMs - WINDOW_MS;
  const recent = (map.get(residentId) ?? []).filter((ts) => ts > cutoff);

  if (recent.length >= MAX_CHECKOUTS_PER_WINDOW) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + WINDOW_MS - nowMs) / 1000)
    );
    map.set(residentId, recent);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(nowMs);
  map.set(residentId, recent);
  return {
    allowed: true,
    remaining: MAX_CHECKOUTS_PER_WINDOW - recent.length,
  };
}

export function resetCheckoutRateLimit(): void {
  getRateLimitMap().clear();
}
