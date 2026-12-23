import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { adminDb } from '@/lib/firebase/admin-init';
import { sendAadhaarKycOtpEmail } from '@/lib/email/emailService';
import { checkRateLimit, getRateLimitIp } from '@/lib/security/rateLimiter';

const OTP_TTL_SECONDS = 600; // 10 minutes
const MAX_ATTEMPTS = 5;
const WINDOW_15_MIN_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;

interface KycOtpSession {
  sessionId: string;
  caseId: string;
  maskedAadhaar: string;
  email: string;
  maskedEmail: string;
  citizenName: string;
  surveyNumber?: string;
  otpHash: string;
  expiresAt: string;
  attempts: number;
  createdAt: string;
}

// In-memory fallback store if Firestore Admin SDK is unconfigured in local/demo environments
const memorySessions = new Map<string, KycOtpSession>();

function hashOtp(sessionId: string, otp: string): string {
  return crypto.createHash('sha256').update(`${sessionId}:${otp}`).digest('hex');
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(3, local.length - visible.length))}@${domain}`;
}

function maskAadhaar(digits: string): string {
  return `XXXX XXXX ${digits.slice(-4)}`;
}

function isValidAadhaarDigits(digits: string): boolean {
  if (!/^\d{12}$/.test(digits)) return false;
  // Reject trivial repeated-digit strings like 000000000000 or 111111111111
  if (/^(\d)\1{11}$/.test(digits)) return false;
  return true;
}

async function saveSession(session: KycOtpSession): Promise<void> {
  memorySessions.set(session.sessionId, session);
  try {
    await adminDb.collection('kycOtpSessions').doc(session.sessionId).set(session);
  } catch (err) {
    console.warn('[Aadhaar KYC OTP] Firestore write skipped, using in-memory store:', err instanceof Error ? err.message : err);
  }
}

async function getSession(sessionId: string): Promise<KycOtpSession | null> {
  try {
    const snap = await adminDb.collection('kycOtpSessions').doc(sessionId).get();
    if (snap.exists) {
      return snap.data() as KycOtpSession;
    }
  } catch {
    // Fall back to memory store
  }
  return memorySessions.get(sessionId) || null;
}

async function updateSessionAttempts(sessionId: string, attempts: number): Promise<void> {
  const mem = memorySessions.get(sessionId);
  if (mem) mem.attempts = attempts;
  try {
    await adminDb.collection('kycOtpSessions').doc(sessionId).update({ attempts });
  } catch {
    // Ignore in fallback mode
  }
}

async function deleteSession(sessionId: string): Promise<void> {
  memorySessions.delete(sessionId);
  try {
    await adminDb.collection('kycOtpSessions').doc(sessionId).delete();
  } catch {
    // Ignore in fallback mode
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/digitization/kyc/otp — Generate & send Email OTP for Aadhaar e-KYC
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      caseId = 'DRAFT',
      aadhaarNumber,
      email,
      citizenName = 'Landowner / Citizen',
      surveyNumber,
      consentAccepted,
    } = body as {
      caseId?: string;
      aadhaarNumber?: string;
      email?: string;
      citizenName?: string;
      surveyNumber?: string;
      consentAccepted?: boolean;
    };

    if (!consentAccepted) {
      return NextResponse.json(
        { error: 'Citizen Aadhaar authentication consent must be confirmed before sending OTP.' },
        { status: 400 }
      );
    }

    const cleanAadhaar = (aadhaarNumber || '').replace(/[\s-]/g, '');
    if (!isValidAadhaarDigits(cleanAadhaar)) {
      return NextResponse.json(
        { error: 'Please enter a valid 12-digit Aadhaar number.' },
        { status: 400 }
      );
    }

    const cleanEmail = (email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { error: 'Please enter a valid citizen email address to receive the OTP.' },
        { status: 400 }
      );
    }

    // Rate limiting: per-IP, per-email (with 30s resend cooldown), and per-Aadhaar hash
    const clientIp = getRateLimitIp(request);
    const ipLimit = checkRateLimit(`kyc-otp:send:ip:${clientIp}`, {
      maxRequests: 15,
      windowMs: WINDOW_15_MIN_MS,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: `Too many OTP requests from this network. Please wait ${ipLimit.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
      );
    }

    const emailLimit = checkRateLimit(`kyc-otp:send:email:${cleanEmail}`, {
      maxRequests: 5,
      windowMs: WINDOW_15_MIN_MS,
      cooldownMs: RESEND_COOLDOWN_MS,
    });
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: `OTP rate limit reached for this email. Please wait ${emailLimit.retryAfterSeconds}s before requesting another OTP.` },
        { status: 429, headers: { 'Retry-After': String(emailLimit.retryAfterSeconds) } }
      );
    }

    const aadhaarHash = crypto.createHash('sha256').update(cleanAadhaar).digest('hex');
    const aadhaarLimit = checkRateLimit(`kyc-otp:send:aadhaar:${aadhaarHash}`, {
      maxRequests: 5,
      windowMs: WINDOW_15_MIN_MS,
      cooldownMs: RESEND_COOLDOWN_MS,
    });
    if (!aadhaarLimit.allowed) {
      return NextResponse.json(
        { error: `OTP rate limit reached for this Aadhaar number. Please wait ${aadhaarLimit.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(aadhaarLimit.retryAfterSeconds) } }
      );
    }

    const sessionId = `KYC-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const otp = crypto.randomInt(100000, 999999).toString();
    const maskedAadhaar = maskAadhaar(cleanAadhaar);
    const maskedEmail = maskEmail(cleanEmail);
    const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString();

    const session: KycOtpSession = {
      sessionId,
      caseId,
      maskedAadhaar,
      email: cleanEmail,
      maskedEmail,
      citizenName: citizenName.trim() || 'Landowner / Citizen',
      surveyNumber: surveyNumber || undefined,
      otpHash: hashOtp(sessionId, otp),
      expiresAt,
      attempts: 0,
      createdAt: new Date().toISOString(),
    };

    await saveSession(session);

    const emailResult = await sendAadhaarKycOtpEmail({
      recipientEmail: cleanEmail,
      recipientName: session.citizenName,
      maskedAadhaar,
      otp,
      expiresMinutes: Math.round(OTP_TTL_SECONDS / 60),
      caseId,
      surveyNumber,
      initiatedBy: `VRO_KYC:${caseId}`,
    });

    if (!emailResult.success) {
      await deleteSession(sessionId);
      return NextResponse.json(
        { error: emailResult.error || 'Failed to dispatch OTP email. Please check mail configuration.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      sessionId,
      maskedAadhaar,
      maskedEmail,
      expiresIn: OTP_TTL_SECONDS,
      deliveryMode: emailResult.mode,
      message:
        emailResult.mode === 'mock'
          ? `OTP generated in local mail-log mode for ${maskedEmail}. Check server console for the 6-digit code.`
          : `6-digit Aadhaar authorization OTP sent to ${maskedEmail}.`,
    });
  } catch (err) {
    console.error('[Aadhaar KYC OTP] POST error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to initiate Aadhaar KYC OTP.' },
      { status: 500 }
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/digitization/kyc/otp — Verify Email OTP & authorize Aadhaar e-KYC
// ─────────────────────────────────────────────────────────────────────────────
export async function PUT(request: NextRequest) {
  try {
    const clientIp = getRateLimitIp(request);
    const verifyIpLimit = checkRateLimit(`kyc-otp:verify:ip:${clientIp}`, {
      maxRequests: 20,
      windowMs: WINDOW_15_MIN_MS,
    });
    if (!verifyIpLimit.allowed) {
      return NextResponse.json(
        { error: `Too many OTP verification attempts. Please wait ${verifyIpLimit.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(verifyIpLimit.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const { sessionId, otp } = body as { sessionId?: string; otp?: string };

    if (!sessionId || !otp) {
      return NextResponse.json(
        { error: 'Session ID and 6-digit OTP are required.' },
        { status: 400 }
      );
    }

    const cleanOtp = otp.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json(
        { error: 'OTP must be a valid 6-digit numeric code.' },
        { status: 400 }
      );
    }

    const session = await getSession(sessionId);
    if (!session) {
      return NextResponse.json(
        { error: 'KYC OTP session not found or already completed. Please request a new OTP.' },
        { status: 404 }
      );
    }

    if (new Date() > new Date(session.expiresAt)) {
      await deleteSession(sessionId);
      return NextResponse.json(
        { error: 'OTP has expired. Please request a new Aadhaar authorization OTP.' },
        { status: 400 }
      );
    }

    if (session.attempts >= MAX_ATTEMPTS) {
      await deleteSession(sessionId);
      return NextResponse.json(
        { error: 'Maximum verification attempts exceeded. Please request a new OTP.' },
        { status: 429 }
      );
    }

    const expectedHash = hashOtp(sessionId, cleanOtp);
    if (expectedHash !== session.otpHash) {
      const nextAttempts = (session.attempts || 0) + 1;
      await updateSessionAttempts(sessionId, nextAttempts);
      const remaining = MAX_ATTEMPTS - nextAttempts;
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
              : 'Invalid OTP. Maximum attempts reached.',
        },
        { status: 400 }
      );
    }

    await deleteSession(sessionId);

    const verifiedAt = new Date().toISOString();
    const referenceId = `UKC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const transactionId = `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    // Best-effort audit log
    try {
      const auditRef = adminDb.collection('auditLogs').doc();
      await auditRef.set({
        auditId: auditRef.id,
        actorRole: 'FIELD_OFFICER',
        action: 'AADHAAR_EMAIL_KYC_VERIFIED',
        targetType: 'DIGITIZATION_CASE',
        targetId: session.caseId,
        oldValueSummary: 'KYC_PENDING',
        newValueSummary: `Aadhaar ${session.maskedAadhaar} authorized via Email OTP (${session.maskedEmail})`,
        reason: 'VRO-assisted citizen Aadhaar e-KYC authorization via Email OTP.',
        referenceId,
        timestamp: verifiedAt,
      });
    } catch {
      // Non-fatal in local/demo mode
    }

    return NextResponse.json({
      success: true,
      verified: true,
      kycResult: {
        status: 'VERIFIED',
        providerName: 'UIDAI Aadhaar e-KYC (Email OTP Authorized)',
        referenceId,
        transactionId,
        maskedAadhaar: session.maskedAadhaar,
        verifiedEmail: session.maskedEmail,
        citizenName: session.citizenName,
        verifiedAt,
        message: `Aadhaar (${session.maskedAadhaar}) successfully authorized via citizen email OTP (${session.maskedEmail}). Ref: ${referenceId}`,
      },
    });
  } catch (err) {
    console.error('[Aadhaar KYC OTP] PUT error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to verify Aadhaar KYC OTP.' },
      { status: 500 }
    );
  }
}
