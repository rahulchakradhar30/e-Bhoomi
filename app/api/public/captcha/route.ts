import { NextRequest, NextResponse } from 'next/server';
import {
  createCaptchaChallenge,
  verifyCaptchaChallenge,
  PUBLIC_CAPTCHA_COOKIE,
} from '@/lib/security/publicCaptcha';

export const dynamic = 'force-dynamic';

export async function GET() {
  const challenge = createCaptchaChallenge();
  return NextResponse.json(challenge, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { challengeToken, answer, honeypot, elapsedMs } = body || {};

    // Reject automated bots filling hidden honeypot fields
    if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
      return NextResponse.json(
        { verified: false, error: 'Automated submission rejected.' },
        { status: 403 }
      );
    }

    // Reject inhumanly fast form submissions (< 500ms)
    if (typeof elapsedMs === 'number' && elapsedMs < 500) {
      return NextResponse.json(
        { verified: false, error: 'Please complete the security captcha manually.' },
        { status: 403 }
      );
    }

    const result = verifyCaptchaChallenge(String(challengeToken || ''), String(answer || ''));
    if (!result.valid) {
      return NextResponse.json(
        { verified: false, error: result.error },
        { status: 400 }
      );
    }

    const response = NextResponse.json({
      verified: true,
      verificationToken: result.verificationToken,
      expiresAt: result.expiresAt,
    });

    response.cookies.set(PUBLIC_CAPTCHA_COOKIE, result.verificationToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    });

    return response;
  } catch {
    return NextResponse.json(
      { verified: false, error: 'Invalid captcha verification request.' },
      { status: 400 }
    );
  }
}
