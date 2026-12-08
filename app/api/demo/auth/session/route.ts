import { NextRequest, NextResponse } from 'next/server';
import { getDemoSessionFromRequest } from '@/lib/demo/demoAuth';
import { DEMO_SESSION_COOKIE_NAME } from '@/lib/demo/demoCrypto';

export async function GET(req: NextRequest) {
  const ctx = await getDemoSessionFromRequest(req);
  if (!ctx) {
    const res = NextResponse.json({ authenticated: false }, { status: 200 });
    if (req.cookies.has(DEMO_SESSION_COOKIE_NAME)) {
      res.cookies.delete(DEMO_SESSION_COOKIE_NAME);
    }
    return res;
  }

  return NextResponse.json({
    authenticated: true,
    demoUser: {
      id: ctx.account.id,
      username: ctx.account.username,
      displayName: ctx.account.displayName || ctx.account.username,
      sessionId: ctx.session.sessionId,
      expiresAt: ctx.session.expiresAt,
      allowedFeatures: ctx.allowedFeatures,
    },
  });
}
