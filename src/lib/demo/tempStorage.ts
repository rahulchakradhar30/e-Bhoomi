import fs from 'fs';
import os from 'os';
import path from 'path';
import { DigitizationCaseDocument } from '@/types/digitizationCase';

export const DEMO_TEMP_PREFIX = 'demo-temp://';

const DEFAULT_RETENTION_MS = parseInt(
  process.env.DEMO_TEMP_MAX_RETENTION_MS || String(30 * 60 * 1000),
  10
); // 30 minutes default fallback

interface TempFileEntry {
  storageReference: string;
  sessionId: string;
  filePath: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  createdAt: number;
  expiresAt: number;
}

interface TempSessionStore {
  files: Map<string, TempFileEntry>; // storageReference -> entry
  cases: Map<string, Map<string, DigitizationCaseDocument>>; // sessionId -> (caseId -> caseDoc)
  sessionExpiresAt: Map<string, number>; // sessionId -> timestamp
}

const TEMP_ROOT_DIR = path.join(os.tmpdir(), 'ebhoomi-demo-temp');

function getStore(): TempSessionStore {
  const g = globalThis as any;
  if (!g.__EBHOOMI_DEMO_TEMP_STORE__) {
    g.__EBHOOMI_DEMO_TEMP_STORE__ = {
      files: new Map<string, TempFileEntry>(),
      cases: new Map<string, Map<string, DigitizationCaseDocument>>(),
      sessionExpiresAt: new Map<string, number>(),
    } as TempSessionStore;
  }
  return g.__EBHOOMI_DEMO_TEMP_STORE__ as TempSessionStore;
}

function sanitizeSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

