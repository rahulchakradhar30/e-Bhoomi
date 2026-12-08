import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import { getClientIp } from '@/lib/demo/demoCrypto';

const rateMap = new Map<string, { count: number; windowStart: number }>();

function checkRate(key: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || now - entry.windowStart > 60_000) {
    rateMap.set(key, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= 30) return false;
  entry.count++;
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!checkRate(ip)) {
      return NextResponse.json({ isDemoAccount: false }, { status: 429 });
    }

    const body = await req.json();
    const loginId = typeof body?.loginId === 'string' ? body.loginId.trim() : '';
    if (!loginId || loginId.includes('@')) {
      return NextResponse.json({ isDemoAccount: false });
    }

    const snap = await adminDb
      .collection('demoAccounts')
      .where('usernameLower', '==', loginId.toLowerCase())
      .limit(1)
      .get();

    return NextResponse.json({ isDemoAccount: !snap.empty });
  } catch {
    return NextResponse.json({ isDemoAccount: false });
  }
}
