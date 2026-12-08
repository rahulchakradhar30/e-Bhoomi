import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import {
  createSignedSessionCookieValue,
  DEMO_SESSION_COOKIE_NAME,
  getClientIp,
  hashSessionSecret,
  parseDeviceInfo,
  resolveApproximateIpLocation,
  verifyDemoPassword,
} from '@/lib/demo/demoCrypto';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';
import {
  DEFAULT_DEMO_FEATURES,
  DemoAccountRecord,
  DemoSessionRecord,
} from '@/types/demo';

const DEMO_SESSION_TTL_MS = parseInt(
  process.env.DEMO_SESSION_TTL_MS || String(30 * 60 * 1000),
  10
); // 30 minutes default

// Brute-force & rate limiting store: max 5 failed attempts per IP+username per 5 minutes
const loginAttemptMap = new Map<string, { failures: number; windowStart: number; lockedUntil?: number }>();
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;
const LOCKOUT_MS = 5 * 60 * 1000;

function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttemptMap.get(key);
  if (!entry) return { allowed: true };

  if (entry.lockedUntil && now < entry.lockedUntil) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (now - entry.windowStart > ATTEMPT_WINDOW_MS) {
    loginAttemptMap.delete(key);
    return { allowed: true };
  }
  return { allowed: true };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = loginAttemptMap.get(key);
  if (!entry || now - entry.windowStart > ATTEMPT_WINDOW_MS) {
    loginAttemptMap.set(key, { failures: 1, windowStart: now });
    return;
  }
  entry.failures++;
  if (entry.failures >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
  }
}

export async function POST(req: NextRequest) {
  const ipAddress = getClientIp(req);
  const userAgent = req.headers.get('user-agent') || '';

  try {
    const body = await req.json();
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    const rawPassword = typeof body?.password === 'string' ? body.password : '';

    if (!rawUsername || !rawPassword) {
      return NextResponse.json(
        { error: 'Demo User ID and password are required.' },
        { status: 400 }
      );
    }

    const usernameLower = rawUsername.toLowerCase();
    const rateKey = `${ipAddress}:${usernameLower}`;
    const rateCheck = checkLoginRateLimit(rateKey);

    if (!rateCheck.allowed) {
      await logDemoAuditEvent({
        category: 'AUTH_SESSION',
        action: 'LOGIN_RATE_LIMITED',
        description: `Too many failed login attempts for demo username "${rawUsername}".`,
        actorType: 'DEMO_USER',
        actorId: usernameLower,
        actorName: rawUsername,
        targetUsername: rawUsername,
        ipAddress,
        result: 'FAILURE',
      });
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Please wait ${rateCheck.retryAfterSec} seconds before retrying.`,
        },
        { status: 429 }
      );
    }

    const snap = await adminDb
      .collection('demoAccounts')
      .where('usernameLower', '==', usernameLower)
      .limit(1)
      .get();

    if (snap.empty) {
      recordFailedAttempt(rateKey);
      await logDemoAuditEvent({
        category: 'AUTH_SESSION',
        action: 'LOGIN_FAILURE',
        description: `Failed demo login attempt for unknown username "${rawUsername}".`,
        actorType: 'DEMO_USER',
        actorId: usernameLower,
        actorName: rawUsername,
        targetUsername: rawUsername,
        ipAddress,
        result: 'FAILURE',
      });
      return NextResponse.json({ error: 'Invalid Demo User ID or password.' }, { status: 401 });
    }

    const accountDoc = snap.docs[0];
    const account = accountDoc.data() as DemoAccountRecord & { passwordHash: string };

    if (account.status !== 'ACTIVE') {
      await logDemoAuditEvent({
        category: 'AUTH_SESSION',
        action: 'LOGIN_FAILURE',
        description: `Blocked login attempt for inactive demo account "${account.username}".`,
        actorType: 'DEMO_USER',
        actorId: account.id,
        actorName: account.username,
        targetDemoAccountId: account.id,
        targetUsername: account.username,
        ipAddress,
        result: 'FAILURE',
        metadata: { reason: 'ACCOUNT_INACTIVE' },
      });
      return NextResponse.json(
        { error: 'This demo account is currently inactive. Contact your administrator.' },
        { status: 403 }
      );
    }

    const passwordValid = verifyDemoPassword(rawPassword, account.passwordHash);
    if (!passwordValid) {
      recordFailedAttempt(rateKey);
      await logDemoAuditEvent({
        category: 'AUTH_SESSION',
        action: 'LOGIN_FAILURE',
        description: `Invalid password provided for demo account "${account.username}".`,
        actorType: 'DEMO_USER',
        actorId: account.id,
        actorName: account.username,
        targetDemoAccountId: account.id,
        targetUsername: account.username,
        ipAddress,
        result: 'FAILURE',
      });
      return NextResponse.json({ error: 'Invalid Demo User ID or password.' }, { status: 401 });
    }

    // Clear rate-limit counter on success
    loginAttemptMap.delete(rateKey);

    // Create isolated server-side session
    const sessionId = `DSESS-${crypto.randomUUID()}`;
    const rawSecret = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionSecret(rawSecret);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + DEMO_SESSION_TTL_MS).toISOString();
    const location = await resolveApproximateIpLocation(ipAddress);
    const deviceInfo = parseDeviceInfo(userAgent);

    const sessionRecord: DemoSessionRecord & { tokenHash: string } = {
      sessionId,
      tokenHash,
      demoAccountId: account.id,
      username: account.username,
      status: 'ACTIVE',
      createdAt: now.toISOString(),
      expiresAt,
      lastActivityAt: now.toISOString(),
      ipAddress,
      userAgent: userAgent.slice(0, 300),
      deviceInfo,
      location,
    };

    await adminDb.collection('demoSessions').doc(sessionId).set(sessionRecord);
    await accountDoc.ref.update({
      lastLoginAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });

    await logDemoAuditEvent({
      category: 'AUTH_SESSION',
      action: 'LOGIN_SUCCESS',
      description: `Demo user "${account.username}" logged in from ${location.city}, ${location.region}, ${location.country} (approximate IP-based).`,
      actorType: 'DEMO_USER',
      actorId: account.id,
      actorName: account.username,
      targetDemoAccountId: account.id,
      targetUsername: account.username,
      sessionId,
      ipAddress,
      result: 'SUCCESS',
      metadata: {
        city: location.city,
        region: location.region,
        country: location.country,
        deviceInfo,
      },
    });

    const cookieValue = createSignedSessionCookieValue(sessionId, rawSecret);
    const response = NextResponse.json({
      success: true,
      demoUser: {
        id: account.id,
        username: account.username,
        displayName: account.displayName || account.username,
        sessionId,
        expiresAt,
        allowedFeatures: {
          ...DEFAULT_DEMO_FEATURES,
          ...(account.allowedFeatures || {}),
        },
      },
    });

    response.cookies.set(DEMO_SESSION_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: Math.floor(DEMO_SESSION_TTL_MS / 1000),
    });

    return response;
  } catch (err: any) {
    console.error('[demo/auth/login] Error:', err);
    return NextResponse.json(
      { error: 'Unable to process demo login. Please try again.' },
      { status: 500 }
    );
  }
}
