import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { DemoSessionLocation } from '@/types/demo';

export const DEMO_SESSION_COOKIE_NAME = 'ebhoomi_demo_session';

function getSigningSecret(): string {
  const secret =
    process.env.DEMO_SESSION_SECRET ||
    process.env.FIREBASE_ADMIN_PRIVATE_KEY ||
    process.env.CLOUDINARY_API_SECRET ||
    'ebhoomi-demo-ephemeral-signing-key-dev';
  return crypto.createHash('sha256').update(secret).digest('hex');
}

/**
 * Hash a demo password with scrypt + 16-byte random salt.
 */
export function hashDemoPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Constant-time verification of a demo password against a stored scrypt hash.
 */
export function verifyDemoPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuffer = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuffer.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuffer, derived);
  } catch {
    return false;
  }
}

export function hashSessionSecret(rawSecret: string): string {
  return crypto.createHash('sha256').update(rawSecret).digest('hex');
}

export function createSignedSessionCookieValue(sessionId: string, rawSecret: string): string {
  const payload = `${sessionId}.${rawSecret}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifySignedSessionCookieValue(
  cookieValue: string
): { sessionId: string; tokenHash: string } | null {
  if (!cookieValue || typeof cookieValue !== 'string') return null;
  const parts = cookieValue.split('.');
  if (parts.length !== 3) return null;
  const [sessionId, rawSecret, providedSig] = parts;
  if (!sessionId || !rawSecret || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${sessionId}.${rawSecret}`)
    .digest('hex');

  try {
    const a = Buffer.from(providedSig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    return {
      sessionId,
      tokenHash: hashSessionSecret(rawSecret),
    };
  } catch {
    return null;
  }
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

export function parseDeviceInfo(userAgent: string): string {
  if (!userAgent) return 'Unknown Device';
  let browser = 'Unknown Browser';
  if (userAgent.includes('Edg/')) browser = 'Microsoft Edge';
  else if (userAgent.includes('Chrome/')) browser = 'Google Chrome';
  else if (userAgent.includes('Firefox/')) browser = 'Mozilla Firefox';
  else if (userAgent.includes('Safari/') && !userAgent.includes('Chrome/')) browser = 'Apple Safari';

  let os = 'Unknown OS';
  if (userAgent.includes('Windows')) os = 'Windows';
  else if (userAgent.includes('Mac OS X')) os = 'macOS';
  else if (userAgent.includes('Android')) os = 'Android';
  else if (userAgent.includes('iPhone') || userAgent.includes('iPad')) os = 'iOS';
  else if (userAgent.includes('Linux')) os = 'Linux';

  return `${browser} on ${os}`;
}

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  return false;
}

/**
 * Resolves approximate geographical location using IP-based geolocation only.
 * Never requests GPS or precise location. Clearly marked as approximate.
 */
export async function resolveApproximateIpLocation(ip: string): Promise<DemoSessionLocation> {
  if (isPrivateOrLocalIp(ip)) {
    return {
      city: 'Local Network',
      region: 'Private / Loopback',
      country: 'Localhost',
      source: 'IP_GEOLOCATION',
      approximate: true,
      note: 'Approximate IP-based location (local/private network address)',
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (!data.error) {
        return {
          city: data.city || 'Unknown City',
          region: data.region || data.region_code || 'Unknown State/Region',
          country: data.country_name || data.country || 'Unknown Country',
          source: 'IP_GEOLOCATION',
          approximate: true,
          note: 'Approximate IP-based location only',
        };
      }
    }
  } catch {
    // Graceful fallback if geolocation service is unreachable
  }

  return {
    city: 'Unavailable',
    region: 'Unavailable',
    country: 'Unavailable',
    source: 'IP_GEOLOCATION',
    approximate: true,
    note: 'Approximate IP-based location lookup unavailable',
  };
}
