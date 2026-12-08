import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import { requireAdminFromRequest } from '@/lib/demo/demoAuth';
import { getClientIp, hashDemoPassword } from '@/lib/demo/demoCrypto';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';
import {
  DEFAULT_DEMO_FEATURES,
  DemoAccountRecord,
  DemoAccountStatus,
  DemoFeaturePermissions,
} from '@/types/demo';

export async function GET(req: NextRequest) {
  const adminActor = await requireAdminFromRequest(req);
  if (!adminActor) {
    return NextResponse.json({ error: 'Unauthorized: Administrative privileges required.' }, { status: 403 });
  }

  try {
    const [accountsSnap, activeSessionsSnap] = await Promise.all([
      adminDb.collection('demoAccounts').orderBy('createdAt', 'desc').get(),
      adminDb.collection('demoSessions').where('status', '==', 'ACTIVE').get(),
    ]);

    const activeCountByAccount = new Map<string, number>();
    const nowMs = Date.now();
    activeSessionsSnap.docs.forEach((d) => {
      const s = d.data();
      if (new Date(s.expiresAt).getTime() > nowMs) {
        activeCountByAccount.set(
          s.demoAccountId,
          (activeCountByAccount.get(s.demoAccountId) || 0) + 1
        );
      }
    });

    const accounts: DemoAccountRecord[] = accountsSnap.docs.map((doc) => {
      const data = doc.data();
      const { passwordHash: _omit, ...safe } = data;
      return {
        ...(safe as DemoAccountRecord),
        activeSessionCount: activeCountByAccount.get(doc.id) || 0,
      };
    });

    return NextResponse.json({ success: true, accounts });
  } catch (err: any) {
    console.error('[admin/demo-accounts GET] Error:', err);
    return NextResponse.json({ error: 'Failed to load demo accounts.' }, { status: 500 });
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
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    const rawPassword = typeof body?.password === 'string' ? body.password : '';
    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
    const status: DemoAccountStatus = body?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    if (!rawUsername || rawUsername.length < 3 || rawUsername.length > 48 || !/^[a-zA-Z0-9._-]+$/.test(rawUsername)) {
      return NextResponse.json(
        { error: 'Demo User ID must be 3-48 characters using letters, numbers, dots, underscores, or hyphens.' },
        { status: 400 }
      );
    }

    if (rawUsername.includes('@')) {
      return NextResponse.json(
        { error: 'Demo User ID must not be an email address.' },
        { status: 400 }
      );
    }

    if (!rawPassword || rawPassword.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long.' },
        { status: 400 }
      );
    }

    const usernameLower = rawUsername.toLowerCase();

    // Check uniqueness across demoAccounts AND existing officers
    const [existingDemo, existingOfficer] = await Promise.all([
      adminDb.collection('demoAccounts').where('usernameLower', '==', usernameLower).limit(1).get(),
      adminDb.collection('officers').where('loginId', '==', rawUsername.toUpperCase()).limit(1).get(),
    ]);

    if (!existingDemo.empty || !existingOfficer.empty) {
      return NextResponse.json(
        { error: `Username "${rawUsername}" is already in use.` },
        { status: 409 }
      );
    }

    const allowedFeatures: DemoFeaturePermissions = {
      ...DEFAULT_DEMO_FEATURES,
      ...(body?.allowedFeatures || {}),
    };

    const id = `DEMO-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const passwordHash = hashDemoPassword(rawPassword);

    const record: DemoAccountRecord & { passwordHash: string } = {
      id,
      username: rawUsername,
      usernameLower,
      displayName: displayName || rawUsername,
      status,
      allowedFeatures,
      passwordHash,
      createdBy: adminActor.uid,
      createdByEmail: adminActor.email,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: null,
    };

    await adminDb.collection('demoAccounts').doc(id).set(record);

    await logDemoAuditEvent({
      category: 'ACCOUNT_MANAGEMENT',
      action: 'DEMO_ACCOUNT_CREATED',
      description: `Admin created demo account "${rawUsername}" with status ${status}.`,
      actorType: 'ADMIN',
      actorId: adminActor.uid,
      actorName: adminActor.email,
      targetDemoAccountId: id,
      targetUsername: rawUsername,
      ipAddress,
      result: 'SUCCESS',
      metadata: { status },
    });

    const { passwordHash: _omit, ...safeRecord } = record;
    return NextResponse.json({ success: true, account: { ...safeRecord, activeSessionCount: 0 } }, { status: 201 });
  } catch (err: any) {
    console.error('[admin/demo-accounts POST] Error:', err);
    return NextResponse.json({ error: 'Failed to create demo account.' }, { status: 500 });
  }
}
