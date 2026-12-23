'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { KYCStatus } from '@/lib/digitization/kycProvider';
import {
  ShieldCheck,
  Mail,
  Fingerprint,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  AlertCircle,
  Clock,
  KeyRound,
  UserCheck,
  Lock,
} from 'lucide-react';

export interface KYCStepRecord {
  status: KYCStatus;
  providerName: string;
  message: string;
  referenceId?: string;
  transactionId?: string;
  maskedAadhaar?: string;
  verifiedEmail?: string;
  citizenName?: string;
  verifiedAt?: string;
}

interface KYCStepProps {
  caseId?: string;
  defaultCitizenName?: string;
  surveyNumber?: string;
  initialStatus?: KYCStepRecord;
  onKYCCompleted: (kycRecord: KYCStepRecord) => void;
  onValidityChange?: (isValid: boolean) => void;
  onProceed?: () => void;
  onBack: () => void;
}

function formatAadhaarDisplay(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const KYCStep: React.FC<KYCStepProps> = ({
  caseId = 'DRAFT',
  defaultCitizenName = '',
  surveyNumber,
  initialStatus,
  onKYCCompleted,
  onValidityChange,
  onProceed,
  onBack,
}) => {
  const [kycRecord, setKycRecord] = useState<KYCStepRecord>(
    initialStatus || {
      status: 'PENDING',
      providerName: 'UIDAI Aadhaar e-KYC (Email OTP Authorized)',
      message: 'Awaiting citizen Aadhaar number and Email OTP authorization.',
    }
  );

  const [stage, setStage] = useState<'INPUT' | 'OTP' | 'VERIFIED'>(
    initialStatus?.status === 'VERIFIED' ? 'VERIFIED' : 'INPUT'
  );

  const [aadhaarDigits, setAadhaarDigits] = useState('');
  const [showAadhaar, setShowAadhaar] = useState(false);
  const [citizenName, setCitizenName] = useState(
    initialStatus?.citizenName || defaultCitizenName || ''
  );
  const [email, setEmail] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [maskedAadhaar, setMaskedAadhaar] = useState(initialStatus?.maskedAadhaar || '');
  const [maskedEmail, setMaskedEmail] = useState(initialStatus?.verifiedEmail || '');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [deliveryInfo, setDeliveryInfo] = useState<string | null>(null);

  const [expirySeconds, setExpirySeconds] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const isAadhaarValid = useMemo(
    () => /^\d{12}$/.test(aadhaarDigits) && !/^(\d)\1{11}$/.test(aadhaarDigits),
    [aadhaarDigits]
  );
  const isEmailValid = useMemo(
    () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()),
    [email]
  );

  useEffect(() => {
    onValidityChange?.(kycRecord.status === 'VERIFIED');
  }, [kycRecord.status, onValidityChange]);

  useEffect(() => {
    if (stage !== 'OTP') return;
    const interval = setInterval(() => {
      setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [stage]);

  const handleAadhaarChange = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 12);
    setAadhaarDigits(clean);
    setErrorMsg(null);
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    if (!isAadhaarValid) {
      setErrorMsg('Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    if (!isEmailValid) {
      setErrorMsg('Please enter a valid citizen email address to receive the OTP.');
      return;
    }
    if (!consentAccepted) {
      setErrorMsg('Citizen Aadhaar authentication consent checkbox must be checked.');
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch('/api/digitization/kyc/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId,
          aadhaarNumber: aadhaarDigits,
          email: email.trim(),
          citizenName: citizenName.trim() || 'Landowner / Citizen',
          surveyNumber,
          consentAccepted,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Failed to send Aadhaar authorization OTP.');
        return;
      }

      setSessionId(data.sessionId);
      setMaskedAadhaar(data.maskedAadhaar);
      setMaskedEmail(data.maskedEmail);
      setDeliveryInfo(data.message);
      setOtpDigits(['', '', '', '', '', '']);
      setExpirySeconds(data.expiresIn || 600);
      setResendCooldown(30);
      setStage('OTP');

      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while sending OTP.');
    } finally {
      setIsSending(false);
    }
  };

  const handleOtpDigitChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean[0];
    setOtpDigits(next);
    setErrorMsg(null);

    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    const fullOtp = otpDigits.join('');
    if (fullOtp.length !== 6) {
      setErrorMsg('Please enter the complete 6-digit OTP sent to the citizen email.');
      return;
    }
    if (!sessionId) {
      setErrorMsg('OTP session expired. Please request a new OTP.');
      return;
    }

    setIsVerifying(true);
    try {
      const res = await fetch('/api/digitization/kyc/otp', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          otp: fullOtp,
          caseId,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'OTP verification failed.');
        return;
      }

      const verifiedRec: KYCStepRecord = data.kycResult;
      setKycRecord(verifiedRec);
      setStage('VERIFIED');
      onKYCCompleted(verifiedRec);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while verifying OTP.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResetKyc = () => {
    setStage('INPUT');
    setSessionId(null);
    setOtpDigits(['', '', '', '', '', '']);
    setErrorMsg(null);
    setDeliveryInfo(null);
    const resetRec: KYCStepRecord = {
      status: 'PENDING',
      providerName: 'UIDAI Aadhaar e-KYC (Email OTP Authorized)',
      message: 'Awaiting citizen Aadhaar number and Email OTP authorization.',
    };
    setKycRecord(resetRec);
    onKYCCompleted(resetRec);
  };

  const displayAadhaarValue = showAadhaar
    ? formatAadhaarDisplay(aadhaarDigits)
    : aadhaarDigits.length <= 8
      ? aadhaarDigits.replace(/\d/g, '•').replace(/(.{4})(?=.)/g, '$1 ')
      : `•••• •••• ${aadhaarDigits.slice(8)}`;

  const badgeStyle: React.CSSProperties =
    kycRecord.status === 'VERIFIED'
      ? { backgroundColor: 'rgba(16, 185, 129, 0.22)', color: '#d1fae5', border: '1px solid rgba(110, 231, 183, 0.5)' }
      : stage === 'OTP'
        ? { backgroundColor: 'rgba(59, 130, 246, 0.25)', color: '#dbeafe', border: '1px solid rgba(147, 197, 253, 0.5)' }
        : { backgroundColor: 'rgba(245, 158, 11, 0.25)', color: '#fef3c7', border: '1px solid rgba(252, 211, 77, 0.5)' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <WorkspacePanel
        title="PHASE 10: AADHAAR e-KYC IDENTITY AUTHORIZATION (EMAIL OTP)"
        guidance="VRO-assisted citizen Aadhaar verification. Enter the landowner's 12-digit Aadhaar number and email ID to dispatch an authorization OTP."
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', paddingTop: '6px' }}>
          {/* Main Aadhaar e-KYC Card */}
          <div
            style={{
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              overflow: 'hidden',
              backgroundColor: '#ffffff',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
            }}
          >
            {/* Header Banner */}
            <div
              style={{
                background: 'linear-gradient(135deg, #0b2545 0%, #133b6e 55%, #0f6b3d 100%)',
                padding: '18px 22px',
                color: '#ffffff',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div
                  style={{
                    padding: '10px',
                    backgroundColor: 'rgba(255,255,255,0.12)',
                    border: '1px solid rgba(255,255,255,0.22)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Fingerprint className="w-6 h-6" style={{ color: '#fcd34d' }} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h4 style={{ margin: 0, fontWeight: 800, fontSize: '0.92rem', letterSpacing: '0.03em', textTransform: 'uppercase', color: '#ffffff' }}>
                      Aadhaar e-KYC Citizen Authorization Portal
                    </h4>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: 'rgba(251, 191, 36, 0.2)',
                        color: '#fde68a',
                        border: '1px solid rgba(252, 211, 77, 0.35)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Email OTP Mode
                    </span>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: '#e2e8f0' }}>
                    ఆధార్ ఇ-కెవైసి · Landowner Identity Verification for Case{' '}
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#ffffff' }}>{caseId}</span>
                    {surveyNumber ? ` · Survey No: ${surveyNumber}` : ''}
                  </p>
                </div>
              </div>

              <span
                style={{
                  ...badgeStyle,
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  fontFamily: 'monospace',
                }}
              >
                {kycRecord.status === 'VERIFIED'
                  ? 'AADHAAR VERIFIED'
                  : stage === 'OTP'
                    ? 'OTP DISPATCHED'
                    : 'AWAITING KYC'}
              </span>
            </div>

            {/* Card Body */}
            <div style={{ padding: '24px' }}>
              {errorMsg && (
                <div
                  style={{
                    marginBottom: '18px',
                    padding: '12px 14px',
                    borderRadius: '6px',
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderLeft: '4px solid #dc2626',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    fontSize: '0.8rem',
                    color: '#991b1b',
                  }}
                >
                  <AlertCircle className="w-4 h-4" style={{ color: '#dc2626', flexShrink: 0, marginTop: '2px' }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* STAGE 1: Aadhaar + Email Input */}
              {stage === 'INPUT' && (
                <form key="kyc-stage-input" onSubmit={handleSendOtp} className="eb-motion-blur-slide" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                      gap: '20px',
                    }}
                  >
                    {/* 12-Digit Aadhaar Input */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        Citizen 12-Digit Aadhaar Number <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          border: '1px solid #cbd5e1',
                          borderRadius: '6px',
                          backgroundColor: '#f8fafc',
                          paddingRight: '8px',
                        }}
                      >
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          placeholder="XXXX XXXX XXXX"
                          value={displayAadhaarValue}
                          onChange={(e) => {
                            if (showAadhaar) {
                              handleAadhaarChange(e.target.value);
                            } else {
                              const raw = e.target.value;
                              if (raw.length < displayAadhaarValue.length) {
                                setAadhaarDigits((prev) => prev.slice(0, -1));
                              } else {
                                const newChar = raw.slice(-1).replace(/\D/g, '');
                                if (newChar && aadhaarDigits.length < 12) {
                                  setAadhaarDigits((prev) => (prev + newChar).slice(0, 12));
                                }
                              }
                            }
                            setErrorMsg(null);
                          }}
                          onPaste={(e) => {
                            e.preventDefault();
                            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 12);
                            setAadhaarDigits(pasted);
                            setErrorMsg(null);
                          }}
                          style={{
                            flex: 1,
                            border: 'none',
                            outline: 'none',
                            background: 'transparent',
                            padding: '10px 12px',
                            fontSize: '0.92rem',
                            fontFamily: 'monospace',
                            letterSpacing: '0.12em',
                            color: '#0f172a',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAadhaar((prev) => !prev)}
                          title={showAadhaar ? 'Mask Aadhaar' : 'Show Aadhaar'}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: '#64748b',
                            padding: '4px 6px',
                            display: 'flex',
                            alignItems: 'center',
                          }}
                        >
                          {showAadhaar ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem' }}>
                        <span style={{ color: isAadhaarValid ? '#15803d' : '#64748b', fontWeight: isAadhaarValid ? 700 : 400 }}>
                          {isAadhaarValid ? '✓ Valid 12-digit Aadhaar format' : `${aadhaarDigits.length}/12 digits entered`}
                        </span>
                        <span style={{ color: '#94a3b8' }}>Stored masked (last 4 digits only)</span>
                      </div>
                    </div>

                    {/* Citizen Email ID Input */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        Citizen Email ID (for OTP Authorization) <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          border: '1px solid #cbd5e1',
                          borderRadius: '6px',
                          backgroundColor: '#f8fafc',
                          paddingLeft: '10px',
                        }}
                      >
                        <Mail className="w-4 h-4" style={{ color: '#64748b', flexShrink: 0 }} />
                        <input
                          type="email"
                          placeholder="citizen.name@example.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setErrorMsg(null);
                          }}
                          style={{
                            flex: 1,
                            border: 'none',
                            outline: 'none',
                            background: 'transparent',
                            padding: '10px 12px',
                            fontSize: '0.88rem',
                            color: '#0f172a',
                          }}
                        />
                      </div>
                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        A 6-digit UIDAI-style authorization OTP will be sent to this email address.
                      </span>
                    </div>
                  </div>

                  {/* Citizen / Pattadar Name */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Landowner / Pattadar Name (as per Record)
                    </label>
                    <input
                      type="text"
                      placeholder="Enter landowner full name"
                      value={citizenName}
                      onChange={(e) => setCitizenName(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        fontSize: '0.88rem',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        backgroundColor: '#ffffff',
                        color: '#0f172a',
                      }}
                    />
                  </div>

                  {/* UIDAI Consent Declaration */}
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px',
                      padding: '14px 16px',
                      borderRadius: '8px',
                      backgroundColor: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => {
                        setConsentAccepted(e.target.checked);
                        setErrorMsg(null);
                      }}
                      style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: '#0b2545', flexShrink: 0 }}
                    />
                    <div style={{ fontSize: '0.78rem', color: '#334155', lineHeight: 1.55 }}>
                      <p style={{ margin: '0 0 4px', fontWeight: 800, color: '#0f172a' }}>
                        Aadhaar Authentication &amp; Citizen Consent Declaration (ఆధార్ సమ్మతి ప్రకటన)
                      </p>
                      <p style={{ margin: 0 }}>
                        I confirm that the landowner/citizen has consented to authenticating their Aadhaar identity via Email OTP for e-Bhoomi land record digitization, and understands that the Aadhaar number will be masked and never stored in plain text.
                      </p>
                    </div>
                  </label>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '4px' }}>
                    <button
                      type="submit"
                      disabled={isSending || !isAadhaarValid || !isEmailValid || !consentAccepted}
                      className="gov-btn-navy-gold"
                      style={{
                        opacity: isSending || !isAadhaarValid || !isEmailValid || !consentAccepted ? 0.5 : 1,
                        cursor: isSending || !isAadhaarValid || !isEmailValid || !consentAccepted ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {isSending ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Dispatching OTP to Email...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4" />
                          <span>Send Aadhaar Authorization OTP</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* STAGE 2: OTP Verification */}
              {stage === 'OTP' && (
                <form key="kyc-stage-otp" onSubmit={handleVerifyOtp} className="eb-motion-blur-slide" style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                  <div
                    style={{
                      padding: '14px 18px',
                      borderRadius: '8px',
                      backgroundColor: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}
                  >
                    <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <p style={{ margin: 0, fontWeight: 800, color: '#14532d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Mail className="w-4 h-4" style={{ color: '#15803d' }} />
                        <span>OTP Sent to Citizen Email: {maskedEmail}</span>
                      </p>
                      <p style={{ margin: 0, color: '#166534' }}>
                        Aadhaar: <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{maskedAadhaar}</span>
                        {deliveryInfo ? ` · ${deliveryInfo}` : ''}
                      </p>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #86efac',
                        fontSize: '0.78rem',
                        fontFamily: 'monospace',
                        fontWeight: 800,
                        color: '#0f172a',
                      }}
                    >
                      <Clock className="w-3.5 h-3.5" style={{ color: '#d97706' }} />
                      <span>{expirySeconds > 0 ? formatTimer(expirySeconds) : 'EXPIRED'}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
                    <label style={{ fontSize: '0.76rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'center' }}>
                      Enter 6-Digit Authorization OTP from Citizen Email
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      {otpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpInputRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={digit}
                          onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          style={{
                            width: '48px',
                            height: '54px',
                            textAlign: 'center',
                            fontSize: '1.35rem',
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            color: '#0b2545',
                            border: '2px solid #cbd5e1',
                            borderRadius: '8px',
                            backgroundColor: '#f8fafc',
                            outline: 'none',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      paddingTop: '14px',
                      borderTop: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <button
                        type="button"
                        onClick={handleResetKyc}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: '#475569',
                          textDecoration: 'underline',
                        }}
                      >
                        Change Aadhaar / Email
                      </button>

                      <button
                        type="button"
                        disabled={resendCooldown > 0 || isSending}
                        onClick={() => handleSendOtp()}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: resendCooldown > 0 || isSending ? 'not-allowed' : 'pointer',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          color: resendCooldown > 0 || isSending ? '#94a3b8' : '#0b2545',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSending ? 'animate-spin' : ''}`} />
                        <span>{resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}</span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isVerifying || otpDigits.join('').length !== 6 || expirySeconds === 0}
                      className="gov-btn-navy-gold"
                      style={{
                        opacity: isVerifying || otpDigits.join('').length !== 6 || expirySeconds === 0 ? 0.5 : 1,
                        cursor: isVerifying || otpDigits.join('').length !== 6 || expirySeconds === 0 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {isVerifying ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Verifying Aadhaar e-KYC...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4" />
                          <span>Verify &amp; Authorize Aadhaar</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* STAGE 3: Verified Aadhaar e-KYC Card */}
              {stage === 'VERIFIED' && (
                <div
                  key="kyc-stage-verified"
                  className="eb-motion-blur-slide"
                  style={{
                    borderRadius: '10px',
                    border: '2px solid #16a34a',
                    backgroundColor: '#f0fdf4',
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '16px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      borderBottom: '1px solid #bbf7d0',
                      paddingBottom: '14px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          padding: '10px',
                          backgroundColor: '#16a34a',
                          color: '#ffffff',
                          borderRadius: '9999px',
                          display: 'flex',
                        }}
                      >
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <h5 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, color: '#052e16', textTransform: 'uppercase' }}>
                          Aadhaar e-KYC Successfully Authorized
                        </h5>
                        <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#166534' }}>
                          Citizen identity verified via Email OTP consent
                        </p>
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '4px 12px',
                        borderRadius: '9999px',
                        backgroundColor: '#16a34a',
                        color: '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        fontFamily: 'monospace',
                      }}
                    >
                      VERIFIED
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                      gap: '12px',
                      fontSize: '0.78rem',
                    }}
                  >
                    <div style={{ backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px' }}>Masked Aadhaar</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0f172a', fontSize: '0.88rem' }}>
                        {kycRecord.maskedAadhaar || maskedAadhaar || 'XXXX XXXX XXXX'}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px' }}>Authorized Citizen Email</span>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>
                        {kycRecord.verifiedEmail || maskedEmail}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px' }}>Landowner / Citizen</span>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>
                        {kycRecord.citizenName || citizenName || 'Verified Citizen'}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px' }}>e-KYC Reference ID</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0b2545' }}>
                        {kycRecord.referenceId || 'N/A'}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px' }}>Transaction ID</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1e293b' }}>
                        {kycRecord.transactionId || 'N/A'}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
                      <span style={{ color: '#64748b', display: 'block', marginBottom: '2px' }}>Verified Timestamp</span>
                      <span style={{ fontFamily: 'monospace', color: '#1e293b' }}>
                        {kycRecord.verifiedAt
                          ? new Date(kycRecord.verifiedAt).toLocaleString()
                          : new Date().toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', fontSize: '0.78rem', color: '#14532d' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                      <UserCheck className="w-4 h-4" style={{ color: '#15803d' }} />
                      Ready to lock with Final VRO Consent in Step 8.
                    </span>
                    <button
                      type="button"
                      onClick={handleResetKyc}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        color: '#475569',
                        textDecoration: 'underline',
                      }}
                    >
                      Re-verify / Change Citizen
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Security Note */}
          <div
            style={{
              padding: '12px 14px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '0.74rem',
              color: '#475569',
              lineHeight: 1.5,
            }}
          >
            <Lock className="w-4 h-4" style={{ color: '#0b2545', flexShrink: 0, marginTop: '2px' }} />
            <p style={{ margin: 0 }}>
              <strong style={{ color: '#0f172a' }}>Privacy &amp; Security Governance:</strong> Full 12-digit Aadhaar numbers are never stored in Firestore or audit logs. Only the masked Aadhaar (<code style={{ fontFamily: 'monospace' }}>XXXX XXXX 1234</code>), masked email, and cryptographic e-KYC reference ID are persisted.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div
          style={{
            marginTop: '24px',
            paddingTop: '16px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <button type="button" onClick={onBack} className="gov-btn-secondary">
            ← Back to Field Verification
          </button>

          <button
            type="button"
            disabled={kycRecord.status !== 'VERIFIED'}
            onClick={() => {
              onKYCCompleted(kycRecord);
              onProceed?.();
            }}
            className="gov-btn-navy-gold"
            style={{
              opacity: kycRecord.status !== 'VERIFIED' ? 0.5 : 1,
              cursor: kycRecord.status !== 'VERIFIED' ? 'not-allowed' : 'pointer',
            }}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Proceed to Final Summary &amp; Consent</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </WorkspacePanel>
    </div>
  );
};
