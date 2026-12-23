import crypto from 'crypto';

export type QueueTicketStatus = 'QUEUED' | 'ACTIVE' | 'COMPLETED' | 'EXPIRED';

export interface QueueTicket {
  ticketId: string;
  actorKey: string;
  caseId?: string;
  status: QueueTicketStatus;
  enqueuedAt: number;
  activatedAt?: number;
  lastHeartbeatAt: number;
}

export interface QueueSnapshot {
  ticketId: string;
  status: QueueTicketStatus;
  position: number; // 0 when ACTIVE, 1-based when QUEUED
  totalQueued: number;
  activeCount: number;
  maxConcurrent: number;
  estimatedWaitSeconds: number;
}

const MAX_CONCURRENT_JOBS = Math.max(
  1,
  Number(process.env.DIGITIZATION_MAX_CONCURRENCY || 25)
);
const MAX_QUEUE_DEPTH = Math.max(
  10,
  Number(process.env.DIGITIZATION_MAX_QUEUE_SIZE || 2000)
);
const QUEUE_HEARTBEAT_TTL_MS = 60_000; // Drop abandoned queued tabs after 60s without poll
const ACTIVE_LEASE_TTL_MS = 180_000;  // Reclaim stuck active slots after 3 min

class VirtualDigitizationQueue {
  private activeTickets = new Map<string, QueueTicket>();
  private waitingQueue: QueueTicket[] = [];
  private ticketsById = new Map<string, QueueTicket>();
  private avgDurationMs = 8_000; // Rolling average job duration (default 8s)

  private pruneAndPromote(): void {
    const now = Date.now();

    // 1. Reclaim expired active leases
    for (const [id, ticket] of this.activeTickets.entries()) {
      if (now - ticket.lastHeartbeatAt > ACTIVE_LEASE_TTL_MS) {
        ticket.status = 'EXPIRED';
        this.activeTickets.delete(id);
        this.ticketsById.delete(id);
      }
    }

    // 2. Evict abandoned queued tickets
    this.waitingQueue = this.waitingQueue.filter((ticket) => {
      if (now - ticket.lastHeartbeatAt > QUEUE_HEARTBEAT_TTL_MS) {
        ticket.status = 'EXPIRED';
        this.ticketsById.delete(ticket.ticketId);
        return false;
      }
      return true;
    });

    // 3. Promote waiting tickets into free active slots (FIFO)
    while (this.activeTickets.size < MAX_CONCURRENT_JOBS && this.waitingQueue.length > 0) {
      const next = this.waitingQueue.shift()!;
      next.status = 'ACTIVE';
      next.activatedAt = now;
      next.lastHeartbeatAt = now;
      this.activeTickets.set(next.ticketId, next);
    }
  }

  private buildSnapshot(ticket: QueueTicket): QueueSnapshot {
    const position =
      ticket.status === 'ACTIVE'
        ? 0
        : this.waitingQueue.findIndex((t) => t.ticketId === ticket.ticketId) + 1;

    const batchesAhead =
      position > 0 ? Math.ceil(position / MAX_CONCURRENT_JOBS) : 0;
    const estimatedWaitSeconds = Math.ceil((batchesAhead * this.avgDurationMs) / 1000);

    return {
      ticketId: ticket.ticketId,
      status: ticket.status,
      position,
      totalQueued: this.waitingQueue.length,
      activeCount: this.activeTickets.size,
      maxConcurrent: MAX_CONCURRENT_JOBS,
      estimatedWaitSeconds,
    };
  }

  public enqueue(actorKey: string, caseId?: string): { ok: true; snapshot: QueueSnapshot } | { ok: false; retryAfterSeconds: number } {
    this.pruneAndPromote();

    if (this.waitingQueue.length >= MAX_QUEUE_DEPTH) {
      return {
        ok: false,
        retryAfterSeconds: Math.max(15, Math.ceil(this.avgDurationMs / 1000)),
      };
    }

    const now = Date.now();
    const ticketId = `VQ-${now.toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const ticket: QueueTicket = {
      ticketId,
      actorKey,
      caseId,
      status: 'QUEUED',
      enqueuedAt: now,
      lastHeartbeatAt: now,
    };

    if (this.activeTickets.size < MAX_CONCURRENT_JOBS && this.waitingQueue.length === 0) {
      ticket.status = 'ACTIVE';
      ticket.activatedAt = now;
      this.activeTickets.set(ticketId, ticket);
    } else {
      this.waitingQueue.push(ticket);
    }

    this.ticketsById.set(ticketId, ticket);
    return { ok: true, snapshot: this.buildSnapshot(ticket) };
  }

  public poll(ticketId: string): QueueSnapshot | null {
    this.pruneAndPromote();
    const ticket = this.ticketsById.get(ticketId);
    if (!ticket) return null;

    ticket.lastHeartbeatAt = Date.now();
    return this.buildSnapshot(ticket);
  }

  public release(ticketId: string): boolean {
    const ticket = this.ticketsById.get(ticketId);
    if (!ticket) return false;

    const now = Date.now();
    if (ticket.status === 'ACTIVE' && ticket.activatedAt) {
      const duration = Math.max(1000, now - ticket.activatedAt);
      // Exponential moving average
      this.avgDurationMs = Math.round(this.avgDurationMs * 0.8 + duration * 0.2);
    }

    ticket.status = 'COMPLETED';
    this.activeTickets.delete(ticketId);
    this.waitingQueue = this.waitingQueue.filter((t) => t.ticketId !== ticketId);
    this.ticketsById.delete(ticketId);

    this.pruneAndPromote();
    return true;
  }

  public getStats() {
    this.pruneAndPromote();
    return {
      activeCount: this.activeTickets.size,
      totalQueued: this.waitingQueue.length,
      maxConcurrent: MAX_CONCURRENT_JOBS,
      maxQueueDepth: MAX_QUEUE_DEPTH,
      avgDurationMs: this.avgDurationMs,
    };
  }
}

// Preserve singleton across Next.js HMR reloads in dev
const globalForQueue = globalThis as unknown as { __eBhoomiVirtualQueue?: VirtualDigitizationQueue };
export const virtualDigitizationQueue =
  globalForQueue.__eBhoomiVirtualQueue || new VirtualDigitizationQueue();
if (process.env.NODE_ENV !== 'production') {
  globalForQueue.__eBhoomiVirtualQueue = virtualDigitizationQueue;
}
