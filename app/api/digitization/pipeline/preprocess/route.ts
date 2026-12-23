import { NextRequest, NextResponse } from 'next/server';
import { DefaultPreprocessingPipeline } from '@/lib/digitization/preprocessingPipeline';
import { checkDemoFeatureAccess, retrieveDocumentForRequest } from '@/lib/demo/demoPipelineHelper';
import { enforceIpRateLimit } from '@/lib/security/rateLimiter';

export async function POST(req: NextRequest) {
  const limited = enforceIpRateLimit(req, 'digitization:preprocess', {
    maxRequests: 30,
    windowMs: 5 * 60_000,
  });
  if (limited) return limited;

  try {
    const { blockedResponse } = await checkDemoFeatureAccess(req, 'aiProcessing');
    if (blockedResponse) return blockedResponse;

    const body = await req.json();
    const { sourceFile } = body;

    if (!sourceFile) {
      return NextResponse.json({ error: 'Missing sourceFile object' }, { status: 400 });
    }

    let fileBuffer: ArrayBuffer | undefined = undefined;
    let mimeType = sourceFile.fileType || 'application/pdf';
    let fileName = sourceFile.originalFileName || 'document.pdf';

    // Retrieve real document bytes from storage reference (demo temp or production)
    if (sourceFile.storageReference) {
      const storedDoc = await retrieveDocumentForRequest(req, sourceFile.storageReference);
      if (storedDoc) {
        fileBuffer = storedDoc.buffer;
        mimeType = storedDoc.mimeType || mimeType;
        fileName = storedDoc.fileName || fileName;
      }
    }

    const pipeline = new DefaultPreprocessingPipeline();
    const pages = await pipeline.executePreprocessing(
      fileName,
      fileBuffer ? fileBuffer.byteLength : sourceFile.fileSizeBytes,
      sourceFile.pageCount,
      mimeType,
      fileBuffer
    );

    console.log(`[OPENCV] page processed (count: ${pages.length})`);

    return NextResponse.json({
      success: true,
      preprocessedPages: pages,
      preprocessingStatus: 'COMPLETED',
      updatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Preprocessing API error:', err);
    return NextResponse.json({ error: err.message || 'Preprocessing error' }, { status: 500 });
  }
}