function ensureSessionDir(sessionId: string): string {
  const safeSession = sanitizeSegment(sessionId);
  const dir = path.join(TEMP_ROOT_DIR, safeSession);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Background sweeper that removes expired temporary files, directories, and session outputs.
 */
export function ensureDemoCleanupSweeperStarted(): void {
  const g = globalThis as any;
  if (g.__EBHOOMI_DEMO_SWEEPER_STARTED__) return;
  g.__EBHOOMI_DEMO_SWEEPER_STARTED__ = true;

  const timer = setInterval(() => {
    try {
      cleanupExpiredDemoData();
    } catch (err) {
      console.error('[DemoTempStorage] Sweeper error:', err);
    }
  }, 60_000);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}

export function isDemoStorageReference(ref: string | null | undefined): boolean {
  return typeof ref === 'string' && ref.startsWith(DEMO_TEMP_PREFIX);
}

export function createDemoStorageReference(sessionId: string, refId: string, fileName: string): string {
  const safeSession = sanitizeSegment(sessionId);
  const safeRef = sanitizeSegment(refId);
  const safeName = sanitizeSegment(fileName);
  return `${DEMO_TEMP_PREFIX}${safeSession}/${safeRef}/${safeName}`;
}

export function storeDemoTempFile(
  sessionId: string,
  storageReference: string,
  buffer: ArrayBuffer,
  mimeType: string,
  fileName: string,
  retentionMs: number = DEFAULT_RETENTION_MS
): void {
  ensureDemoCleanupSweeperStarted();
  const store = getStore();
  const dir = ensureSessionDir(sessionId);
  const safeName = sanitizeSegment(`${Date.now()}_${fileName}`);
  const filePath = path.join(dir, safeName);

  fs.writeFileSync(filePath, Buffer.from(buffer));

  const now = Date.now();
  const expiresAt = now + retentionMs;
  store.files.set(storageReference, {
    storageReference,
    sessionId,
    filePath,
    mimeType,
    fileName,
    sizeBytes: buffer.byteLength,
    createdAt: now,
    expiresAt,
  });
  store.sessionExpiresAt.set(sessionId, Math.max(store.sessionExpiresAt.get(sessionId) || 0, expiresAt));
}

export function retrieveDemoTempFile(
  sessionId: string,
  storageReference: string
): { buffer: ArrayBuffer; mimeType: string; fileName: string } | null {
  ensureDemoCleanupSweeperStarted();
  const store = getStore();
  const entry = store.files.get(storageReference);

  if (!entry) return null;
  // Strict session isolation: only the owning demo session can read this file
  if (entry.sessionId !== sessionId) return null;

  if (Date.now() > entry.expiresAt) {
    deleteDemoTempFile(storageReference);
    return null;
  }

  try {
    if (!fs.existsSync(entry.filePath)) {
      store.files.delete(storageReference);
      return null;
    }
    const buf = fs.readFileSync(entry.filePath);
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    return {
      buffer: arrayBuffer,
      mimeType: entry.mimeType,
      fileName: entry.fileName,
    };
  } catch {
    return null;
  }
}

export function deleteDemoTempFile(storageReference: string): boolean {
  const store = getStore();
  const entry = store.files.get(storageReference);
  if (!entry) return false;

  try {
    if (fs.existsSync(entry.filePath)) {
      fs.unlinkSync(entry.filePath);
    }
  } catch {
    // ignore unlink errors
  }
  store.files.delete(storageReference);
  return true;
}

export function saveDemoSessionCase(
  sessionId: string,
  caseDoc: DigitizationCaseDocument,
  retentionMs: number = DEFAULT_RETENTION_MS
): void {
  ensureDemoCleanupSweeperStarted();
  const store = getStore();
  let sessionCases = store.cases.get(sessionId);
  if (!sessionCases) {
    sessionCases = new Map<string, DigitizationCaseDocument>();
    store.cases.set(sessionId, sessionCases);
  }
  sessionCases.set(caseDoc.caseId, caseDoc);
  store.sessionExpiresAt.set(sessionId, Math.max(store.sessionExpiresAt.get(sessionId) || 0, Date.now() + retentionMs));
}

export function getDemoSessionCases(sessionId: string): DigitizationCaseDocument[] {
  ensureDemoCleanupSweeperStarted();
  const store = getStore();
  const exp = store.sessionExpiresAt.get(sessionId);
  if (exp && Date.now() > exp) {
    cleanupDemoSessionTempData(sessionId);
    return [];
  }
  const sessionCases = store.cases.get(sessionId);
  if (!sessionCases) return [];
  return Array.from(sessionCases.values()).sort((a, b) => {
    const tA = new Date(a.finalizedAt || a.updatedAt || a.createdAt || 0).getTime();
    const tB = new Date(b.finalizedAt || b.updatedAt || b.createdAt || 0).getTime();
    return tB - tA;
  });
}

export function getDemoSessionCaseById(sessionId: string, caseId: string): DigitizationCaseDocument | null {
  const cases = getDemoSessionCases(sessionId);
  return cases.find((c) => c.caseId === caseId) || null;
}

/**
 * Deletes ALL temporary files, directories, and temporary processing outputs for a demo session.
 */
export function cleanupDemoSessionTempData(sessionId: string): number {
  const store = getStore();
  let removedFiles = 0;

  for (const [ref, entry] of store.files.entries()) {
    if (entry.sessionId === sessionId) {
      try {
        if (fs.existsSync(entry.filePath)) {
          fs.unlinkSync(entry.filePath);
        }
      } catch {
        // ignore
      }
      store.files.delete(ref);
      removedFiles++;
    }
  }

  // Remove session temp directory recursively
  try {
    const dir = path.join(TEMP_ROOT_DIR, sanitizeSegment(sessionId));
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch {
    // ignore
  }

  store.cases.delete(sessionId);
  store.sessionExpiresAt.delete(sessionId);
  return removedFiles;
}

/**
 * Fallback sweeper to clean up expired/abandoned demo files & orphaned temp directories.
 */
export function cleanupExpiredDemoData(): { removedFiles: number; removedSessions: number } {
  const store = getStore();
  const now = Date.now();
  let removedFiles = 0;
  let removedSessions = 0;

  for (const [ref, entry] of store.files.entries()) {
    if (now > entry.expiresAt) {
      if (deleteDemoTempFile(ref)) {
        removedFiles++;
      }
    }
  }

  for (const [sessionId, exp] of store.sessionExpiresAt.entries()) {
    if (now > exp) {
      removedFiles += cleanupDemoSessionTempData(sessionId);
      removedSessions++;
    }
  }

  // Clean up any orphaned directories on disk older than DEFAULT_RETENTION_MS
  try {
    if (fs.existsSync(TEMP_ROOT_DIR)) {
      const entries = fs.readdirSync(TEMP_ROOT_DIR, { withFileTypes: true });
      for (const ent of entries) {
        if (ent.isDirectory()) {
          const fullDir = path.join(TEMP_ROOT_DIR, ent.name);
          const stat = fs.statSync(fullDir);
          if (now - stat.mtimeMs > DEFAULT_RETENTION_MS && !store.sessionExpiresAt.has(ent.name)) {
            fs.rmSync(fullDir, { recursive: true, force: true });
            removedSessions++;
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return { removedFiles, removedSessions };
}
