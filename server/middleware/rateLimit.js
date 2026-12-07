/**
 * In-memory sliding window rate limiter for authentication & OTP endpoints.
 */
export function createRateLimiter({ windowMs, maxRequests, keyFn, message }) {
  const hits = new Map();

  // Periodic cleanup of expired buckets
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const valid = timestamps.filter(ts => now - ts < windowMs);
      if (valid.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, valid);
      }
    }
  }, Math.max(windowMs, 60000));
  if (cleanupTimer.unref) cleanupTimer.unref();

  return (req, res, next) => {
    const now = Date.now();
    const rawKey = keyFn ? keyFn(req) : (req.ip || req.socket?.remoteAddress || 'unknown');
    const key = String(rawKey || 'unknown');

    const prev = (hits.get(key) || []).filter(ts => now - ts < windowMs);
    if (prev.length >= maxRequests) {
      const oldest = prev[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: message || `Too many attempts. Please try again in ${retryAfterSeconds} seconds.`,
        retryAfterSeconds
      });
    }

    prev.push(now);
    hits.set(key, prev);
    next();
  };
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyFn: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const id = String(req.body?.identifier || '').trim().toLowerCase();
    return `login:${ip}:${id}`;
  },
  message: 'Too many login attempts. Please wait 15 minutes before trying again.'
});

export const otpSendRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 6,
  keyFn: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const target = String(req.body?.userId || req.body?.identifier || '').trim().toLowerCase();
    return `otp-send:${ip}:${target}`;
  },
  message: 'Too many OTP requests. Please wait before requesting another verification code.'
});

export const otpVerifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 12,
  keyFn: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    return `otp-verify:${ip}`;
  },
  message: 'Too many verification attempts. Please wait 15 minutes and try again.'
});
