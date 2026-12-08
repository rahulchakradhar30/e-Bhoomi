import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import { requireAdminFromRequest } from '@/lib/demo/demoAuth';
import { getClientIp } from '@/lib/demo/demoCrypto';
import { cleanupDemoSessionTempData } from '@/lib/demo/tempStorage';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';
import { DemoSessionRecord } from '@/types/demo';

export async function GET(req: NextRequest) {
  const adminActor = await requireAdminFromRequest(req);
  if (!adminActor) {
    return NextResponse.json({ error: 'Unauthorized: Administrative privileges required.' }, { status: 403 });
  }

  try {
    const snap = await adminDb
      .collection('demoSessions')
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get();

    const nowMs = Date.now();
    const sessions: DemoSessionRecord[] = [];
    const expiredBatch = adminDb.batch();
    let hasExpiredUpdates = false;

    for (const doc of snap.docs) {
      const data = doc.data() as DemoSessionRecord & { tokenHash?: string };
      const { tokenHash: _omit, ...clean } = data;

      if (clean.status === 'ACTIVE' && new Date(clean.expiresAt).getTime() <= nowMs) {
        clean.status = 'EXPIRED';
        expiredBatch.update(doc.ref, { status: 'EXPIRED', revokeReason: 'SESSION_EXPIRED' });
        cleanupDemoSessionTempData(clean.sessionId);
        hasExpiredUpdates = true;
      }

      sessions.push(clean);
    }

    if (hasExpiredUpdates) {
      expiredBatch.commit().catch(() => {});
    }

    return NextResponse.json({ success: true, sessions });
  } catch (err: any) {
    console.error('[admin/demo-sessions GET] Error:', err);
    return NextResponse.json({ error: 'Failed to load demo sessions.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const adminActor = await requireAdminFromRequest(req);
  if (!adminActor) {
    return NextResponse.json({ error: 'Unauthorized: Administrative privileges required.' }, { status: 403 });
  }

  const ipAddress = getClientIp(req);

  try {
    const { searchParams } = new URL(req.url);
    let sessionId = searchParams.get('sessionId');
    if (!sessionId) {
      const body = await req.json().catch(() => ({}));
      sessionId = body?.sessionId;
    }

    if (!sessionId) {
      return NextResponse.json({ error: 'sessionId is required.' }, { status: 400 });
    }

    const sessionRef = adminDb.collection('demoSessions').doc(sessionId);
    const snap = await sessionRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
    }

    const sessionData = snap.data() as DemoSessionRecord;
    await sessionRef.update({
      status: 'REVOKED',
      revokedBy: adminActor.email,
      revokedAt: new Date().toISOString(),
      revokeReason: 'ADMIN_FORCED_LOGOUT',
    });

    const removedFiles = cleanupDemoSessionTempData(sessionId);

    await logDemoAuditEvent({
      category: 'AUTH_SESSION',
      action: 'ADMIN_FORCED_LOGOUT',
      description: `Admin terminated active demo session ${sessionId} for user "${sessionData.username}". Cleaned up ${removedFiles} temporary file(s).`,
      actorType: 'ADMIN',
      actorId: adminActor.uid,
      actorName: adminActor.email,
      targetDemoAccountId: sessionData.demoAccountId,
      targetUsername: sessionData.username,
      sessionId,
      ipAddress,
      result: 'SUCCESS',
      metadata: { removedFiles },
    });

    return NextResponse.json({ success: true, removedFiles });
  } catch (err: any) {
    console.error('[admin/demo-sessions DELETE] Error:', err);
    return NextResponse.json({ error: 'Failed to terminate demo session.' }, { status: 500 });
  }
}
