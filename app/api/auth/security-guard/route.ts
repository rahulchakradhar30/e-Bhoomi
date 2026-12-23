import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getRateLimitIp } from '@/lib/security/rateLimiter';
import { adminDb } from '@/lib/firebase/admin-init';

const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_LOGIN_FAILURES_PER_ID = 5;
const MAX_LOGIN_FAILURES_PER_IP = 15;

interface FailureRecord {
  count: number;
  firstFailureAt: number;
  lockedUntil: number;
}

const idFailures = new Map<string, FailureRecord>();
const ipFailures = new Map<string, FailureRecord>();

function isLocked(map: Map<string, FailureRecord>, key: string): { locked: boolean; retryAfterSeconds: number } {
  const rec = map.get(key);
  if (!rec) return { locked: false, retryAfterSeconds: 0 };

  const now = Date.now();
  if (rec.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.ceil((rec.lockedUntil - now) / 1000),
    };
  }

  if (now - rec.firstFailureAt > LOCKOUT_WINDOW_MS) {
    map.delete(key);
  }
  return { locked: false, retryAfterSeconds: 0 };
}

function recordFailure(
  map: Map<string, FailureRecord>,
  key: string,
  maxFailures: number
): { locked: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const existing = map.get(key);

  if (!existing || now - existing.firstFailureAt > LOCKOUT_WINDOW_MS) {
    map.set(key, { count: 1, firstFailureAt: now, lockedUntil: 0 });
    return { locked: false, remaining: maxFailures - 1, retryAfterSeconds: 0 };
  }

  existing.count += 1;
  if (existing.count >= maxFailures) {
    existing.lockedUntil = now + LOCKOUT_WINDOW_MS;
    return {
      locked: true,
      remaining: 0,
      retryAfterSeconds: Math.ceil(LOCKOUT_WINDOW_MS / 1000),
    };
  }

  return {
    locked: false,
    remaining: Math.max(0, maxFailures - existing.count),
    retryAfterSeconds: 0,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { action, loginId } = body as {
      action?: 'CHECK_LOGIN' | 'REPORT_FAILURE' | 'REPORT_SUCCESS' | 'CHECK_FORGOT_PASSWORD';
      loginId?: string;
    };

    const ip = getRateLimitIp(request);
    const cleanId = (loginId || '').trim().toLowerCase();

    if (action === 'CHECK_LOGIN') {
      const ipLock = isLocked(ipFailures, ip);
      if (ipLock.locked) {
        return NextResponse.json(
          {
            allowed: false,
            error: `Too many failed login attempts from this network. Account access temporarily locked for ${Math.ceil(ipLock.retryAfterSeconds / 60)} minute(s).`,
            retryAfterSeconds: ipLock.retryAfterSeconds,
          },
          { status: 429, headers: { 'Retry-After': String(ipLock.retryAfterSeconds) } }
        );
      }

      if (cleanId) {
        const idLock = isLocked(idFailures, cleanId);
        if (idLock.locked) {
          return NextResponse.json(
            {
              allowed: false,
              error: `Account temporarily locked due to multiple failed sign-in attempts. Retry in ${Math.ceil(idLock.retryAfterSeconds / 60)} minute(s).`,
              retryAfterSeconds: idLock.retryAfterSeconds,
            },
            { status: 429, headers: { 'Retry-After': String(idLock.retryAfterSeconds) } }
          );
        }
      }

      return NextResponse.json({ allowed: true });
    }

    if (action === 'REPORT_FAILURE') {
      const ipRes = recordFailure(ipFailures, ip, MAX_LOGIN_FAILURES_PER_IP);
      const idRes = cleanId
        ? recordFailure(idFailures, cleanId, MAX_LOGIN_FAILURES_PER_ID)
        : { locked: false, remaining: MAX_LOGIN_FAILURES_PER_ID, retryAfterSeconds: 0 };

      if (ipRes.locked || idRes.locked) {
        const waitSec = Math.max(ipRes.retryAfterSeconds, idRes.retryAfterSeconds);
        // Best-effort security audit log
        try {
          const ref = adminDb.collection('auditLogs').doc();
          await ref.set({
            auditId: ref.id,
            actorRole: 'SECURITY_GUARD',
            action: 'AUTH_BRUTE_FORCE_LOCKOUT',
            targetType: 'LOGIN_ID',
            targetId: cleanId || ip,
            newValueSummary: `Login locked for ${Math.ceil(waitSec / 60)}m after repeated failures (IP: ${ip})`,
            timestamp: new Date().toISOString(),
          });
        } catch {
          // Non-fatal
        }

        return NextResponse.json(
          {
            locked: true,
            remainingAttempts: 0,
            error: `Account temporarily locked due to repeated failed attempts. Try again in ${Math.ceil(waitSec / 60)} minute(s).`,
            retryAfterSeconds: waitSec,
          },
          { status: 429, headers: { 'Retry-After': String(waitSec) } }
        );
      }

      return NextResponse.json({
        locked: false,
        remainingAttempts: idRes.remaining,
      });
    }

    if (action === 'REPORT_SUCCESS') {
      if (cleanId) {
        idFailures.delete(cleanId);
      }
      return NextResponse.json({ cleared: true });
    }

    if (action === 'CHECK_FORGOT_PASSWORD') {
      const ipLimit = checkRateLimit(`forgot-pwd:ip:${ip}`, {
        maxRequests: 6,
        windowMs: LOCKOUT_WINDOW_MS,
        cooldownMs: 30_000,
      });
      if (!ipLimit.allowed) {
        return NextResponse.json(
          {
            allowed: false,
            error: `Too many password recovery requests. Please wait ${ipLimit.retryAfterSeconds}s before trying again.`,
            retryAfterSeconds: ipLimit.retryAfterSeconds,
          },
          { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
        );
      }

      if (cleanId) {
        const idLimit = checkRateLimit(`forgot-pwd:id:${cleanId}`, {
          maxRequests: 3,
          windowMs: LOCKOUT_WINDOW_MS,
          cooldownMs: 60_000,
        });
        if (!idLimit.allowed) {
          return NextResponse.json(
            {
              allowed: false,
              error: `Password reset cooldown active for this ID. Please wait ${idLimit.retryAfterSeconds}s.`,
              retryAfterSeconds: idLimit.retryAfterSeconds,
            },
            { status: 429, headers: { 'Retry-After': String(idLimit.retryAfterSeconds) } }
          );
        }
      }

      return NextResponse.json({ allowed: true });
    }

    return NextResponse.json({ error: 'Invalid security guard action.' }, { status: 400 });
  } catch (err) {
    console.error('[Auth Security Guard] Error:', err);
    return NextResponse.json({ allowed: true });
  }
}
