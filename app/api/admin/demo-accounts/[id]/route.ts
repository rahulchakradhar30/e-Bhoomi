import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import {
  requireAdminFromRequest,
  revokeAllSessionsForDemoAccount,
} from '@/lib/demo/demoAuth';
import { getClientIp, hashDemoPassword } from '@/lib/demo/demoCrypto';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';
import {
  DEFAULT_DEMO_FEATURES,
  DemoAccountRecord,
  DemoFeaturePermissions,
} from '@/types/demo';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminActor = await requireAdminFromRequest(req);
  if (!adminActor) {
    return NextResponse.json({ error: 'Unauthorized: Administrative privileges required.' }, { status: 403 });
  }

  const { id } = await context.params;
  const ipAddress = getClientIp(req);

  try {
    const docRef = adminDb.collection('demoAccounts').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Demo account not found.' }, { status: 404 });
    }

    const existing = snap.data() as DemoAccountRecord;
    const body = await req.json();
    const updates: Record<string, any> = { updatedAt: new Date().toISOString() };
    const auditActions: string[] = [];

    // Username update
    if (typeof body?.username === 'string' && body.username.trim() !== existing.username) {
      const nextUsername = body.username.trim();
      if (nextUsername.length < 3 || nextUsername.length > 48 || !/^[a-zA-Z0-9._-]+$/.test(nextUsername) || nextUsername.includes('@')) {
        return NextResponse.json({ error: 'Invalid Demo User ID format.' }, { status: 400 });
      }
      const nextLower = nextUsername.toLowerCase();
      const dup = await adminDb
        .collection('demoAccounts')
        .where('usernameLower', '==', nextLower)
        .limit(1)
        .get();
      if (!dup.empty && dup.docs[0].id !== id) {
        return NextResponse.json({ error: `Username "${nextUsername}" already exists.` }, { status: 409 });
      }
      updates.username = nextUsername;
      updates.usernameLower = nextLower;
      auditActions.push('USERNAME_CHANGED');
    }

    if (typeof body?.displayName === 'string') {
      updates.displayName = body.displayName.trim() || updates.username || existing.username;
    }

    // Status toggle
    if (body?.status === 'ACTIVE' || body?.status === 'INACTIVE') {
      if (body.status !== existing.status) {
        updates.status = body.status;
        auditActions.push(body.status === 'ACTIVE' ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED');
      }
    }

    // Password reset
    if (typeof body?.password === 'string' && body.password.length > 0) {
      if (body.password.length < 8) {
        return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
      }
      updates.passwordHash = hashDemoPassword(body.password);
      auditActions.push('PASSWORD_RESET');
    }

    // Feature permissions update
    if (body?.allowedFeatures && typeof body.allowedFeatures === 'object') {
      const merged: DemoFeaturePermissions = {
        ...DEFAULT_DEMO_FEATURES,
        ...(existing.allowedFeatures || {}),
        ...body.allowedFeatures,
      };
      updates.allowedFeatures = merged;
      auditActions.push('PERMISSIONS_UPDATED');
    }

    await docRef.update(updates);

    // If deactivated, immediately revoke all active sessions and purge temp files
    let revokedCount = 0;
    if (updates.status === 'INACTIVE') {
      revokedCount = await revokeAllSessionsForDemoAccount(
        id,
        adminActor.email,
        'ACCOUNT_DEACTIVATED'
      );
    }

    const targetUsername = updates.username || existing.username;
    await logDemoAuditEvent({
      category: 'ACCOUNT_MANAGEMENT',
      action: auditActions.length > 0 ? auditActions.join(',') : 'DEMO_ACCOUNT_UPDATED',
      description: `Admin updated demo account "${targetUsername}" (${auditActions.join(', ') || 'metadata'}).${revokedCount > 0 ? ` Revoked ${revokedCount} active session(s).` : ''}`,
      actorType: 'ADMIN',
      actorId: adminActor.uid,
      actorName: adminActor.email,
      targetDemoAccountId: id,
      targetUsername,
      ipAddress,
      result: 'SUCCESS',
      metadata: {
        revokedSessions: revokedCount,
        status: updates.status || existing.status,
      },
    });

    const updatedSnap = await docRef.get();
    const { passwordHash: _omit, ...safe } = updatedSnap.data() as any;

    return NextResponse.json({ success: true, account: safe, revokedSessions: revokedCount });
  } catch (err: any) {
    console.error('[admin/demo-accounts PATCH] Error:', err);
    return NextResponse.json({ error: 'Failed to update demo account.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminActor = await requireAdminFromRequest(req);
  if (!adminActor) {
    return NextResponse.json({ error: 'Unauthorized: Administrative privileges required.' }, { status: 403 });
  }

  const { id } = await context.params;
  const ipAddress = getClientIp(req);

  try {
    const docRef = adminDb.collection('demoAccounts').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Demo account not found.' }, { status: 404 });
    }

    const existing = snap.data() as DemoAccountRecord;
    const revokedCount = await revokeAllSessionsForDemoAccount(
      id,
      adminActor.email,
      'ACCOUNT_DELETED'
    );

    await docRef.delete();

    await logDemoAuditEvent({
      category: 'ACCOUNT_MANAGEMENT',
      action: 'DEMO_ACCOUNT_DELETED',
      description: `Admin deleted demo account "${existing.username}" and terminated ${revokedCount} active session(s).`,
      actorType: 'ADMIN',
      actorId: adminActor.uid,
      actorName: adminActor.email,
      targetDemoAccountId: id,
      targetUsername: existing.username,
      ipAddress,
      result: 'SUCCESS',
      metadata: { revokedSessions: revokedCount },
    });

    return NextResponse.json({ success: true, revokedSessions: revokedCount });
  } catch (err: any) {
    console.error('[admin/demo-accounts DELETE] Error:', err);
    return NextResponse.json({ error: 'Failed to delete demo account.' }, { status: 500 });
  }
}
