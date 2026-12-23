'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Eye, EyeOff, KeyRound, AlertCircle, Loader2, CheckCircle2, ArrowLeft, Mail, Info, Lock, RefreshCw, User } from 'lucide-react';
import { resolveDashboardRoute } from '@/services/authService';
import { signInWithEmailPassword, signOut, requestPasswordReset } from '@/lib/services/authService';
import { getOfficerByAuthUid } from '@/lib/services/officerService';
import { getUserProfile } from '@/lib/services/userService';
import { useAuth } from '@/context/AuthContext';
import { SecurityCaptcha, generateCaptchaCode } from './SecurityCaptcha';
import { useDevToolsProtection } from '@/hooks/useDevToolsProtection';
import { DevToolsBlockedCard } from './DevToolsBlockedCard';

type LoginStep = 'CREDENTIALS' | 'AUTHENTICATING';
type FormMode = 'LOGIN' | 'FORGOT_PASSWORD' | 'ADMIN_OTP' | 'ADMIN_SUCCESS';

export const OfficerLogin: React.FC = () => {
  const router = useRouter();
  const { refreshDemoSession } = useAuth();
  const { devToolsOpen } = useDevToolsProtection(true);
  const [mode, setMode] = useState<FormMode>('LOGIN');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<LoginStep>('CREDENTIALS');
  const [loadingLabel, setLoadingLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDemoIdDetected, setIsDemoIdDetected] = useState(false);

  // Forgot password state
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // Admin 2FA OTP state
  const [adminIdToken, setAdminIdToken] = useState('');
  const [adminOtp, setAdminOtp] = useState('');
  const [adminOtpLoading, setAdminOtpLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Captcha state (initialized client-side to prevent hydration mismatch)
  const [captchaCode, setCaptchaCode] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');

  const refreshCaptcha = () => {
    setCaptchaCode(generateCaptchaCode());
    setCaptchaInput('');
  };

  useEffect(() => {
    setCaptchaCode(generateCaptchaCode());
  }, []);

  // Identify whether the entered Login ID belongs to a Demo User account
  useEffect(() => {
    const trimmed = loginId.trim();
    if (!trimmed || trimmed.length < 3 || trimmed.includes('@')) {
      setIsDemoIdDetected(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/demo/auth/check-username', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ loginId: trimmed }),
        });
        if (!cancelled && res.ok) {
          const data = await res.json();
          const detected = !!data?.isDemoAccount;
          setIsDemoIdDetected(detected);
          if (detected && mode === 'FORGOT_PASSWORD') {
            setMode('LOGIN');
          }
        }
      } catch {
        // ignore network errors during check
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loginId, mode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!captchaCode || captchaInput.trim().toUpperCase() !== captchaCode) {
      setError('Invalid security captcha. Please enter the code shown.');
      refreshCaptcha();
      return;
    }

    setStep('AUTHENTICATING');

    try {
      const input = loginId.trim();

      // Server-side brute-force lockout & rate-limit check
      const guardRes = await fetch('/api/auth/security-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CHECK_LOGIN', loginId: input }),
      });
      if (!guardRes.ok) {
        const guardData = await guardRes.json().catch(() => ({}));
        throw new Error(guardData.error || 'Too many failed attempts. Please wait before retrying.');
      }

      // Check if this is a Demo User account (never uses email or Firebase Auth)
      let isDemo = isDemoIdDetected;
      if (!isDemo && input && !input.includes('@')) {
        const checkRes = await fetch('/api/demo/auth/check-username', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ loginId: input }),
        });
        if (checkRes.ok) {
          const checkData = await checkRes.json();
          isDemo = !!checkData?.isDemoAccount;
          setIsDemoIdDetected(isDemo);
        }
      }

      if (isDemo) {
        setLoadingLabel('Authenticating demo session...');
        const demoRes = await fetch('/api/demo/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: input, password }),
        });
        const demoData = await demoRes.json();
        if (!demoRes.ok || !demoData.success) {
          setError(demoData.error || 'Invalid Demo User ID or password.');
          setStep('CREDENTIALS');
          return;
        }
        await refreshDemoSession();
        router.push('/officer/dashboard');
        return;
      }

      let emailToUse: string;

      if (input.includes('@')) {
        emailToUse = input.toLowerCase();
        setLoadingLabel('Verifying credentials...');
      } else {
        setLoadingLabel('Resolving officer identity...');
        const res = await fetch('/api/auth/resolve-login-id', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ loginId: input }),
        });

        const data = await res.json();
        if (res.ok && data.email) {
          emailToUse = data.email;
        } else {
          // Fallback for System Admin IDs formatted as <id>@e-bhoomi.gov.in
          emailToUse = `${input.toLowerCase()}@e-bhoomi.gov.in`;
        }
        setLoadingLabel('Authenticating account...');
      }

      const user = await signInWithEmailPassword(emailToUse, password);
      setLoadingLabel('Loading account profile...');

      const [officer, userProfile] = await Promise.all([
        getOfficerByAuthUid(user.uid),
        getUserProfile(user.uid),
      ]);

      const resolvedRole = officer?.roleId || userProfile?.role;
      const isSystemAdmin = resolvedRole === 'SYSTEM_ADMIN' || String(resolvedRole) === 'ADMIN';

      if (isSystemAdmin) {
        setLoadingLabel('Dispatching admin security code...');
        const token = await user.getIdToken(true);
        const otpRes = await fetch('/api/auth/admin-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: token }),
        });

        if (!otpRes.ok) {
          await signOut();
          throw new Error('Failed to verify administrator security clearance.');
        }

        setAdminIdToken(token);
        setAdminOtp('');
        setMode('ADMIN_OTP');
        setStep('CREDENTIALS');
        startResendCooldown();
        return;
      }

      if (!officer) {
        if (userProfile) {
          if (userProfile.mustChangePassword) {
            router.push('/auth/change-password');
            return;
          }
          router.push(resolveDashboardRoute(userProfile.role));
          return;
        }
        throw new Error('No officer profile found for this account. Contact your administrator.');
      }

      if (officer.accountStatus !== 'ACTIVE') {
        throw new Error(`Account is ${(officer.accountStatus || 'inactive').toLowerCase()}. Contact your administrator.`);
      }

      if (officer.mustChangePassword) {
        router.push('/auth/change-password');
        return;
      }

      await fetch('/api/auth/security-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REPORT_SUCCESS', loginId: input }),
      }).catch(() => {});

      router.push(resolveDashboardRoute(officer.roleId));

    } catch (err: any) {
      console.error('[OfficerLogin] Authentication error:', err);
      const msg = err instanceof Error ? err.message : String(err);

      // Report failed attempt to server-side security guard (unless already a lockout error)
      let lockoutMsg: string | null = null;
      if (!msg.includes('temporarily locked') && !msg.includes('Too many failed')) {
        try {
          const failRes = await fetch('/api/auth/security-guard', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'REPORT_FAILURE', loginId: loginId.trim() }),
          });
          const failData = await failRes.json().catch(() => ({}));
          if (failRes.status === 429 && failData.error) {
            lockoutMsg = failData.error;
          } else if (typeof failData.remainingAttempts === 'number' && failData.remainingAttempts <= 2) {
            lockoutMsg = `Invalid ID or password. (${failData.remainingAttempts} attempt${failData.remainingAttempts === 1 ? '' : 's'} remaining before temporary lockout)`;
          }
        } catch {
          // Non-fatal
        }
      }

      if (lockoutMsg) {
        setError(lockoutMsg);
      } else if (msg && (msg.includes('temporarily locked') || msg.includes('Too many failed') || msg.includes('found') || msg.includes('inactive') || msg.includes('recognised') || msg.includes('profile') || msg.includes('administrator') || msg.includes('clearance'))) {
        setError(msg);
      } else {
        setError('Invalid ID or password.');
      }
      refreshCaptcha();
      setStep('CREDENTIALS');
    }
  };

  const startResendCooldown = () => {
    setResendCooldown(60);
    const interval = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleAdminOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminOtpLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/admin-otp', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: adminIdToken, otp: adminOtp.replace(/\s/g, '') }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.code === 'otp/expired' || data.code === 'otp/max-attempts') {
          await signOut();
          setMode('LOGIN');
          setAdminIdToken('');
          setAdminOtp('');
          refreshCaptcha();
        }
        throw new Error('Invalid security code.');
      }

      setMode('ADMIN_SUCCESS');
      setTimeout(() => router.push('/admin/dashboard'), 600);
    } catch {
      setError('Invalid security code.');
    } finally {
      setAdminOtpLoading(false);
    }
  };

  const handleResendAdminOtp = async () => {
    if (resendCooldown > 0 || !adminIdToken) return;
    setAdminOtpLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/admin-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: adminIdToken }),
      });
      if (!res.ok) throw new Error('Resend failed.');
      setAdminOtp('');
      startResendCooldown();
    } catch {
      setError('Failed to resend security code.');
    } finally {
      setAdminOtpLoading(false);
    }
  };

  const handleCancelAdminOtp = async () => {
    await signOut();
    setMode('LOGIN');
    setAdminIdToken('');
    setAdminOtp('');
    setError(null);
    refreshCaptcha();
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSent(false);

    if (!captchaCode || captchaInput.trim().toUpperCase() !== captchaCode) {
      setError('Invalid security captcha. Please enter the code shown.');
      refreshCaptcha();
      return;
    }

    const input = loginId.trim();
    if (!input) {
      setError('Please enter your User ID.');
      return;
    }

    setResetLoading(true);

    try {
      const guardRes = await fetch('/api/auth/security-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CHECK_FORGOT_PASSWORD', loginId: input }),
      });
      if (!guardRes.ok) {
        const guardData = await guardRes.json().catch(() => ({}));
        setError(guardData.error || 'Too many password recovery requests. Please wait.');
        refreshCaptcha();
        return;
      }

      const res = await fetch('/api/auth/resolve-login-id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId: input, purpose: 'FORGOT_PASSWORD' }),
      });
      const data = await res.json();

      if (input.includes('@')) {
        if (!res.ok || !data.isAdmin || !data.email) {
          setError(data?.message || 'Email recovery is allowed only for System Administrators. Please enter your User ID.');
          refreshCaptcha();
          return;
        }
        await requestPasswordReset(data.email);
        setResetSent(true);
        return;
      }

      if (res.ok && data.email) {
        await requestPasswordReset(data.email);
      }
      setResetSent(true);
    } catch {
      // Processed confidentially
      setResetSent(true);
    } finally {
      setResetLoading(false);
    }
  };

  const isLoading = step === 'AUTHENTICATING';

  if (devToolsOpen) {
    return <DevToolsBlockedCard />;
  }

  return (
    <div className="modern-login-card">
      <div className="modern-login-avatar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/e-bhoomi-logo.svg" alt="e-Bhoomi Logo" draggable={false} />
      </div>

      <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
        <h1 className="simple-login-title" style={{ margin: 0, fontSize: '1.25rem', letterSpacing: '0.08em' }}>
          {mode === 'FORGOT_PASSWORD'
            ? 'FORGOT PASSWORD'
            : mode === 'ADMIN_OTP' || mode === 'ADMIN_SUCCESS'
            ? 'SECURITY VERIFICATION'
            : 'LOGIN'}
        </h1>
      </div>

      {mode === 'ADMIN_SUCCESS' ? (
        <div style={{ textAlign: 'center', padding: '24px 0' }}>
          <CheckCircle2 className="w-12 h-12 mx-auto" style={{ color: '#059669', marginBottom: 12 }} />
          <h2 style={{ fontSize: 18, fontWeight: 700, color: '#0B2545', margin: 0 }}>
            Identity Verified
          </h2>
          <p style={{ fontSize: 13, color: '#475569', marginTop: 6 }}>
            Redirecting to Dashboard...
          </p>
        </div>
      ) : mode === 'ADMIN_OTP' ? (
        <form onSubmit={handleAdminOtpSubmit} className="simple-login-form">
          <div style={{
            background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8,
            padding: '14px', marginBottom: '16px', display: 'flex', alignItems: 'flex-start', gap: '10px'
          }}>
            <Mail className="w-5 h-5 flex-shrink-0" style={{ color: '#059669', marginTop: 2 }} />
            <div>
              <p style={{ margin: 0, fontWeight: 700, fontSize: 13, color: '#065f46' }}>
                Security code sent
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#047857' }}>
                A 6-digit security code was dispatched to your registered email address. It expires in 5 minutes.
              </p>
            </div>
          </div>

          <div className="form-field-group">
            <label htmlFor="admin-otp-input" className="form-label">Enter 6-Digit Security Code</label>
            <input
              id="admin-otp-input"
              type="text"
              inputMode="numeric"
              className="form-input"
              placeholder="000 000"
              value={adminOtp}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                setAdminOtp(digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits);
              }}
              style={{ textAlign: 'center', fontSize: 20, fontWeight: 700, letterSpacing: '0.25em' }}
              autoComplete="one-time-code"
              required
              autoFocus
            />
          </div>

          {error && (
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 8,
              backgroundColor: '#fef2f2', border: '1px solid #fca5a5',
              borderRadius: 6, padding: 12, color: '#991b1b',
              fontSize: 14, marginTop: 12, marginBottom: 12
            }}>
              <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#dc2626', marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="login-submit-btn"
            disabled={adminOtpLoading || adminOtp.replace(/\s/g, '').length < 6}
            style={{ opacity: adminOtpLoading ? 0.7 : 1 }}
          >
            <Lock className="w-4 h-4" />
            <span>{adminOtpLoading ? 'Verifying...' : 'Verify & Sign In'}</span>
          </button>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
            <button
              type="button"
              onClick={handleCancelAdminOtp}
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 13, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
            </button>
            <button
              type="button"
              onClick={handleResendAdminOtp}
              disabled={resendCooldown > 0 || adminOtpLoading}
              style={{ background: 'none', border: 'none', color: resendCooldown > 0 ? '#94a3b8' : '#0369a1', fontSize: 13, fontWeight: 600, cursor: resendCooldown > 0 ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
            </button>
          </div>
        </form>
      ) : mode === 'FORGOT_PASSWORD' ? (
        <form onSubmit={handleForgotPassword} className="simple-login-form">
          <div className="form-field-group">
            <label className="form-label" htmlFor="forgot-officer-id">User ID</label>
            <div className="modern-input-group">
              <span className="modern-input-icon" aria-hidden="true">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                id="forgot-officer-id"
                className="modern-input-field"
                placeholder="Enter User ID"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                autoComplete="username"
                disabled={resetLoading}
                required
              />
            </div>
          </div>

          <SecurityCaptcha
            code={captchaCode}
            value={captchaInput}
            onChange={setCaptchaInput}
            onRefresh={refreshCaptcha}
            disabled={resetLoading}
            inputId="forgot-password-captcha"
          />

          {resetSent && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0',
              borderRadius: 6, padding: 12, color: '#065f46',
              fontSize: 14, marginTop: 12, marginBottom: 12
            }}>
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" style={{ color: '#059669' }} />
              <span style={{ fontWeight: 600 }}>Your reset password link is sent.</span>
            </div>
          )}

          {error && !resetSent && (
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 8,
              backgroundColor: '#fef2f2', border: '1px solid #fca5a5',
              borderRadius: 6, padding: 12, color: '#991b1b',
              fontSize: 14, marginTop: 12, marginBottom: 12
            }}>
              <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#dc2626', marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="modern-login-btn"
            disabled={resetLoading}
            style={{ opacity: resetLoading ? 0.7 : 1, cursor: resetLoading ? 'not-allowed' : 'pointer' }}
          >
            {resetLoading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /><span>Sending reset link...</span></>
            ) : (
              <><Mail className="w-4 h-4" /><span>Send Reset Link</span></>
            )}
          </button>

          <div style={{ marginTop: 16, textAlign: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setMode('LOGIN');
                setError(null);
                setResetSent(false);
                refreshCaptcha();
              }}
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 13, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <ArrowLeft className="w-3 h-3" /> Back to Sign In
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="simple-login-form">
          {/* ── Login ID ─────────────────────────────────────────── */}
          <div className="form-field-group">
            <label className="form-label" htmlFor="officer-login-id">User ID</label>
            <div className="modern-input-group">
              <span className="modern-input-icon" aria-hidden="true">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                id="officer-login-id"
                className="modern-input-field"
                placeholder="Enter User ID"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                autoComplete="username"
                disabled={isLoading}
                required
              />
            </div>
          </div>

          {/* ── Password ──────────────────────────────────────────── */}
          <div className="form-field-group">
            <label className="form-label" htmlFor="officer-password">Password</label>
            <div className="modern-input-group" style={{ position: 'relative' }}>
              <span className="modern-input-icon" aria-hidden="true">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                id="officer-password"
                className="modern-input-field"
                style={{ paddingRight: '40px' }}
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                disabled={isLoading}
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(!showPassword)}
                disabled={isLoading}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {!isDemoIdDetected && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    setMode('FORGOT_PASSWORD');
                    setError(null);
                    setResetSent(false);
                    refreshCaptcha();
                  }}
                  style={{ background: 'none', border: 'none', color: '#0369a1', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Forgot Password?
                </button>
              </div>
            )}
            {isDemoIdDetected && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 6,
                  padding: '8px 10px',
                  marginTop: 8,
                  color: '#1e3a8a',
                  fontSize: 12,
                  lineHeight: 1.4,
                }}
              >
                <Info className="w-4 h-4 flex-shrink-0" style={{ marginTop: 1, color: '#2563eb' }} />
                <span>
                  <strong>Demo Account Detected:</strong> Password recovery is disabled for demo accounts.
                  Approximate IP-based login location is recorded for administrative monitoring, and uploaded test files are temporary.
                </span>
              </div>
            )}
          </div>

          {/* ── Security Captcha ──────────────────────────────────── */}
          <SecurityCaptcha
            code={captchaCode}
            value={captchaInput}
            onChange={setCaptchaInput}
            onRefresh={refreshCaptcha}
            disabled={isLoading}
            inputId="officer-captcha"
          />

          {/* ── Status area to prevent CLS ────────────────────────────── */}
          <div style={{ minHeight: '64px', marginTop: '16px' }}>
            {error && (
              <div style={{
                display: 'flex', alignItems: 'flex-start', gap: 8,
                backgroundColor: '#fef2f2', border: '1px solid #fca5a5',
                borderRadius: 6, padding: 12, color: '#991b1b',
                fontSize: 14,
              }}>
                <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#dc2626', marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            {isLoading && !error && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
                backgroundColor: '#f0f9ff', border: '1px solid #bae6fd',
                borderRadius: 6, padding: 12, color: '#0369a1',
                fontSize: 13,
              }}>
                <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                <span>Signing in...</span>
              </div>
            )}
          </div>

          {/* ── Submit ────────────────────────────────────────────── */}
          <button
            type="submit"
            className="modern-login-btn"
            disabled={isLoading}
            style={{ opacity: isLoading ? 0.7 : 1, cursor: isLoading ? 'not-allowed' : 'pointer' }}
          >
            {isLoading
              ? <><Loader2 className="w-4 h-4 animate-spin" /><span>Signing in...</span></>
              : <span>LOGIN</span>
            }
          </button>
        </form>
      )}
    </div>
  );
};
