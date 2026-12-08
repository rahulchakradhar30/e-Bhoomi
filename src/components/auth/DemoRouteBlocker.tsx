'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ShieldAlert } from 'lucide-react';

interface DemoRouteBlockerProps {
  children: React.ReactNode;
  portalName: string;
}

/**
 * Prevents Demo Users from accessing any non-VRO portal (Admin, MRO, RDO, District, State, etc.).
 * Logs an ACCESS_DENIED audit event and redirects back to /officer/dashboard.
 */
export const DemoRouteBlocker: React.FC<DemoRouteBlockerProps> = ({ children, portalName }) => {
  const { isDemoUser, status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'AUTHENTICATED' && isDemoUser) {
      fetch('/api/demo/audit-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ACCESS_DENIED',
          description: `Demo user attempted to access restricted ${portalName} route (${pathname}).`,
          result: 'FAILURE',
        }),
      }).catch(() => {});

      const timer = setTimeout(() => {
        router.replace('/officer/dashboard');
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, [status, isDemoUser, pathname, portalName, router]);

  if (status === 'AUTHENTICATED' && isDemoUser) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#fef2f2',
          padding: '24px',
          textAlign: 'center',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <ShieldAlert style={{ width: 48, height: 48, color: '#dc2626', marginBottom: 12 }} />
        <h1 style={{ fontSize: 22, fontWeight: 700, color: '#991b1b' }}>
          Access Restricted — Demo Account
        </h1>
        <p style={{ marginTop: 8, color: '#7f1d1d', maxWidth: 460, fontSize: 14 }}>
          Demo accounts are strictly limited to the Village Revenue Officer (VRO) workspace.
          Access to {portalName} is not permitted. Redirecting to VRO Dashboard...
        </p>
      </div>
    );
  }

  return <>{children}</>;
};
