import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import { requireAdminFromRequest } from '@/lib/demo/demoAuth';
import { getClientIp } from '@/lib/demo/demoCrypto';
import {
  getDemoAuditRetentionDays,
  logDemoAuditEvent,
  purgeExpiredDemoAuditLogs,
  setDemoAuditRetentionDays,
} from '@/lib/demo/demoAudit';
import { DemoAuditLogRecord } from '@/types/demo';

export async function GET(req: NextRequest) {
  const adminActor = await requireAdminFromRequest(req);
  if (!adminActor) {
    return NextResponse.json({ error: 'Unauthorized: Administrative privileges required.' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category') || 'ALL';
    const resultFilter = searchParams.get('result') || 'ALL';
    const username = (searchParams.get('username') || '').trim().toLowerCase();
    const search = (searchParams.get('search') || '').trim().toLowerCase();
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const limitNum = Math.min(300, Math.max(20, parseInt(searchParams.get('limit') || '150', 10)));

    const [snap, retentionDays] = await Promise.all([
      adminDb
        .collection('demoAuditLogs')
        .orderBy('timestamp', 'desc')
        .limit(limitNum)
        .get(),
      getDemoAuditRetentionDays(),
    ]);

    let logs = snap.docs.map((d) => d.data() as DemoAuditLogRecord);

    if (category !== 'ALL') {
      logs = logs.filter((l) => l.category === category);
    }
    if (resultFilter !== 'ALL') {
      logs = logs.filter((l) => l.result === resultFilter);
    }
    if (username) {
      logs = logs.filter(
        (l) =>
          l.targetUsername?.toLowerCase().includes(username) ||
          l.actorName?.toLowerCase().includes(username)
      );
    }
    if (startDate) {
      const startMs = new Date(startDate).getTime();
      if (!isNaN(startMs)) {
        logs = logs.filter((l) => new Date(l.timestamp).getTime() >= startMs);
      }
    }
    if (endDate) {
      const endMs = new Date(endDate).getTime() + 86_400_000;
      if (!isNaN(endMs)) {
        logs = logs.filter((l) => new Date(l.timestamp).getTime() <= endMs);
      }
    }
    if (search) {
      logs = logs.filter(
        (l) =>
          l.action.toLowerCase().includes(search) ||
          l.description.toLowerCase().includes(search) ||
          (l.targetUsername || '').toLowerCase().includes(search) ||
          (l.actorName || '').toLowerCase().includes(search) ||
          (l.ipAddress || '').toLowerCase().includes(search)
      );
    }

    return NextResponse.json({ success: true, logs, retentionDays });
  } catch (err: any) {
    console.error('[admin/demo-audit GET] Error:', err);
    return NextResponse.json({ error: 'Failed to load demo audit logs.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const adminActor = await requireAdminFromRequest(req);
  if (!adminActor) {
    return NextResponse.json({ error: 'Unauthorized: Administrative privileges required.' }, { status: 403 });
  }

  const ipAddress = getClientIp(req);

  try {
    const body = await req.json();
    if (typeof body?.retentionDays === 'number') {
      await setDemoAuditRetentionDays(body.retentionDays, adminActor.email);
      await logDemoAuditEvent({
        category: 'ADMIN_ACTIVITY',
        action: 'AUDIT_RETENTION_UPDATED',
        description: `Admin updated demo audit log retention policy to ${body.retentionDays} days.`,
        actorType: 'ADMIN',
        actorId: adminActor.uid,
        actorName: adminActor.email,
        ipAddress,
        result: 'SUCCESS',
        metadata: { retentionDays: body.retentionDays },
      });
    }

    let purgedCount = 0;
    if (body?.purgeExpired === true) {
      purgedCount = await purgeExpiredDemoAuditLogs();
    }

    const retentionDays = await getDemoAuditRetentionDays();
    return NextResponse.json({ success: true, retentionDays, purgedCount });
  } catch (err: any) {
    console.error('[admin/demo-audit POST] Error:', err);
    return NextResponse.json({ error: 'Failed to update audit settings.' }, { status: 500 });
  }
}
