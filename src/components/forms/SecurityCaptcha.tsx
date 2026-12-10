'use client';

import React, { useEffect, useRef } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';

const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateCaptchaCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CAPTCHA_CHARS.charAt(Math.floor(Math.random() * CAPTCHA_CHARS.length));
  }
  return code;
}

interface SecurityCaptchaProps {
  code: string;
  value: string;
  onChange: (val: string) => void;
  onRefresh: () => void;
  disabled?: boolean;
  inputId?: string;
}

export const SecurityCaptcha: React.FC<SecurityCaptchaProps> = ({
  code,
  value,
  onChange,
  onRefresh,
  disabled = false,
  inputId = 'security-captcha-input',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#f1f5f9');
    grad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle noise lines
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(11, 37, 69, 0.18)' : 'rgba(0, 102, 204, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.random() * width, Math.random() * height);
      ctx.lineTo(Math.random() * width, Math.random() * height);
      ctx.stroke();
    }

    // Subtle noise dots
    for (let i = 0; i < 35; i++) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.beginPath();
      ctx.arc(Math.random() * width, Math.random() * height, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw each character with slight rotation & vertical jitter
    const charSpacing = (width - 24) / code.length;
    for (let i = 0; i < code.length; i++) {
      const char = code[i];
      ctx.save();
      const x = 16 + i * charSpacing + charSpacing * 0.2;
      const y = height / 2 + 7 + (Math.random() * 6 - 3);
      const angle = (Math.random() * 24 - 12) * (Math.PI / 180);

      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.font = '700 22px "Courier New", monospace';
      ctx.fillStyle = i % 2 === 0 ? '#0B2545' : '#003366';
      ctx.fillText(char, 0, 0);
      ctx.restore();
    }
  }, [code]);

  return (
    <div className="form-field-group">
      <label htmlFor={inputId} className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ShieldCheck className="w-3.5 h-3.5" style={{ color: '#003366' }} />
        <span>Security Captcha</span>
      </label>

      <div className="captcha-row">
        <div className="captcha-canvas-wrap">
          <canvas
            ref={canvasRef}
            width={185}
            height={44}
            className="captcha-canvas"
            aria-label="Security verification code image"
          />
          <button
            type="button"
            onClick={onRefresh}
            disabled={disabled}
            className="captcha-refresh-btn"
            title="Refresh Captcha"
            aria-label="Refresh Captcha"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <input
          id={inputId}
          type="text"
          className="form-input captcha-input"
          placeholder="Enter code"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          maxLength={6}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          required
        />
      </div>
    </div>
  );
};
