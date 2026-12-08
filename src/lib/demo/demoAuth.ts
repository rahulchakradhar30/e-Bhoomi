import { NextRequest } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase/admin-init';
import {
  DEMO_SESSION_COOKIE_NAME,
  getClientIp,
  verifySignedSessionCookieValue,
} from './demoCrypto';
import { cleanupDemoSessionTempData, cleanupExpiredDemoData } from './tempStorage';
import { logDemoAuditEvent } from './demoAudit';
import {
  DEFAULT_DEMO_FEATURES,
  DemoAccountRecord,
  DemoFeaturePermissions,
  DemoSessionRecord,
} from '@/types/demo';

export interface ValidatedDemoContext {
  session: DemoSessionRecord;
  account: DemoAccountRecord;
  allowedFeatures: DemoFeaturePermissions;
}

export async function getDemoSessionFromRequest(
  req: NextRequest
): Promise<ValidatedDemoContext | null> {
  // Piggyback periodic cleanup of expired temp files
  cleanupExpiredDemoData();

  const cookieVal = req.cookies.get(DEMO_SESSION_COOKIE_NAME)?.value;
  if (!cookieVal) return null;

  const parsed = verifySignedSessionCookieValue(cookieVal);
  if (!parsed) return null;

  const { sessionId, tokenHash } = parsed;

  try {
    const sessionRef = adminDb.collection('demoSessions').doc(sessionId);
    const sessionSnap = await sessionRef.get();
    if (!sessionSnap.exists) return null;

    const sessionData = sessionSnap.data() as DemoSessionRecord & { tokenHash?: string };
    if (sessionData.tokenHash !== tokenHash) return null;
    if (sessionData.status !== 'ACTIVE') return null;

    const nowMs = Date.now();
    const expiresMs = new Date(sessionData.expiresAt).getTime();
    if (isNaN(expiresMs) || nowMs > expiresMs) {
      await sessionRef.update({
        status: 'EXPIRED',
        revokedAt: new Date().toISOString(),
        revokeReason: 'SESSION_EXPIRED',
      });
      cleanupDemoSessionTempData(sessionId);
      await logDemoAuditEvent({
        category: 'AUTH_SESSION',
        action: 'SESSION_EXPIRED',
        description: `Demo session ${sessionId} expired and temporary files were cleaned up.`,
        actorType: 'SYSTEM',
        actorId: 'SYSTEM',
        actorName: 'Session Lifecycle Manager',
        targetDemoAccountId: sessionData.demoAccountId,
        targetUsername: sessionData.username,
        sessionId,
        ipAddress: getClientIp(req),
        result: 'SUCCESS',
      });
      return null;
    }

    // Verify demo account still exists and is ACTIVE
    const accountSnap = await adminDb
      .collection('demoAccounts')
      .doc(sessionData.demoAccountId)
      .get();

    if (!accountSnap.exists) {
      await sessionRef.update({
        status: 'REVOKED',
        revokedAt: new Date().toISOString(),
        revokeReason: 'ACCOUNT_DELETED',
      });
      cleanupDemoSessionTempData(sessionId);
      return null;
    }

    const accountData = accountSnap.data() as DemoAccountRecord;
    if (accountData.status !== 'ACTIVE') {
      await sessionRef.update({
        status: 'REVOKED',
        revokedAt: new Date().toISOString(),
        revokeReason: 'ACCOUNT_DEACTIVATED',
      });
      cleanupDemoSessionTempData(sessionId);
      await logDemoAuditEvent({
        category: 'AUTH_SESSION',
        action: 'SESSION_REVOKED',
        description: `Demo session ${sessionId} revoked because account ${accountData.username} is inactive.`,
        actorType: 'SYSTEM',
        actorId: 'SYSTEM',
        actorName: 'Access Control Enforcer',
        targetDemoAccountId: accountData.id,
        targetUsername: accountData.username,
        sessionId,
        ipAddress: getClientIp(req),
        result: 'SUCCESS',
      });
      return null;
    }

    // Throttled activity update (every 30 seconds)
    const lastActMs = new Date(sessionData.lastActivityAt || 0).getTime();
    if (nowMs - lastActMs > 30_000) {
      sessionRef.update({ lastActivityAt: new Date().toISOString() }).catch(() => {});
    }

    const { tokenHash: _omit, ...cleanSession } = sessionData;
    const allowedFeatures: DemoFeaturePermissions = {
      ...DEFAULT_DEMO_FEATURES,
      ...(accountData.allowedFeatures || {}),
    };

    return {
      session: cleanSession,
      account: accountData,
      allowedFeatures,
    };
  } catch (err) {
    console.error('[demoAuth] Session validation error:', err);
    return null;
  }
}

export async function revokeAllSessionsForDemoAccount(
  demoAccountId: string,
  revokedBy: string,
  reason: string
): Promise<number> {
  const snap = await adminDb
    .collection('demoSessions')
    .where('demoAccountId', '==', demoAccountId)
    .where('status', '==', 'ACTIVE')
    .get();

  if (snap.empty) return 0;

  const nowIso = new Date().toISOString();
  const batch = adminDb.batch();
  snap.docs.forEach((doc) => {
    batch.update(doc.ref, {
      status: 'REVOKED',
      revokedBy,
      revokedAt: nowIso,
      revokeReason: reason,
    });
    cleanupDemoSessionTempData(doc.id);
  });

  await batch.commit();
  return snap.size;
}

export interface ValidatedAdminActor {
  uid: string;
  email: string;
  role: string;
}

export async function requireAdminFromRequest(
  req: NextRequest
): Promise<ValidatedAdminActor | null> {
  // If a demo user cookie is present without valid admin Bearer token, log access denied
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const demoCtx = await getDemoSessionFromRequest(req);
    if (demoCtx) {
      await logDemoAuditEvent({
        category: 'DEMO_WORKFLOW',
        action: 'ACCESS_DENIED',
        description: `Demo user ${demoCtx.account.username} attempted to access restricted admin API: ${req.nextUrl.pathname}`,
        actorType: 'DEMO_USER',
        actorId: demoCtx.account.id,
        actorName: demoCtx.account.username,
        targetDemoAccountId: demoCtx.account.id,
        targetUsername: demoCtx.account.username,
        sessionId: demoCtx.session.sessionId,
        ipAddress: getClientIp(req),
        result: 'FAILURE',
      });
    }
    return null;
  }

  try {
    const token = authHeader.substring(7);
    const decoded = await adminAuth.verifyIdToken(token);
    const role = (decoded.role as string) || '';
    if (role === 'DEMO_VRO') {
      return null;
    }

    let isAdmin = role === 'SYSTEM_ADMIN' || role === 'STATE_ADMIN' || decoded.admin === true;
    if (!isAdmin) {
      const adminDoc = await adminDb.collection('admins').doc(decoded.uid).get();
      if (adminDoc.exists) {
        isAdmin = true;
      }
    }

    if (!isAdmin) return null;

    return {
      uid: decoded.uid,
      email: decoded.email || decoded.uid,
      role: role || 'SYSTEM_ADMIN',
    };
  } catch {
    return null;
  }
}
