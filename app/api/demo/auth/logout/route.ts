import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import { getDemoSessionFromRequest } from '@/lib/demo/demoAuth';
import { DEMO_SESSION_COOKIE_NAME, getClientIp } from '@/lib/demo/demoCrypto';
import { cleanupDemoSessionTempData } from '@/lib/demo/tempStorage';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';

export async function POST(req: NextRequest) {
  const ipAddress = getClientIp(req);
  const ctx = await getDemoSessionFromRequest(req);

  if (ctx) {
    try {
      await adminDb.collection('demoSessions').doc(ctx.session.sessionId).update({
        status: 'LOGGED_OUT',
        revokedAt: new Date().toISOString(),
        revokeReason: 'USER_LOGOUT',
      });
    } catch {
      // ignore
    }

    const removedFiles = cleanupDemoSessionTempData(ctx.session.sessionId);

    await logDemoAuditEvent({
      category: 'AUTH_SESSION',
      action: 'LOGOUT',
      description: `Demo user "${ctx.account.username}" logged out. Cleaned up ${removedFiles} temporary file(s).`,
      actorType: 'DEMO_USER',
      actorId: ctx.account.id,
      actorName: ctx.account.username,
      targetDemoAccountId: ctx.account.id,
      targetUsername: ctx.account.username,
      sessionId: ctx.session.sessionId,
      ipAddress,
      result: 'SUCCESS',
      metadata: { removedFiles },
    });
  }

  const res = NextResponse.json({ success: true });
  res.cookies.delete(DEMO_SESSION_COOKIE_NAME);
  return res;
}
