'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useCurrentUser } from '../../context/AuthContext';
import { UserRole } from '../../types/role';
import { SkeletonBlock, SkeletonCard } from '../ui/Skeleton';

interface RouteGuardProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  redirectUrl?: string;
}

export const RouteGuard: React.FC<RouteGuardProps> = ({
  children,
  allowedRoles,
  redirectUrl = '/login',
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading, role, userProfile, officerProfile } = useCurrentUser();

  const mustChangePassword = userProfile?.mustChangePassword || officerProfile?.mustChangePassword;

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        router.push(redirectUrl);
      } else if (mustChangePassword && pathname !== '/auth/change-password') {
        router.push('/auth/change-password');
      }
    }
  }, [isLoading, isAuthenticated, mustChangePassword, pathname, redirectUrl, router]);

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          width: '100%',
          backgroundColor: '#f8fafc',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
          maxWidth: '1100px',
          margin: '0 auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #e2e8f0' }}>
          <SkeletonBlock width={220} height={28} />
          <SkeletonBlock width={140} height={32} borderRadius={999} />
        </div>
        <SkeletonCard lines={4} />
        <SkeletonCard lines={3} />
        <p style={{ textAlign: 'center', color: '#64748b', fontSize: '0.82rem', fontWeight: 600 }}>
          Securing e-Bhoomi Session...
        </p>
      </div>
    );
  }

  const isAuthorized = isAuthenticated && (!allowedRoles || allowedRoles.includes(role as UserRole));

  if (isAuthorized) {
    return <>{children}</>;
  }

  if (isAuthenticated && allowedRoles && !allowedRoles.includes(role as UserRole)) {
    return (
      <div 
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          width: '100vw',
          backgroundColor: '#fef2f2',
          fontFamily: 'system-ui, sans-serif',
          textAlign: 'center',
          padding: '24px'
        }}
      >
        <h1 style={{ color: '#dc2626', fontSize: '24px', fontWeight: 700 }}>Access Denied</h1>
        <p style={{ marginTop: '8px', color: '#7f1d1d', maxWidth: '480px' }}>
          Your account role ({role}) does not have permission to access this administrative portal section.
        </p>
        <button 
          onClick={() => router.push('/login')}
          style={{
            marginTop: '20px',
            backgroundColor: '#dc2626',
            color: '#ffffff',
            border: 'none',
            padding: '10px 20px',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          Return to Login
        </button>
      </div>
    );
  }

  return null;
};
export default RouteGuard;
