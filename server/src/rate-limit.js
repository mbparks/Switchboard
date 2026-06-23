// rate-limit.js — tiny in-memory fixed-window limiter.
//
// Good enough for a single-node hobby board. For multi-node you'd move the
// counter to Redis, but the interface would stay the same.

const buckets = new Map(); // key -> { count, resetAt }

export function makeLimiter({ windowMs, max }) {
  return function check(key) {
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + windowMs };
      buckets.set(key, b);
    }
    b.count += 1;
    const remaining = Math.max(0, max - b.count);
    return { ok: b.count <= max, remaining, retryAfter: Math.ceil((b.resetAt - now) / 1000) };
  };
}

// Periodically drop expired buckets so the Map doesn't grow unbounded.
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}, 60_000);
sweep.unref?.();

// Express middleware wrapper keyed by client ip + the acting handle.
export function rateLimit(limiter) {
  return (req, res, next) => {
    const key = (req.ip || "ip") + ":" + (req.handle || "anon");
    const r = limiter(key);
    res.set("X-RateLimit-Remaining", String(r.remaining));
    if (!r.ok) {
      res.set("Retry-After", String(r.retryAfter));
      return res.status(429).json({ error: "slow down — too many posts in a short window" });
    }
    next();
  };
}
