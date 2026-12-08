import { NextRequest, NextResponse } from 'next/server';
import { getDemoSessionFromRequest } from '@/lib/demo/demoAuth';
import { getClientIp } from '@/lib/demo/demoCrypto';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';

export async function POST(req: NextRequest) {
  const ctx = await getDemoSessionFromRequest(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = typeof body?.action === 'string' ? body.action.slice(0, 60) : 'DEMO_EVENT';
    const description = typeof body?.description === 'string' ? body.description.slice(0, 300) : 'Demo workflow event';
    const result = body?.result === 'FAILURE' ? 'FAILURE' : 'SUCCESS';

    await logDemoAuditEvent({
      category: 'DEMO_WORKFLOW',
      action,
      description,
      actorType: 'DEMO_USER',
      actorId: ctx.account.id,
      actorName: ctx.account.username,
      targetDemoAccountId: ctx.account.id,
      targetUsername: ctx.account.username,
      sessionId: ctx.session.sessionId,
      ipAddress: getClientIp(req),
      result,
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }
}
