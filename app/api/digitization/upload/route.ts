import { NextRequest, NextResponse } from 'next/server';
import { cloudinaryStorage } from '@/lib/storage/cloudinaryService';
import { getDemoSessionFromRequest } from '@/lib/demo/demoAuth';
import { getClientIp } from '@/lib/demo/demoCrypto';
import { logDemoAuditEvent } from '@/lib/demo/demoAudit';
import { createDemoStorageReference, storeDemoTempFile } from '@/lib/demo/tempStorage';
import { enforceIpRateLimit } from '@/lib/security/rateLimiter';

export async function POST(req: NextRequest) {
  const limited = enforceIpRateLimit(req, 'digitization:upload', {
    maxRequests: 20,
    windowMs: 5 * 60_000,
    message: 'Upload rate limit exceeded. Please wait before uploading more documents.',
  });
  if (limited) return limited;

  const demoCtx = await getDemoSessionFromRequest(req);
  const ipAddress = getClientIp(req);

  try {
    if (demoCtx) {
      if (!demoCtx.allowedFeatures.fileUpload) {
        await logDemoAuditEvent({
          category: 'DEMO_WORKFLOW',
          action: 'FEATURE_RESTRICTED',
          description: `Demo user "${demoCtx.account.username}" attempted file upload while feature is disabled.`,
          actorType: 'DEMO_USER',
          actorId: demoCtx.account.id,
          actorName: demoCtx.account.username,
          targetDemoAccountId: demoCtx.account.id,
          targetUsername: demoCtx.account.username,
          sessionId: demoCtx.session.sessionId,
          ipAddress,
          result: 'FAILURE',
        });
        return NextResponse.json(
          { error: 'File upload has been restricted for your demo account by the administrator.' },
          { status: 403 }
        );
      }

      await logDemoAuditEvent({
        category: 'DEMO_WORKFLOW',
        action: 'FILE_UPLOAD_INITIATED',
        description: `Demo user "${demoCtx.account.username}" initiated a temporary file upload.`,
        actorType: 'DEMO_USER',
        actorId: demoCtx.account.id,
        actorName: demoCtx.account.username,
        targetDemoAccountId: demoCtx.account.id,
        targetUsername: demoCtx.account.username,
        sessionId: demoCtx.session.sessionId,
        ipAddress,
        result: 'SUCCESS',
      });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const documentType = (formData.get('documentType') as string) || 'ADANGAL';

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    // Server-side file validation
    const allowedMimeTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
    ];

    if (!allowedMimeTypes.includes(file.type.toLowerCase())) {
      if (demoCtx) {
        await logDemoAuditEvent({
          category: 'DEMO_WORKFLOW',
          action: 'FILE_UPLOAD_FAILED',
          description: `Demo file upload rejected due to invalid MIME type (${file.type}).`,
          actorType: 'DEMO_USER',
          actorId: demoCtx.account.id,
          actorName: demoCtx.account.username,
          targetDemoAccountId: demoCtx.account.id,
          targetUsername: demoCtx.account.username,
          sessionId: demoCtx.session.sessionId,
          ipAddress,
          result: 'FAILURE',
        });
      }
      return NextResponse.json(
        { error: `Invalid file format (${file.type}). Supported: PDF, JPG, JPEG, PNG.` },
        { status: 400 }
      );
    }

    const maxSizeBytes = 25 * 1024 * 1024; // 25MB
    if (file.size > maxSizeBytes) {
      if (demoCtx) {
        await logDemoAuditEvent({
          category: 'DEMO_WORKFLOW',
          action: 'FILE_UPLOAD_FAILED',
          description: `Demo file upload rejected because size (${file.size} bytes) exceeds 25MB.`,
          actorType: 'DEMO_USER',
          actorId: demoCtx.account.id,
          actorName: demoCtx.account.username,
          targetDemoAccountId: demoCtx.account.id,
          targetUsername: demoCtx.account.username,
          sessionId: demoCtx.session.sessionId,
          ipAddress,
          result: 'FAILURE',
        });
      }
      return NextResponse.json(
        { error: 'File size exceeds maximum allowed limit of 25MB.' },
        { status: 400 }
      );
    }

    const refId = `DOC-${Date.now()}-${crypto.randomUUID().substring(0, 8).toUpperCase()}`;
    const storageReference = demoCtx
      ? createDemoStorageReference(demoCtx.session.sessionId, refId, file.name)
      : cloudinaryStorage.createStorageReference(
          `vro_digitization_${documentType.toLowerCase()}`,
          refId,
          file.name
        );

    // Read real binary buffer from uploaded file
    const buffer = await file.arrayBuffer();

    // Calculate REAL page count from file binary content
    const isPdf = file.type === 'application/pdf';
    let actualPageCount = 1;

    if (isPdf) {
      const bytes = new Uint8Array(buffer);
      const text = new TextDecoder('latin1').decode(bytes);

      if (!text.startsWith('%PDF-')) {
        return NextResponse.json(
          { error: 'Corrupt or invalid PDF format. Document does not contain valid PDF header.' },
          { status: 400 }
        );
      }

      // 1. Try finding /Count in Pages dictionary
      const countMatches = [...text.matchAll(/\/Count\s+(\d+)/g)];
      if (countMatches.length > 0) {
        // The root Pages node usually contains the maximum /Count value
        const counts = countMatches.map((m) => parseInt(m[1], 10)).filter((n) => !isNaN(n) && n > 0);
        if (counts.length > 0) {
          actualPageCount = Math.max(...counts);
        }
      }

      // 2. Fallback: Count /Type /Page instances (excluding /Pages)
      if (actualPageCount === 1) {
        const pageMatches = text.match(/\/Type\s*\/Page(?=[^a-zA-Z])/g);
        if (pageMatches && pageMatches.length > 0) {
          actualPageCount = pageMatches.length;
        }
      }
    }

    // Store in isolated temporary session storage for demo users; otherwise production storage
    if (demoCtx) {
      storeDemoTempFile(demoCtx.session.sessionId, storageReference, buffer, file.type, file.name);
      await logDemoAuditEvent({
        category: 'DEMO_WORKFLOW',
        action: 'FILE_UPLOAD_SUCCESS',
        description: `Demo user "${demoCtx.account.username}" uploaded temporary test file (${file.type}, ${file.size} bytes, ${actualPageCount} page(s)).`,
        actorType: 'DEMO_USER',
        actorId: demoCtx.account.id,
        actorName: demoCtx.account.username,
        targetDemoAccountId: demoCtx.account.id,
        targetUsername: demoCtx.account.username,
        sessionId: demoCtx.session.sessionId,
        ipAddress,
        result: 'SUCCESS',
        metadata: { fileType: file.type, fileSizeBytes: file.size, pageCount: actualPageCount },
      });
    } else {
      await cloudinaryStorage.storeDocument(storageReference, buffer, file.type, file.name);
    }

    const documentUrl = `/api/digitization/document?ref=${encodeURIComponent(storageReference)}`;

    return NextResponse.json({
      success: true,
      storageReference,
      documentUrl,
      originalFileName: file.name,
      fileType: file.type,
      fileSizeBytes: file.size,
      pageCount: actualPageCount,
      uploadedAt: new Date().toISOString(),
      isDemoTemporary: !!demoCtx,
    });
  } catch (err: any) {
    if (demoCtx) {
      await logDemoAuditEvent({
        category: 'DEMO_WORKFLOW',
        action: 'FILE_UPLOAD_FAILED',
        description: `Demo file upload failed: ${err?.message || 'Unknown error'}`,
        actorType: 'DEMO_USER',
        actorId: demoCtx.account.id,
        actorName: demoCtx.account.username,
        targetDemoAccountId: demoCtx.account.id,
        targetUsername: demoCtx.account.username,
        sessionId: demoCtx.session.sessionId,
        ipAddress,
        result: 'FAILURE',
      });
    }
    console.error('Server upload API error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error during upload.' }, { status: 500 });
  }
}
