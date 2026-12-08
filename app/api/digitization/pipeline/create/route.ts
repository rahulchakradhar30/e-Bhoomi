import { NextRequest, NextResponse } from 'next/server';
import { DocumentCategoryCode } from '@/config/digitizationSchemas';
import { DocumentProcessingJob } from '@/types/documentProcessingJob';
import { checkDemoFeatureAccess } from '@/lib/demo/demoPipelineHelper';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';
import { getClientIp } from '@/lib/demo/demoCrypto';

export async function POST(req: NextRequest) {
  try {
    const { demoCtx, blockedResponse } = await checkDemoFeatureAccess(req, 'aiProcessing');
    if (blockedResponse) return blockedResponse;

    const body = await req.json();
    const { uploadRecord, vroSelectedDocumentType } = body;

    if (!uploadRecord || !vroSelectedDocumentType) {
      return NextResponse.json({ error: 'Missing uploadRecord or vroSelectedDocumentType' }, { status: 400 });
    }

    const processingId = `JOB-PROC-${Date.now()}-${crypto.randomUUID().substring(0, 8).toUpperCase()}`;

    const job: DocumentProcessingJob = {
      processingId,
      digitizationId: `DIG-${Date.now()}`,
      vroSelectedDocumentType: vroSelectedDocumentType as DocumentCategoryCode,
      detectedDocumentType: 'UNKNOWN_OTHER',
      classificationMismatch: false,
      sourceFile: uploadRecord,
      preprocessedPages: [],
      preprocessingStatus: 'PENDING',
      classificationStatus: 'PENDING',
      ocrStatus: 'PENDING',
      visionStatus: 'PENDING',
      overallStatus: 'UPLOADED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (demoCtx) {
      await logDemoAuditEvent({
        category: 'DEMO_WORKFLOW',
        action: 'FILE_PROCESSING_INITIATED',
        description: `Demo user "${demoCtx.account.username}" initiated digitization processing (${vroSelectedDocumentType}).`,
        actorType: 'DEMO_USER',
        actorId: demoCtx.account.id,
        actorName: demoCtx.account.username,
        targetDemoAccountId: demoCtx.account.id,
        targetUsername: demoCtx.account.username,
        sessionId: demoCtx.session.sessionId,
        ipAddress: getClientIp(req),
        result: 'SUCCESS',
      });
    }

    return NextResponse.json({
      success: true,
      job,
    });
  } catch (err: any) {
    console.error('Job creation error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
