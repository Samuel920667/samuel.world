// Small in-memory sliding-window limiter. On Vercel each server instance keeps its own
// counters, so this is a best-effort brake against spam, not a hard guarantee.
type Bucket = number[];
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return true;
}

/**
 * The visitor's IP. Prefers headers that Vercel sets itself (visitors can't fake them),
 * then falls back to the first x-forwarded-for entry for local and other hosts.
 */
export function clientIp(req: Request): string {
  const trusted = req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-real-ip");
  const fwd = req.headers.get("x-forwarded-for");
  const ip = (trusted?.split(",")[0] || fwd?.split(",")[0] || "local").trim();
  return ip.slice(0, 64); // keep keys bounded
}

export function resetRateLimits() {
  buckets.clear();
}
