import { NextRequest, NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase/admin-init';

const MRO_ROLES = ['MRO', 'TAHSILDAR_MRO', 'TAHSILDAR'];
const APPROVER_ROLES = [
  'RDO',
  'RDO_OFFICER',
  'AC_OFFICER',
  'DISTRICT_COLLECTOR',
  'DISTRICT_ADMIN',
  'DISTRICT_DEPUTY_COMMISSIONER',
  'SYSTEM_ADMIN',
];

async function resolveActor(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.substring(7).trim();
  if (!rawToken || rawToken === 'undefined' || rawToken === 'null') return null;

  const decoded = await adminAuth.verifyIdToken(rawToken);
  let actorRole = (decoded.role as string) || '';
  let actorName = decoded.name || decoded.email || 'Officer';

  const offDoc = await adminDb.collection('officers').doc(decoded.uid).get();
  if (offDoc.exists) {
    const data = offDoc.data()!;
    actorRole = actorRole || data.roleId || '';
    actorName = data.name || actorName;
  }

  if (!actorRole) {
    const userDoc = await adminDb.collection('users').doc(decoded.uid).get();
    if (userDoc.exists) {
      const uData = userDoc.data()!;
      actorRole = uData.role || uData.roleId || '';
      actorName = uData.name || actorName;
    }
  }

  return { uid: decoded.uid, role: actorRole, name: actorName };
}

export async function POST(request: NextRequest) {
  try {
    const actor = await resolveActor(request);
    if (!actor) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    if (!MRO_ROLES.includes(actor.role)) {
      return NextResponse.json(
        { message: 'Only an MRO can request edit permission on a digitized record.' },
        { status: 403 }
      );
    }

    const { caseId, reason } = await request.json();
    if (!caseId || !reason || String(reason).trim().length < 5) {
      return NextResponse.json(
        { message: 'Please provide a valid explanation (at least 5 characters) for your higher official.' },
        { status: 400 }
      );
    }

    const caseRef = adminDb.collection('digitizationCases').doc(caseId);
    const caseSnap = await caseRef.get();
    if (!caseSnap.exists) {
      return NextResponse.json({ message: 'Case not found.' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const batch = adminDb.batch();
    batch.update(caseRef, {
      editPermissionRequest: {
        status: 'PENDING',
        requestedBy: actor.uid,
        requestedByName: actor.name,
        requestedByRole: actor.role,
        requestedAt: now,
        reason: String(reason).trim(),
      },
      updatedAt: now,
    });

    const auditRef = adminDb.collection('auditLogs').doc();
    batch.set(auditRef, {
      auditId: auditRef.id,
      actorUid: actor.uid,
      actorRole: actor.role,
      action: 'EDIT_PERMISSION_REQUESTED',
      targetType: 'DIGITIZATION_CASE',
      targetId: caseId,
      oldValueSummary: 'LOCKED',
      newValueSummary: 'EDIT_REQUEST_PENDING',
      reason: String(reason).trim(),
      timestamp: now,
    });

    await batch.commit();
    return NextResponse.json({
      success: true,
      message: 'Edit permission request submitted to RDO / District Collector.',
    });
  } catch (err) {
    console.error('Error requesting edit permission:', err);
    return NextResponse.json({ message: 'Failed to submit edit request.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const actor = await resolveActor(request);
    if (!actor) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { caseId, action, reviewNote, updatedFields } = body || {};

    if (!caseId || !['APPROVE', 'REJECT', 'SAVE_EDIT'].includes(action)) {
      return NextResponse.json({ message: 'Invalid edit permission action.' }, { status: 400 });
    }

    const caseRef = adminDb.collection('digitizationCases').doc(caseId);
    const caseSnap = await caseRef.get();
    if (!caseSnap.exists) {
      return NextResponse.json({ message: 'Case not found.' }, { status: 404 });
    }
    const caseData = caseSnap.data()!;
    const currentReq = caseData.editPermissionRequest || {};
    const now = new Date().toISOString();
    const batch = adminDb.batch();

    if (action === 'APPROVE' || action === 'REJECT') {
      if (!APPROVER_ROLES.includes(actor.role)) {
        return NextResponse.json(
          { message: 'Only an RDO or District Collector (or Admin) can approve or reject edit requests.' },
          { status: 403 }
        );
      }

      batch.update(caseRef, {
        editPermissionRequest: {
          ...currentReq,
          status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          reviewedBy: actor.uid,
          reviewedByName: actor.name,
          reviewedByRole: actor.role,
          reviewedAt: now,
          reviewNote: String(reviewNote || '').trim(),
        },
        updatedAt: now,
      });

      const auditRef = adminDb.collection('auditLogs').doc();
      batch.set(auditRef, {
        auditId: auditRef.id,
        actorUid: actor.uid,
        actorRole: actor.role,
        action: action === 'APPROVE' ? 'EDIT_PERMISSION_APPROVED' : 'EDIT_PERMISSION_REJECTED',
        targetType: 'DIGITIZATION_CASE',
        targetId: caseId,
        oldValueSummary: 'EDIT_REQUEST_PENDING',
        newValueSummary: action === 'APPROVE' ? 'EDIT_UNLOCKED_FOR_MRO' : 'EDIT_REJECTED',
        reason: String(reviewNote || currentReq.reason || '').trim(),
        timestamp: now,
      });

      await batch.commit();
      return NextResponse.json({
        success: true,
        message: action === 'APPROVE' ? 'Edit access approved for MRO.' : 'Edit request rejected.',
      });
    }

    // SAVE_EDIT by MRO after approval
    if (!MRO_ROLES.includes(actor.role)) {
      return NextResponse.json({ message: 'Only an authorized MRO can save edits.' }, { status: 403 });
    }
    if (currentReq.status !== 'APPROVED') {
      return NextResponse.json(
        { message: 'Edit permission has not been approved by RDO or District Collector.' },
        { status: 403 }
      );
    }

    const existingExt = caseData.extractedData || {};
    const nextExt = {
      ...existingExt,
      ownerName: { ...(existingExt.ownerName || {}), value: updatedFields?.ownerName ?? existingExt.ownerName?.value ?? '' },
      surveyNumber: { ...(existingExt.surveyNumber || {}), value: updatedFields?.surveyNumber ?? existingExt.surveyNumber?.value ?? '' },
      khataNumber: { ...(existingExt.khataNumber || {}), value: updatedFields?.khataNumber ?? existingExt.khataNumber?.value ?? '' },
      extentAcres: { ...(existingExt.extentAcres || {}), value: updatedFields?.extentAcres ?? existingExt.extentAcres?.value ?? '' },
      landClassification: { ...(existingExt.landClassification || {}), value: updatedFields?.landClassification ?? existingExt.landClassification?.value ?? '' },
    };

    batch.update(caseRef, {
      extractedData: nextExt,
      editPermissionRequest: {
        ...currentReq,
        status: 'COMPLETED',
        editedAt: now,
        editedBy: actor.uid,
      },
      updatedAt: now,
    });

    const auditRef = adminDb.collection('auditLogs').doc();
    batch.set(auditRef, {
      auditId: auditRef.id,
      actorUid: actor.uid,
      actorRole: actor.role,
      action: 'AUTHORIZED_CASE_EDITED',
      targetType: 'DIGITIZATION_CASE',
      targetId: caseId,
      oldValueSummary: 'APPROVED_EDIT_WINDOW',
      newValueSummary: `Updated Survey ${nextExt.surveyNumber.value} / Khata ${nextExt.khataNumber.value}`,
      reason: currentReq.reason || 'Authorized by RDO/Collector',
      timestamp: now,
    });

    await batch.commit();
    return NextResponse.json({
      success: true,
      message: 'Digitized record updated under authorized permission.',
    });
  } catch (err) {
    console.error('Error processing edit permission:', err);
    return NextResponse.json({ message: 'Failed to process edit permission.' }, { status: 500 });
  }
}
