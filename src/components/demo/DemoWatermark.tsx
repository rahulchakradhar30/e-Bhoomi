'use client';

import React from 'react';
import { useAuth } from '@/context/AuthContext';

/**
 * Persistent, non-interactive watermark overlay shown exclusively to Demo Users.
 * Visible in screenshots and screen recordings across all accessible demo pages.
 */
export const DemoWatermark: React.FC = () => {
  const { isDemoUser, demoUser } = useAuth();

  if (!isDemoUser || !demoUser) return null;

  return (
    <>
      {/* Full-viewport repeating diagonal watermark */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 9998,
          overflow: 'hidden',
          userSelect: 'none',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gridTemplateRows: 'repeat(3, 1fr)',
          alignItems: 'center',
          justifyItems: 'center',
        }}
      >
        {Array.from({ length: 9 }).map((_, idx) => (
          <div
            key={idx}
            style={{
              transform: 'rotate(-28deg)',
              fontSize: 'clamp(22px, 3vw, 38px)',
              fontWeight: 800,
              letterSpacing: '0.22em',
              color: 'rgba(185, 28, 28, 0.11)',
              whiteSpace: 'nowrap',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              textTransform: 'uppercase',
            }}
          >
            DEMO USER
          </div>
        ))}
      </div>

      {/* Persistent corner badge for clear screenshot/recording identification */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: 14,
          right: 16,
          zIndex: 9999,
          pointerEvents: 'none',
          userSelect: 'none',
          backgroundColor: 'rgba(153, 27, 27, 0.9)',
          color: '#ffffff',
          padding: '6px 12px',
          borderRadius: '6px',
          fontSize: '11px',
          fontWeight: 700,
          letterSpacing: '0.12em',
          boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          border: '1px solid rgba(254, 202, 202, 0.6)',
        }}
      >
        DEMO USER &bull; {demoUser.username}
      </div>
    </>
  );
};
