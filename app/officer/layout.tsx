'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { PortalShell } from '@/components/navigation/PortalShell';
import { DemoWatermark } from '@/components/demo/DemoWatermark';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { useAuth } from '@/context/AuthContext';
import { ROLE_NAVIGATION_CONFIG } from '@/config/navigationConfig';
import { ShieldAlert } from 'lucide-react';

export default function OfficerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isDemoUser, demoUser } = useAuth();
  const config = ROLE_NAVIGATION_CONFIG.FIELD_OFFICER;

  const navItems = isDemoUser && demoUser
    ? config.navItems.filter((item) => {
        const key = item.featureKey as keyof typeof demoUser.allowedFeatures | undefined;
        return key ? Boolean(demoUser.allowedFeatures[key]) : false;
      })
    : config.navItems;

  // Determine if current route is restricted for this demo user
  let isFeatureRestricted = false;
  if (isDemoUser && demoUser && pathname) {
    const f = demoUser.allowedFeatures;
    if (pathname.startsWith('/officer/digitization/new') && !f.newDigitization) isFeatureRestricted = true;
    else if ((pathname.startsWith('/officer/digitization/review') || pathname.startsWith('/officer/review') || pathname.startsWith('/officer/corrections')) && !f.reviewQueue) isFeatureRestricted = true;
    else if ((pathname.startsWith('/officer/history') || pathname.startsWith('/officer/submitted') || pathname.startsWith('/officer/records')) && !f.historyArchive) isFeatureRestricted = true;
    else if (pathname.startsWith('/officer/field-verification') && !f.fieldVerification) isFeatureRestricted = true;
    else if (pathname === '/officer/dashboard' && !f.dashboard) isFeatureRestricted = true;
  }

  useEffect(() => {
    if (isDemoUser && isFeatureRestricted) {
      fetch('/api/demo/audit-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'FEATURE_RESTRICTED',
          description: `Demo user attempted to access admin-restricted VRO route: ${pathname}`,
          result: 'FAILURE',
        }),
      }).catch(() => {});
    }
  }, [isDemoUser, isFeatureRestricted, pathname]);

  return (
    <RouteGuard allowedRoles={['FIELD_OFFICER', 'FIELD_VRO', 'FIELD_VA', 'DEMO_VRO']}>
      <DemoWatermark />
      <PortalShell
        roleTitle={config.appTitle}
        roleScope={config.contextLabel}
        userName={config.defaultUserName}
        navItems={navItems}
      >
        {isFeatureRestricted ? (
          <div className="restricted-feature-card">
            <ShieldAlert className="w-12 h-12 text-red-600 mx-auto mb-3" />
            <h2 className="restricted-feature-title">
              Feature Access Restricted by Administrator
            </h2>
            <p className="restricted-feature-desc">
              This module has been disabled for your demo session by the System Administrator.
            </p>
            <button
              type="button"
              onClick={() => router.push('/officer/dashboard')}
              className="btn-gov btn-gov-primary btn-gov-md"
            >
              Return to Dashboard
            </button>
          </div>
        ) : (
          children
        )}
      </PortalShell>
    </RouteGuard>
  );
}
