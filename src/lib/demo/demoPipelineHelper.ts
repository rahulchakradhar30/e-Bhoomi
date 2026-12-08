import { NextRequest, NextResponse } from 'next/server';
import { getDemoSessionFromRequest, ValidatedDemoContext } from './demoAuth';
import { getClientIp } from './demoCrypto';
import { logDemoAuditEvent } from './demoAudit';
import { isDemoStorageReference, retrieveDemoTempFile } from './tempStorage';
import { cloudinaryStorage } from '@/lib/storage/cloudinaryService';
import { DemoFeaturePermissions } from '@/types/demo';

export async function checkDemoFeatureAccess(
  req: NextRequest,
  feature: keyof DemoFeaturePermissions
): Promise<{ demoCtx: ValidatedDemoContext | null; blockedResponse: NextResponse | null }> {
  const demoCtx = await getDemoSessionFromRequest(req);
  if (!demoCtx) {
    return { demoCtx: null, blockedResponse: null };
  }

  if (!demoCtx.allowedFeatures[feature]) {
    await logDemoAuditEvent({
      category: 'DEMO_WORKFLOW',
      action: 'FEATURE_RESTRICTED',
      description: `Demo user "${demoCtx.account.username}" attempted restricted operation "${feature}" at ${req.nextUrl.pathname}.`,
      actorType: 'DEMO_USER',
      actorId: demoCtx.account.id,
      actorName: demoCtx.account.username,
      targetDemoAccountId: demoCtx.account.id,
      targetUsername: demoCtx.account.username,
      sessionId: demoCtx.session.sessionId,
      ipAddress: getClientIp(req),
      result: 'FAILURE',
    });

    return {
      demoCtx,
      blockedResponse: NextResponse.json(
        {
          error: `This VRO workflow feature (${feature}) has been restricted by the administrator.`,
          code: 'demo/feature-restricted',
        },
        { status: 403 }
      ),
    };
  }

  return { demoCtx, blockedResponse: null };
}

export async function retrieveDocumentForRequest(
  req: NextRequest,
  storageReference: string
): Promise<{ buffer: ArrayBuffer; mimeType: string; fileName: string } | null> {
  if (!storageReference) return null;

  if (isDemoStorageReference(storageReference)) {
    const demoCtx = await getDemoSessionFromRequest(req);
    if (!demoCtx) return null;
    return retrieveDemoTempFile(demoCtx.session.sessionId, storageReference);
  }

  return cloudinaryStorage.retrieveDocument(storageReference);
}
