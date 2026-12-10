import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase/admin-init';

export const dynamic = 'force-dynamic';

const RDO_ROLES = ['RDO', 'RDO_OFFICER', 'AC_OFFICER'];
const COLLECTOR_ROLES = ['DISTRICT_COLLECTOR', 'DISTRICT_ADMIN', 'DISTRICT_DEPUTY_COMMISSIONER'];
const ADMIN_ROLES = ['SYSTEM_ADMIN', 'STATE_ADMIN'];

export async function GET(request: NextRequest) {
  try {
    let viewerUid: string | null = null;
    let viewerRole: string | null = null;

    const authHeader = request.headers.get('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = await adminAuth.verifyIdToken(authHeader.substring(7));
        viewerUid = decoded.uid;
        viewerRole = (decoded.role as string) || null;
        if (!viewerRole) {
          const offDoc = await adminDb.collection('officers').doc(decoded.uid).get();
          viewerRole = offDoc.exists ? (offDoc.data()?.roleId as string) : null;
        }
      } catch {
        // Treat invalid token as public
      }
    }

    const snap = await adminDb.collection('notifications').get();
    let docs = snap.docs.map((d) => d.data() as Record<string, any>);

    docs.sort((a, b) =>
      String(b.createdAt || b.publishedAt || '').localeCompare(String(a.createdAt || a.publishedAt || ''))
    );

    if (!viewerUid || !viewerRole) {
      // Public view: ONLY PUBLISHED notifications, NEVER expose internal approvalReason
      const publicDocs = docs
        .filter((n) => n.status === 'PUBLISHED')
        .map(({ approvalReason, approvedBy, approvedByRole, rejectedBy, rejectionReason, ...rest }) => rest);
      return NextResponse.json({ success: true, notifications: publicDocs });
    }

    const isAdmin = ADMIN_ROLES.includes(viewerRole);
    const isCollector = COLLECTOR_ROLES.includes(viewerRole);

    if (isAdmin) {
      // Admin sees everything including Collector's private approvalReason
      return NextResponse.json({ success: true, notifications: docs });
    }

    if (isCollector) {
      const collectorDocs = docs
        .filter(
          (n) =>
            n.createdBy === viewerUid ||
            n.status === 'PUBLISHED' ||
            (n.status === 'PENDING_APPROVAL' && n.requiredApproverRole === 'DISTRICT_COLLECTOR')
        )
        .map((n) => {
          // Only show approvalReason to System Admin (or if Collector is viewing their own approval)
          if (n.approvedBy === viewerUid) return n;
          const { approvalReason, ...rest } = n;
          return rest;
        });
      return NextResponse.json({ success: true, notifications: collectorDocs });
    }

    // RDO or other officers: see their own submissions + published notices (no private approvalReason)
    const officerDocs = docs
      .filter((n) => n.createdBy === viewerUid || n.status === 'PUBLISHED')
      .map(({ approvalReason, ...rest }) => rest);

    return NextResponse.json({ success: true, notifications: officerDocs });
  } catch (err) {
    console.error('Error fetching notifications:', err);
    return NextResponse.json(
      { success: false, message: 'Failed to load notifications.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const decoded = await adminAuth.verifyIdToken(authHeader.substring(7));
    let actorRole = (decoded.role as string) || '';
    let actorName = decoded.name || decoded.email || 'Officer';

    const offDoc = await adminDb.collection('officers').doc(decoded.uid).get();
    if (offDoc.exists) {
      const od = offDoc.data()!;
      actorRole = actorRole || od.roleId || '';
      actorName = od.name || actorName;
    }

    const canSubmit = [...RDO_ROLES, ...COLLECTOR_ROLES, ...ADMIN_ROLES].includes(actorRole);
    if (!canSubmit) {
      return NextResponse.json(
        { message: 'Only RDO, District Collector, State Admin, or System Admin can create notifications.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { title, content, scope, targetJurisdiction } = body || {};

    if (!title?.trim() || !content?.trim()) {
      return NextResponse.json(
        { message: 'Notification title and message content are required.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const notificationId = `NOTIF-${Date.now()}`;

    let status: 'PUBLISHED' | 'PENDING_APPROVAL' = 'PENDING_APPROVAL';
    let requiredApproverRole: 'DISTRICT_COLLECTOR' | 'SYSTEM_ADMIN' | 'NONE' = 'SYSTEM_ADMIN';
    let publishedAt: string | null = null;

    if (ADMIN_ROLES.includes(actorRole)) {
      status = 'PUBLISHED';
      requiredApproverRole = 'NONE';
      publishedAt = now;
    } else if (COLLECTOR_ROLES.includes(actorRole)) {
      status = 'PENDING_APPROVAL';
      requiredApproverRole = 'SYSTEM_ADMIN';
    } else if (RDO_ROLES.includes(actorRole)) {
      status = 'PENDING_APPROVAL';
      requiredApproverRole = 'DISTRICT_COLLECTOR';
    }

    const batch = adminDb.batch();
    const notifRef = adminDb.collection('notifications').doc(notificationId);
    batch.set(notifRef, {
      notificationId,
      title: title.trim(),
      body: content.trim(),
      description: content.trim(),
      scope: scope || 'DISTRICT',
      targetJurisdiction: targetJurisdiction?.trim() || 'Active Jurisdiction',
      createdBy: decoded.uid,
      createdByName: actorName,
      createdByRole: actorRole,
      requiredApproverRole,
      status,
      publishedAt,
      createdAt: now,
    });

    const auditRef = adminDb.collection('auditLogs').doc();
    batch.set(auditRef, {
      auditId: auditRef.id,
      actorUid: decoded.uid,
      actorRole,
      action: status === 'PUBLISHED' ? 'NOTIFICATION_PUBLISHED' : 'NOTIFICATION_SUBMITTED_FOR_APPROVAL',
      targetType: 'NOTIFICATION',
      targetId: notificationId,
      oldValueSummary: 'N/A',
      newValueSummary: `"${title.trim()}" (${status})`,
      timestamp: now,
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      notificationId,
      status,
      message:
        status === 'PUBLISHED'
          ? 'Notification published directly to the public portal.'
          : `Notification submitted for approval (${requiredApproverRole.replace('_', ' ')}).`,
    });
  } catch (err) {
    console.error('Error creating notification:', err);
    return NextResponse.json(
      { message: err instanceof Error ? err.message : 'Failed to submit notification.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const decoded = await adminAuth.verifyIdToken(authHeader.substring(7));
    let actorRole = (decoded.role as string) || '';
    const offDoc = await adminDb.collection('officers').doc(decoded.uid).get();
    if (offDoc.exists) {
      actorRole = actorRole || offDoc.data()?.roleId || '';
    }

    const body = await request.json();
    const { notificationId, action, reason } = body || {};

    if (!notificationId || !['APPROVE', 'REJECT'].includes(action)) {
      return NextResponse.json({ message: 'Invalid approval request.' }, { status: 400 });
    }

    if (action === 'APPROVE' && (!reason || String(reason).trim().length < 5)) {
      return NextResponse.json(
        { message: 'Please provide an explanation reason verifying why this notification is true and relevant.' },
        { status: 400 }
      );
    }

    const notifRef = adminDb.collection('notifications').doc(notificationId);
    const notifSnap = await notifRef.get();
    if (!notifSnap.exists) {
      return NextResponse.json({ message: 'Notification not found.' }, { status: 404 });
    }

    const notif = notifSnap.data()!;
    const isAdmin = ADMIN_ROLES.includes(actorRole);
    const isCollector = COLLECTOR_ROLES.includes(actorRole);

    const canApprove =
      isAdmin || (isCollector && notif.requiredApproverRole === 'DISTRICT_COLLECTOR');

    if (!canApprove) {
      return NextResponse.json(
        { message: 'You do not have superior authority to approve this notification.' },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();
    const batch = adminDb.batch();

    if (action === 'APPROVE') {
      batch.update(notifRef, {
        status: 'PUBLISHED',
        publishedAt: now,
        approvedBy: decoded.uid,
        approvedByRole: actorRole,
        approvedAt: now,
        approvalReason: String(reason).trim(),
      });
    } else {
      batch.update(notifRef, {
        status: 'REJECTED',
        rejectedBy: decoded.uid,
        rejectionReason: String(reason || 'Rejected by superior official').trim(),
      });
    }

    const auditRef = adminDb.collection('auditLogs').doc();
    batch.set(auditRef, {
      auditId: auditRef.id,
      actorUid: decoded.uid,
      actorRole,
      action: action === 'APPROVE' ? 'NOTIFICATION_APPROVED_PUBLISHED' : 'NOTIFICATION_REJECTED',
      targetType: 'NOTIFICATION',
      targetId: notificationId,
      oldValueSummary: notif.status,
      newValueSummary: action === 'APPROVE' ? 'PUBLISHED' : 'REJECTED',
      reason: String(reason || '').trim(),
      timestamp: now,
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      message:
        action === 'APPROVE'
          ? 'Notification approved and published to the public portal.'
          : 'Notification rejected.',
    });
  } catch (err) {
    console.error('Error reviewing notification:', err);
    return NextResponse.json(
      { message: err instanceof Error ? err.message : 'Failed to process approval.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const decoded = await adminAuth.verifyIdToken(authHeader.substring(7));
    let actorRole = (decoded.role as string) || '';
    const offDoc = await adminDb.collection('officers').doc(decoded.uid).get();
    if (offDoc.exists) {
      actorRole = actorRole || offDoc.data()?.roleId || '';
    }

    if (!ADMIN_ROLES.includes(actorRole)) {
      return NextResponse.json(
        { message: 'Only System Admin or State Admin can delete notifications.' },
        { status: 403 }
      );
    }

    let notificationId = request.nextUrl.searchParams.get('id') || '';
    if (!notificationId) {
      const body = await request.json().catch(() => ({}));
      notificationId = body?.notificationId || '';
    }

    if (!notificationId) {
      return NextResponse.json({ message: 'Notification ID is required.' }, { status: 400 });
    }

    const notifRef = adminDb.collection('notifications').doc(notificationId);
    const notifSnap = await notifRef.get();
    if (!notifSnap.exists) {
      return NextResponse.json({ message: 'Notification not found.' }, { status: 404 });
    }

    const notifData = notifSnap.data()!;
    const now = new Date().toISOString();
    const batch = adminDb.batch();

    batch.delete(notifRef);

    const auditRef = adminDb.collection('auditLogs').doc();
    batch.set(auditRef, {
      auditId: auditRef.id,
      actorUid: decoded.uid,
      actorRole,
      action: 'NOTIFICATION_DELETED',
      targetType: 'NOTIFICATION',
      targetId: notificationId,
      oldValueSummary: `"${notifData.title || notificationId}" (${notifData.status})`,
      newValueSummary: 'DELETED',
      timestamp: now,
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      message: 'Notification deleted successfully.',
    });
  } catch (err) {
    console.error('Error deleting notification:', err);
    return NextResponse.json(
      { message: err instanceof Error ? err.message : 'Failed to delete notification.' },
      { status: 500 }
    );
  }
}
