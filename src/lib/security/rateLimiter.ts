import { NextRequest } from 'next/server';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

interface RateLimitBucket {
  count: number;
  windowStart: number;
  lastRequestAt: number;
}

const buckets = new Map<string, RateLimitBucket>();

/**
 * Extracts client IP from standard proxy headers or falls back to 'unknown'.
 */
export function getRateLimitIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Sliding/fixed-window rate limiter with optional minimum cooldown between requests.
 */
export function checkRateLimit(
  key: string,
  options: {
    maxRequests: number;
    windowMs: number;
    cooldownMs?: number;
  }
): RateLimitResult {
  const now = Date.now();

  // Opportunistic cleanup to keep memory bounded
  if (buckets.size > 1000) {
    for (const [k, v] of buckets.entries()) {
      if (now - v.windowStart > options.windowMs * 2) {
        buckets.delete(k);
      }
    }
  }

  const existing = buckets.get(key);
  if (!existing || now - existing.windowStart >= options.windowMs) {
    buckets.set(key, { count: 1, windowStart: now, lastRequestAt: now });
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, options.maxRequests - 1),
    };
  }

  if (options.cooldownMs && now - existing.lastRequestAt < options.cooldownMs) {
    const retryAfterSeconds = Math.ceil((options.cooldownMs - (now - existing.lastRequestAt)) / 1000);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, retryAfterSeconds),
      remaining: Math.max(0, options.maxRequests - existing.count),
    };
  }

  if (existing.count >= options.maxRequests) {
    const retryAfterSeconds = Math.ceil((options.windowMs - (now - existing.windowStart)) / 1000);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, retryAfterSeconds),
      remaining: 0,
    };
  }

  existing.count += 1;
  existing.lastRequestAt = now;
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, options.maxRequests - existing.count),
  };
}
