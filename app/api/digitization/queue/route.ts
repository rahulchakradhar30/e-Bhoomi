import { NextRequest, NextResponse } from 'next/server';
import { enforceIpRateLimit, getRateLimitIp } from '@/lib/security/rateLimiter';
import { virtualDigitizationQueue } from '@/lib/security/virtualQueue';

export const dynamic = 'force-dynamic';

/**
 * POST /api/digitization/queue
 * Enqueues a VRO digitization job into the Virtual Queue (or immediately grants an ACTIVE slot).
 */
export async function POST(req: NextRequest) {
  const limited = enforceIpRateLimit(req, 'digitization-queue:enqueue', {
    maxRequests: 30,
    windowMs: 60_000,
    message: 'Too many digitization queue requests. Please wait before starting another job.',
  });
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const caseId = typeof body?.caseId === 'string' ? body.caseId : undefined;
    const actorKey = getRateLimitIp(req);

    const result = virtualDigitizationQueue.enqueue(actorKey, caseId);
    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          code: 'QUEUE_FULL',
          error: `Digitization virtual queue is at full capacity. Please retry in ${result.retryAfterSeconds}s.`,
          retryAfterSeconds: result.retryAfterSeconds,
        },
        {
          status: 503,
          headers: { 'Retry-After': String(result.retryAfterSeconds) },
        }
      );
    }

    return NextResponse.json({
      success: true,
      ...result.snapshot,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to enqueue digitization job.' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/digitization/queue?ticketId=... (or ?stats=true)
 * Polls queue position / heartbeat and promotes waiting VROs when slots free up.
 */
export async function GET(req: NextRequest) {
  const ticketId = req.nextUrl.searchParams.get('ticketId');
  const statsOnly = req.nextUrl.searchParams.get('stats') === 'true';

  if (statsOnly) {
    return NextResponse.json({
      success: true,
      stats: virtualDigitizationQueue.getStats(),
    });
  }

  if (!ticketId) {
    return NextResponse.json({ error: 'ticketId query parameter is required.' }, { status: 400 });
  }

  const snapshot = virtualDigitizationQueue.poll(ticketId);
  if (!snapshot) {
    return NextResponse.json(
      {
        success: false,
        code: 'TICKET_NOT_FOUND',
        error: 'Queue ticket expired or not found. Re-acquiring slot...',
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    success: true,
    ...snapshot,
  });
}

/**
 * DELETE /api/digitization/queue?ticketId=...
 * Releases an ACTIVE or QUEUED slot when digitization completes, fails, or is cancelled.
 */
export async function DELETE(req: NextRequest) {
  const ticketId = req.nextUrl.searchParams.get('ticketId');
  if (!ticketId) {
    return NextResponse.json({ error: 'ticketId query parameter is required.' }, { status: 400 });
  }

  const released = virtualDigitizationQueue.release(ticketId);
  return NextResponse.json({
    success: true,
    released,
  });
}
