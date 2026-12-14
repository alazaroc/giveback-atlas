/**
 * Best-effort, per-instance fixed-window limiter. It protects upstream APIs and the free-plan allowances
 * from bursts; it is not a security boundary (instances don't share state).
 */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  take(key: string, now = Date.now()): { ok: boolean; retryAfterSeconds: number } {
    if (this.hits.size > 5_000) this.prune(now);
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return { ok: true, retryAfterSeconds: 0 };
    }
    if (entry.count >= this.limit) return { ok: false, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
    entry.count += 1;
    return { ok: true, retryAfterSeconds: 0 };
  }

  private prune(now: number) {
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
  }
}

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}
