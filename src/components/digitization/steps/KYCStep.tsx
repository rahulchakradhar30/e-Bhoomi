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

  // Stage: 'INPUT' | 'OTP' | 'VERIFIED'
  const [stage, setStage] = useState<'INPUT' | 'OTP' | 'VERIFIED'>(
    initialStatus?.status === 'VERIFIED' ? 'VERIFIED' : 'INPUT'
  );

  // Form state
  const [aadhaarDigits, setAadhaarDigits] = useState('');
  const [showAadhaar, setShowAadhaar] = useState(false);
  const [citizenName, setCitizenName] = useState(
    initialStatus?.citizenName || defaultCitizenName || ''
  );
  const [email, setEmail] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  // OTP state
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [maskedAadhaar, setMaskedAadhaar] = useState(initialStatus?.maskedAadhaar || '');
  const [maskedEmail, setMaskedEmail] = useState(initialStatus?.verifiedEmail || '');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [deliveryInfo, setDeliveryInfo] = useState<string | null>(null);

  // Timers & loading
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

  // Sync validity with parent DocumentDigitization workspace
  useEffect(() => {
    onValidityChange?.(kycRecord.status === 'VERIFIED');
  }, [kycRecord.status, onValidityChange]);

  // Countdown timers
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

    // Handle pasting full 6-digit OTP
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
      : `${'•••• •••• '}${aadhaarDigits.slice(8)}`;

  return (
    <div className="space-y-6">
      <WorkspacePanel
        title="PHASE 10: AADHAAR e-KYC IDENTITY AUTHORIZATION (EMAIL OTP)"
        guidance="VRO-assisted citizen Aadhaar verification. Enter the landowner's 12-digit Aadhaar number and email ID to dispatch an authorization OTP."
      >
        <div className="space-y-6 py-2">
          {/* Official UIDAI / e-Bhoomi Aadhaar e-KYC Banner */}
          <div className="rounded-lg border border-slate-200 overflow-hidden shadow-sm bg-white">
            <div className="bg-gradient-to-r from-[#0b2545] via-[#133b6e] to-[#0f6b3d] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/10 border border-white/20 rounded-lg">
                  <Fingerprint className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm tracking-wide uppercase">
                      Aadhaar e-KYC Citizen Authorization Portal
                    </h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-300/30 uppercase">
                      Email OTP Mode
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 mt-0.5">
                    ఆధార్ ఇ-కెవైసి · Landowner Identity Verification for Case{' '}
                    <span className="font-mono font-semibold text-white">{caseId}</span>
                    {surveyNumber ? ` · Survey No: ${surveyNumber}` : ''}
                  </p>
                </div>
              </div>

              <span
                className={`px-3 py-1 rounded-full text-xs font-bold font-mono border ${
                  kycRecord.status === 'VERIFIED'
                    ? 'bg-emerald-500/20 text-emerald-100 border-emerald-300/50'
                    : stage === 'OTP'
                      ? 'bg-blue-500/20 text-blue-100 border-blue-300/50'
                      : 'bg-amber-500/20 text-amber-100 border-amber-300/50'
                }`}
              >
                {kycRecord.status === 'VERIFIED'
                  ? 'AADHAAR VERIFIED'
                  : stage === 'OTP'
                    ? 'OTP DISPATCHED'
                    : 'AWAITING KYC'}
              </span>
            </div>

            <div className="p-6">
              {errorMsg && (
                <div className="mb-5 p-3.5 rounded-md bg-red-50 border border-red-200 border-l-4 border-l-red-600 flex items-start gap-2.5 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* STAGE 1: Aadhaar + Email Input */}
              {stage === 'INPUT' && (
                <form onSubmit={handleSendOtp} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* 12-Digit Aadhaar Input */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                        Citizen 12-Digit Aadhaar Number <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          placeholder="XXXX XXXX XXXX"
                          value={displayAadhaarValue}
                          onChange={(e) => {
                            // If masked bullets were edited, map back from raw input when showing or allow typing digits
                            if (showAadhaar) {
                              handleAadhaarChange(e.target.value);
                            } else {
                              // Extract newly typed digits or handle backspace
                              const raw = e.target.value;
                              if (raw.length < displayAadhaarValue.length) {
                                setAadhaarDigits((prev) => prev.slice(0, -1));
                              } else {
                                const addedDigits = raw.replace(/[^0-9]/g, '');
                                if (addedDigits) {
                                  // When masked, last 4 digits might already be visible in raw
                                  const newChar = raw.slice(-1).replace(/\D/g, '');
                                  if (newChar && aadhaarDigits.length < 12) {
                                    setAadhaarDigits((prev) => (prev + newChar).slice(0, 12));
                                  }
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
                          className="w-full pl-3.5 pr-20 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0b2545] focus:border-[#0b2545] bg-slate-50"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAadhaar((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 px-1.5 py-1 rounded"
                          title={showAadhaar ? 'Mask Aadhaar' : 'Show Aadhaar'}
                        >
                          {showAadhaar ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={isAadhaarValid ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                          {isAadhaarValid
                            ? '✓ Valid 12-digit Aadhaar format'
                            : `${aadhaarDigits.length}/12 digits entered`}
                        </span>
                        <span className="text-slate-400">Stored masked (last 4 digits only)</span>
                      </div>
                    </div>

                    {/* Citizen Email ID Input */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                        Citizen Email ID (for OTP Authorization) <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          placeholder="citizen.name@example.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setErrorMsg(null);
                          }}
                          className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0b2545] focus:border-[#0b2545] bg-slate-50"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        A 6-digit UIDAI-style authorization OTP will be sent to this email address.
                      </p>
                    </div>
                  </div>

                  {/* Citizen / Pattadar Name */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Landowner / Pattadar Name (as per Record)
                    </label>
                    <input
                      type="text"
                      placeholder="Enter landowner full name"
                      value={citizenName}
                      onChange={(e) => setCitizenName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0b2545] focus:border-[#0b2545] bg-white"
                    />
                  </div>

                  {/* UIDAI Consent Declaration */}
                  <label className="flex items-start gap-3 p-4 rounded-md bg-blue-50/70 border border-blue-200 cursor-pointer hover:bg-blue-50 transition-colors">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => {
                        setConsentAccepted(e.target.checked);
                        setErrorMsg(null);
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0b2545] focus:ring-[#0b2545]"
                    />
                    <div className="text-xs text-slate-700 leading-relaxed space-y-1">
                      <p className="font-bold text-slate-900">
                        Aadhaar Authentication &amp; Citizen Consent Declaration (ఆధార్ సమ్మతి ప్రకటన)
                      </p>
                      <p>
                        I confirm that the landowner/citizen has consented to authenticating their Aadhaar identity via Email OTP for e-Bhoomi land record digitization, and understands that the Aadhaar number will be masked and never stored in plain text.
                      </p>
                    </div>
                  </label>

                  <div className="flex items-center justify-end pt-2">
                    <button
                      type="submit"
                      disabled={isSending || !isAadhaarValid || !isEmailValid || !consentAccepted}
                      className="gov-btn-navy-gold disabled:opacity-50 disabled:cursor-not-allowed"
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
                <form onSubmit={handleVerifyOtp} className="space-y-6">
                  <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <Mail className="w-4 h-4 text-emerald-700" />
                        <span>OTP Sent to Citizen Email: {maskedEmail}</span>
                      </p>
                      <p className="text-emerald-800">
                        Aadhaar: <span className="font-mono font-bold">{maskedAadhaar}</span>
                        {deliveryInfo ? ` · ${deliveryInfo}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-white border border-emerald-300 text-xs font-mono font-bold text-slate-800">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>{expirySeconds > 0 ? formatTimer(expirySeconds) : 'EXPIRED'}</span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide text-center">
                      Enter 6-Digit Authorization OTP from Citizen Email
                    </label>
                    <div className="flex items-center justify-center gap-2.5 sm:gap-3">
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
                          className="w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-mono font-extrabold text-[#0b2545] border-2 border-slate-300 rounded-lg focus:outline-none focus:border-[#0f6b3d] focus:ring-2 focus:ring-emerald-200 bg-slate-50"
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleResetKyc}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
                      >
                        Change Aadhaar / Email
                      </button>

                      <button
                        type="button"
                        disabled={resendCooldown > 0 || isSending}
                        onClick={() => handleSendOtp()}
                        className="text-xs font-bold text-[#0b2545] hover:underline disabled:text-slate-400 disabled:no-underline flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSending ? 'animate-spin' : ''}`} />
                        <span>
                          {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
                        </span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isVerifying || otpDigits.join('').length !== 6 || expirySeconds === 0}
                      className="gov-btn-navy-gold disabled:opacity-50 disabled:cursor-not-allowed"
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
                <div className="space-y-4">
                  <div className="rounded-lg border-2 border-emerald-500 bg-emerald-50/50 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 pb-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-emerald-600 text-white rounded-full">
                          <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div>
                          <h5 className="text-sm font-extrabold text-emerald-950 uppercase">
                            Aadhaar e-KYC Successfully Authorized
                          </h5>
                          <p className="text-xs text-emerald-800">
                            Citizen identity verified via Email OTP consent
                          </p>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold font-mono">
                        VERIFIED
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                      <div className="bg-white p-3 rounded border border-emerald-200">
                        <span className="text-slate-500 block">Masked Aadhaar</span>
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          {kycRecord.maskedAadhaar || maskedAadhaar || 'XXXX XXXX XXXX'}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded border border-emerald-200">
                        <span className="text-slate-500 block">Authorized Citizen Email</span>
                        <span className="font-semibold text-slate-900">
                          {kycRecord.verifiedEmail || maskedEmail}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded border border-emerald-200">
                        <span className="text-slate-500 block">Landowner / Citizen</span>
                        <span className="font-semibold text-slate-900">
                          {kycRecord.citizenName || citizenName || 'Verified Citizen'}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded border border-emerald-200">
                        <span className="text-slate-500 block">e-KYC Reference ID</span>
                        <span className="font-mono font-bold text-[#0b2545]">
                          {kycRecord.referenceId || 'N/A'}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded border border-emerald-200">
                        <span className="text-slate-500 block">Transaction ID</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {kycRecord.transactionId || 'N/A'}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded border border-emerald-200">
                        <span className="text-slate-500 block">Verified Timestamp</span>
                        <span className="font-mono text-slate-800">
                          {kycRecord.verifiedAt
                            ? new Date(kycRecord.verifiedAt).toLocaleString()
                            : new Date().toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 text-xs text-emerald-900">
                      <span className="flex items-center gap-1.5 font-medium">
                        <UserCheck className="w-4 h-4 text-emerald-700" />
                        Ready to lock with Final VRO Consent in Step 8.
                      </span>
                      <button
                        type="button"
                        onClick={handleResetKyc}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
                      >
                        Re-verify / Change Citizen
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Security Note */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-[#0b2545] shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              <strong className="text-slate-900">Privacy &amp; Security Governance:</strong> Full 12-digit Aadhaar numbers are never stored in Firestore or audit logs. Only the masked Aadhaar (<code className="font-mono">XXXX XXXX 1234</code>), masked email, and cryptographic e-KYC reference ID are persisted.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="mt-8 pt-4 border-t flex items-center justify-between">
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
            className="gov-btn-navy-gold disabled:opacity-50 disabled:cursor-not-allowed"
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
