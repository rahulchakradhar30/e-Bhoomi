'use client';

import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const DevToolsBlockedCard: React.FC<{ className?: string }> = ({ className = 'simple-login-card' }) => {
  return (
    <div className={className} style={{ textAlign: 'center', padding: '32px 24px' }}>
      <ShieldAlert className="w-12 h-12 mx-auto" style={{ color: '#dc2626', marginBottom: 12 }} />
      <h2 className="simple-login-title" style={{ color: '#991b1b', fontSize: 18 }}>
        ACCESS RESTRICTED
      </h2>
      <p style={{ fontSize: 13.5, color: '#475569', marginTop: 10, lineHeight: 1.5 }}>
        Developer Tools and page inspection are disabled on authentication and security verification pages.
        Please close Developer Tools to continue.
      </p>
    </div>
  );
};
