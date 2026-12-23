/**
 * e-Bhoomi — Admin Email OTP API
 *
 * POST /api/auth/admin-otp  — Verify email+password, generate OTP, send via email
 * PUT  /api/auth/admin-otp  — Verify submitted OTP against Firestore store
 */

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { adminAuth, adminDb } from '@/lib/firebase/admin-init';
import { sendAdminOtpEmail } from '@/lib/email/emailService';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';
import { getClientIp } from '@/lib/demo/demoCrypto';
import { enforceIpRateLimit } from '@/lib/security/rateLimiter';

const OTP_TTL_SECONDS = 300; // 5 minutes
const WINDOW_15_MIN_MS = 15 * 60 * 1000;

function generateOtp(): string {
  return crypto.randomInt(100000, 999999).toString();
}

function hashAdminOtp(uid: string, otp: string): string {
  return crypto.createHash('sha256').update(`${uid}:${otp}`).digest('hex');
}

// ─────────────────────────────────────────────────────────────────────────────
// POST — Step 1: validate email+password, issue OTP, send email
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(request: NextRequest) {
  const limited = enforceIpRateLimit(request, 'admin-otp:send', {
    maxRequests: 5,
    windowMs: WINDOW_15_MIN_MS,
    cooldownMs: 30_000,
    message: 'Too many admin OTP requests. Please wait before requesting another code.',
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    const { idToken } = body as { idToken: string };

    if (!idToken) {
      return NextResponse.json(
        { code: 'otp/missing-token', message: 'Firebase ID token is required.' },
        { status: 400 }
      );
    }

    // Verify the Firebase ID token (proves email+password was valid)
    const decoded = await adminAuth.verifyIdToken(idToken);

    // Check this account is a system/state admin
    const adminSnap = await adminDb.collection('admins').doc(decoded.uid).get();
    const userSnap = await adminDb.collection('users').doc(decoded.uid).get();

    const userRole = userSnap.data()?.role;
    const isAdmin =
      adminSnap.exists ||
      userRole === 'SYSTEM_ADMIN' ||
      userRole === 'STATE_ADMIN' ||
      decoded.role === 'SYSTEM_ADMIN' ||
      decoded.role === 'STATE_ADMIN' ||
      decoded.admin === true;

    if (!isAdmin) {
      return NextResponse.json(
        { code: 'otp/forbidden', message: 'Access Denied: Not an authorized administration account.' },
        { status: 403 }
      );
    }

    const email = decoded.email;
    if (!email) {
      return NextResponse.json(
        { code: 'otp/no-email', message: 'No email address associated with this account.' },
        { status: 400 }
      );
    }

    // Generate OTP and persist it in Firestore with TTL
    const otp = generateOtp();
    const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString();

    await adminDb.collection('adminOtpSessions').doc(decoded.uid).set({
      uid: decoded.uid,
      email,
      otpHash: hashAdminOtp(decoded.uid, otp),
      expiresAt,
      attempts: 0,
      createdAt: new Date().toISOString(),
    });

    // Send OTP email
    await sendAdminOtpEmail({
      recipientEmail: email,
      recipientName: userSnap.data()?.name || 'System Administrator',
      otp,
      expiresMinutes: Math.round(OTP_TTL_SECONDS / 60),
      initiatedBy: decoded.uid,
    });

    return NextResponse.json({
      success: true,
      message: 'OTP dispatched to administrator email address.',
      email: email.replace(/(.{2}).+(@.+)/, '$1****$2'), // masked for response
      expiresIn: OTP_TTL_SECONDS,
    });
  } catch (error) {
    console.error('[Admin OTP] Error generating OTP:', error);
    return NextResponse.json(
      { code: 'otp/failed', message: error instanceof Error ? error.message : 'OTP generation failed.' },
      { status: 500 }
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PUT — Step 2: verify OTP, return success
// ─────────────────────────────────────────────────────────────────────────────
export async function PUT(request: NextRequest) {
  const limited = enforceIpRateLimit(request, 'admin-otp:verify', {
    maxRequests: 15,
    windowMs: WINDOW_15_MIN_MS,
    message: 'Too many admin OTP verification attempts. Please wait before retrying.',
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    const { idToken, otp } = body as { idToken: string; otp: string };

    if (!idToken || !otp) {
      return NextResponse.json(
        { code: 'otp/missing-fields', message: 'idToken and otp are required.' },
        { status: 400 }
      );
    }

    const decoded = await adminAuth.verifyIdToken(idToken);

    const sessionRef = adminDb.collection('adminOtpSessions').doc(decoded.uid);
    const sessionSnap = await sessionRef.get();

    if (!sessionSnap.exists) {
      return NextResponse.json(
        { code: 'otp/no-session', message: 'No active OTP session found. Please re-enter credentials.' },
        { status: 400 }
      );
    }

    const session = sessionSnap.data()!;

    // Check expiry
    if (new Date() > new Date(session.expiresAt)) {
      await sessionRef.delete();
      return NextResponse.json(
        { code: 'otp/expired', message: 'OTP has expired. Please re-enter credentials to request a new one.' },
        { status: 400 }
      );
    }

    // Rate limit: max 5 attempts
    if (session.attempts >= 5) {
      await sessionRef.delete();
      return NextResponse.json(
        { code: 'otp/max-attempts', message: 'Too many incorrect attempts. Please restart authentication.' },
        { status: 429 }
      );
    }

    if (session.otpHash !== hashAdminOtp(decoded.uid, otp.replace(/\s/g, ''))) {
      await sessionRef.update({ attempts: (session.attempts || 0) + 1 });
      return NextResponse.json(
        { code: 'otp/invalid', message: `Incorrect OTP. ${4 - session.attempts} attempt(s) remaining.` },
        { status: 400 }
      );
    }

    // OTP valid — clean up session
    await sessionRef.delete();

    // Audit log
    const auditRef = adminDb.collection('auditLogs').doc();
    await auditRef.set({
      auditId: auditRef.id,
      actorUid: decoded.uid,
      actorRole: 'SYSTEM_ADMIN',
      action: 'ADMIN_LOGIN_2FA_SUCCESS',
      targetType: 'SESSION',
      targetId: decoded.uid,
      oldValueSummary: 'N/A',
      newValueSummary: 'Admin 2FA OTP verified successfully.',
      reason: 'Admin login two-factor authentication.',
      timestamp: new Date().toISOString(),
      jurisdiction: 'SYSTEM',
    });

    await logDemoAuditEvent({
      category: 'ADMIN_ACTIVITY',
      action: 'ADMIN_LOGIN',
      description: `Administrator ${decoded.email || decoded.uid} signed in via 2FA OTP.`,
      actorType: 'ADMIN',
      actorId: decoded.uid,
      actorName: decoded.email || decoded.uid,
      ipAddress: getClientIp(request),
      result: 'SUCCESS',
    });

    return NextResponse.json({
      success: true,
      message: 'OTP verified. Access granted.',
    });
  } catch (error) {
    console.error('[Admin OTP] Error verifying OTP:', error);
    return NextResponse.json(
      { code: 'otp/verify-failed', message: error instanceof Error ? error.message : 'OTP verification failed.' },
      { status: 500 }
    );
  }
}
