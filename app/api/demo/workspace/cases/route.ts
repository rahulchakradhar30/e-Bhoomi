import { NextRequest, NextResponse } from 'next/server';
import { getDemoSessionFromRequest } from '@/lib/demo/demoAuth';
import { getDemoSessionCases, saveDemoSessionCase } from '@/lib/demo/tempStorage';
import { DigitizationCaseDocument } from '@/types/digitizationCase';

export async function GET(req: NextRequest) {
  const ctx = await getDemoSessionFromRequest(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Demo session expired or unauthorized.' }, { status: 401 });
  }

  const cases = getDemoSessionCases(ctx.session.sessionId);
  return NextResponse.json({ success: true, cases });
}

export async function POST(req: NextRequest) {
  const ctx = await getDemoSessionFromRequest(req);
  if (!ctx) {
    return NextResponse.json({ error: 'Demo session expired or unauthorized.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const caseDoc = body?.caseDoc as DigitizationCaseDocument | undefined;
    if (!caseDoc || !caseDoc.caseId) {
      return NextResponse.json({ error: 'Invalid caseDoc payload.' }, { status: 400 });
    }

    // Isolate strictly to this demo session
    const isolatedCase: DigitizationCaseDocument = {
      ...caseDoc,
      createdBy: `DEMO:${ctx.account.username}`,
      assignedOfficer: `DEMO:${ctx.account.username}`,
      updatedAt: new Date().toISOString(),
    };

    saveDemoSessionCase(ctx.session.sessionId, isolatedCase);
    return NextResponse.json({ success: true, caseDoc: isolatedCase });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save temporary demo case.' }, { status: 500 });
  }
}
