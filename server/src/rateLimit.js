function createRateLimiter({ windowMs, max, now = Date.now } = {}) {
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('rate limit windowMs must be a positive number');
  }
  if (!Number.isInteger(max) || max <= 0) {
    throw new Error('rate limit max must be a positive integer');
  }

  const buckets = new Map();

  return function rateLimit(req, res, next) {
    const ts = now();
    const key = req.ip || 'unknown';
    let bucket = buckets.get(key);

    if (!bucket || ts - bucket.start >= windowMs) {
      bucket = { start: ts, count: 0 };
      buckets.set(key, bucket);
      if (buckets.size > 5000) {
        for (const [ip, item] of buckets) {
          if (ts - item.start >= windowMs) buckets.delete(ip);
        }
      }
    }

    bucket.count += 1;
    const remaining = Math.max(0, max - bucket.count);
    res.set('RateLimit-Limit', String(max));
    res.set('RateLimit-Remaining', String(remaining));

    if (bucket.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.start + windowMs - ts) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        ok: false,
        errors: { request: 'Слишком много запросов, попробуйте позже' },
      });
    }

    return next();
  };
}

module.exports = { createRateLimiter };
