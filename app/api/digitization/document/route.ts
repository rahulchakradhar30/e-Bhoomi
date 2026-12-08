import { NextRequest, NextResponse } from 'next/server';
import { cloudinaryStorage } from '@/lib/storage/cloudinaryService';
import { getDemoSessionFromRequest } from '@/lib/demo/demoAuth';
import { isDemoStorageReference, retrieveDemoTempFile } from '@/lib/demo/tempStorage';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ref = searchParams.get('ref');

    if (!ref) {
      return NextResponse.json({ error: 'Missing document storage reference (ref)' }, { status: 400 });
    }

    let doc: { buffer: ArrayBuffer; mimeType: string; fileName: string } | null = null;
    const isDemoRef = isDemoStorageReference(ref);

    if (isDemoRef) {
      const demoCtx = await getDemoSessionFromRequest(req);
      if (!demoCtx) {
        return NextResponse.json({ error: 'Unauthorized or expired demo session' }, { status: 401 });
      }
      doc = retrieveDemoTempFile(demoCtx.session.sessionId, ref);
    } else {
      doc = await cloudinaryStorage.retrieveDocument(ref);
    }

    if (!doc || !doc.buffer) {
      return NextResponse.json({ error: 'Document not found in storage' }, { status: 404 });
    }

    const mimeType = doc.mimeType || 'application/pdf';
    const fileName = doc.fileName || 'document.pdf';

    return new NextResponse(doc.buffer, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': `inline; filename="${fileName}"`,
        'Cache-Control': isDemoRef ? 'no-store, private' : 'public, max-age=3600',
      },
    });
  } catch (err: any) {
    console.error('Document stream error:', err);
    return NextResponse.json({ error: err.message || 'Failed to stream document' }, { status: 500 });
  }
}
