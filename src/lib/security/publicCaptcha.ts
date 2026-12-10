import crypto from 'crypto';

const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const VERIFIED_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const PUBLIC_CAPTCHA_COOKIE = 'ebhoomi_search_captcha';

function getSecret(): string {
  return (
    process.env.CAPTCHA_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.NEXTAUTH_SECRET ||
    'ebhoomi-public-captcha-hmac-secret-2026'
  );
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSecret())
    .update(payloadB64)
    .digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generateRandomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CAPTCHA_CHARS.charAt(bytes[i] % CAPTCHA_CHARS.length);
  }
  return code;
}

function buildDistortedSvg(code: string): string {
  const width = 200;
  const height = 52;
  const rand = (min: number, max: number) =>
    min + (crypto.randomBytes(2).readUInt16BE(0) / 65535) * (max - min);

  const lines: string[] = [];
  for (let i = 0; i < 6; i++) {
    const x1 = rand(0, 40).toFixed(1);
    const y1 = rand(4, height - 4).toFixed(1);
    const cx = rand(60, 140).toFixed(1);
    const cy = rand(2, height - 2).toFixed(1);
    const x2 = rand(160, width).toFixed(1);
    const y2 = rand(4, height - 4).toFixed(1);
    const stroke = i % 2 === 0 ? 'rgba(11,37,69,0.22)' : 'rgba(0,102,204,0.22)';
    lines.push(`<path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}" stroke="${stroke}" stroke-width="1.4" fill="none"/>`);
  }

  const dots: string[] = [];
  for (let i = 0; i < 32; i++) {
    const cx = rand(4, width - 4).toFixed(1);
    const cy = rand(4, height - 4).toFixed(1);
    const r = rand(0.9, 1.8).toFixed(1);
    dots.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(15,23,42,0.2)"/>`);
  }

  const chars: string[] = [];
  const spacing = (width - 28) / code.length;
  for (let i = 0; i < code.length; i++) {
    const x = (18 + i * spacing + spacing * 0.25).toFixed(1);
    const y = (height / 2 + 8 + rand(-4, 4)).toFixed(1);
    const rot = rand(-16, 16).toFixed(1);
    const color = i % 2 === 0 ? '#0B2545' : '#003366';
    chars.push(
      `<text x="0" y="0" transform="translate(${x}, ${y}) rotate(${rot})" font-family="Courier New, monospace" font-size="24" font-weight="700" fill="${color}">${code[i]}</text>`
    );
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f1f5f9"/>
        <stop offset="100%" stop-color="#e2e8f0"/>
      </linearGradient>
    </defs>
    <rect width="${width}" height="${height}" rx="6" fill="url(#bg)"/>
    ${lines.join('')}
    ${dots.join('')}
    ${chars.join('')}
  </svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export function createCaptchaChallenge(): {
  challengeToken: string;
  svgDataUrl: string;
  expiresAt: number;
} {
  const code = generateRandomCode(6);
  const expiresAt = Date.now() + CHALLENGE_TTL_MS;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = Buffer.from(JSON.stringify({ code, expiresAt, nonce })).toString('base64url');
  const sig = signPayload(payload);

  return {
    challengeToken: `${payload}.${sig}`,
    svgDataUrl: buildDistortedSvg(code),
    expiresAt,
  };
}

export function verifyCaptchaChallenge(
  challengeToken: string,
  answer: string
): { valid: true; verificationToken: string; expiresAt: number } | { valid: false; error: string } {
  if (!challengeToken || !answer) {
    return { valid: false, error: 'Security captcha code is required.' };
  }

  const parts = challengeToken.split('.');
  if (parts.length !== 2) {
    return { valid: false, error: 'Invalid captcha challenge.' };
  }

  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (!safeEqual(sig, expectedSig)) {
    return { valid: false, error: 'Tampered captcha challenge.' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.expiresAt || Date.now() > parsed.expiresAt) {
      return { valid: false, error: 'Security captcha expired. Please refresh and try again.' };
    }

    const normalizedAnswer = answer.trim().toUpperCase();
    const expectedCode = String(parsed.code || '').toUpperCase();
    if (!expectedCode || !safeEqual(normalizedAnswer, expectedCode)) {
      return { valid: false, error: 'Incorrect security captcha code. Please try again.' };
    }

    const verifiedExpiresAt = Date.now() + VERIFIED_TTL_MS;
    const vNonce = crypto.randomBytes(8).toString('hex');
    const vPayload = Buffer.from(
      JSON.stringify({ verified: true, expiresAt: verifiedExpiresAt, nonce: vNonce })
    ).toString('base64url');
    const vSig = signPayload(vPayload);

    return {
      valid: true,
      verificationToken: `${vPayload}.${vSig}`,
      expiresAt: verifiedExpiresAt,
    };
  } catch {
    return { valid: false, error: 'Invalid captcha challenge.' };
  }
}

export function verifySearchToken(token?: string | null): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (!safeEqual(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    return Boolean(parsed.verified && parsed.expiresAt && Date.now() <= parsed.expiresAt);
  } catch {
    return false;
  }
}
