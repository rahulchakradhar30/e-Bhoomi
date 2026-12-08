import { adminDb } from '@/lib/firebase/admin-init';
import { DemoAuditCategory, DemoAuditLogRecord } from '@/types/demo';

const DEMO_AUDIT_COLLECTION = 'demoAuditLogs';
const DEMO_AUDIT_CONFIG_DOC = 'demoSettings/auditConfig';
const DEFAULT_AUDIT_RETENTION_DAYS = 90;

const FORBIDDEN_METADATA_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'idtoken',
  'cookie',
  'sessionsecret',
  'secret',
  'filecontent',
  'filebuffer',
  'buffer',
  'base64',
  'rawtext',
  'ocrtext',
]);

function sanitizeMetadata(
  raw?: Record<string, unknown>
): Record<string, string | number | boolean | null> | undefined {
  if (!raw) return undefined;
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (FORBIDDEN_METADATA_KEYS.has(key.toLowerCase())) continue;
    if (val === null || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      clean[key] = typeof val === 'string' ? val.slice(0, 300) : val;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export async function getDemoAuditRetentionDays(): Promise<number> {
  try {
    const snap = await adminDb.doc(DEMO_AUDIT_CONFIG_DOC).get();
    if (snap.exists) {
      const days = snap.data()?.retentionDays;
      if (typeof days === 'number' && days >= 1 && days <= 3650) {
        return days;
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_AUDIT_RETENTION_DAYS;
}

export async function setDemoAuditRetentionDays(days: number, updatedBy: string): Promise<void> {
  const clamped = Math.max(1, Math.min(3650, Math.floor(days)));
  await adminDb.doc(DEMO_AUDIT_CONFIG_DOC).set(
    {
      retentionDays: clamped,
      updatedBy,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export interface LogDemoAuditParams {
  category: DemoAuditCategory;
  action: string;
  description: string;
  actorType: 'ADMIN' | 'DEMO_USER' | 'SYSTEM';
  actorId: string;
  actorName: string;
  targetDemoAccountId?: string | null;
  targetUsername?: string | null;
  sessionId?: string | null;
  ipAddress?: string | null;
  result: 'SUCCESS' | 'FAILURE';
  metadata?: Record<string, unknown>;
}

/**
 * Append-only tamper-resistant audit log writer for Demo Access & Admin operations.
 */
export async function logDemoAuditEvent(params: LogDemoAuditParams): Promise<void> {
  try {
    const now = new Date();
    const retentionDays = await getDemoAuditRetentionDays();
    const expiresAt = new Date(now.getTime() + retentionDays * 86_400_000).toISOString();

    const docRef = adminDb.collection(DEMO_AUDIT_COLLECTION).doc();
    const record: DemoAuditLogRecord = {
      id: docRef.id,
      category: params.category,
      action: params.action,
      description: params.description.slice(0, 500),
      actorType: params.actorType,
      actorId: params.actorId,
      actorName: params.actorName,
      targetDemoAccountId: params.targetDemoAccountId || null,
      targetUsername: params.targetUsername || null,
      sessionId: params.sessionId || null,
      ipAddress: params.ipAddress || null,
      result: params.result,
      metadata: sanitizeMetadata(params.metadata),
      timestamp: now.toISOString(),
      expiresAt,
    };

    await docRef.set(record);
  } catch (err) {
    console.error('[DemoAudit] Failed to write audit log:', err);
  }
}

export async function purgeExpiredDemoAuditLogs(): Promise<number> {
  const nowIso = new Date().toISOString();
  const snap = await adminDb
    .collection(DEMO_AUDIT_COLLECTION)
    .where('expiresAt', '<', nowIso)
    .limit(200)
    .get();

  if (snap.empty) return 0;
  const batch = adminDb.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  return snap.size;
}
