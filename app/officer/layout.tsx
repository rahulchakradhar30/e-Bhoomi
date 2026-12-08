'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { GovernmentHeader } from '@/components/government/GovernmentHeader';
import { TopBar } from '@/components/navigation/TopBar';
import { Sidebar } from '@/components/navigation/Sidebar';
import { Footer } from '@/components/government/Footer';
import { DemoWatermark } from '@/components/demo/DemoWatermark';
import { useAuth } from '@/context/AuthContext';
import { ShieldAlert } from 'lucide-react';

export default function OfficerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isDemoUser, demoUser } = useAuth();

  const allNavItems = [
    { label: 'Dashboard', href: '/officer/dashboard', featureKey: 'dashboard' as const },
    { label: 'New Digitization', href: '/officer/digitization/new', featureKey: 'newDigitization' as const },
    { label: 'AI Review Queue', href: '/officer/digitization/review', featureKey: 'reviewQueue' as const },
    { label: 'My Records', href: '/officer/records', featureKey: 'historyArchive' as const },
    { label: 'Digitization History', href: '/officer/history', featureKey: 'historyArchive' as const },
    { label: 'Pending Review', href: '/officer/review', featureKey: 'reviewQueue' as const },
    { label: 'Field Verification', href: '/officer/field-verification', featureKey: 'fieldVerification' as const },
    { label: 'Corrections', href: '/officer/corrections', featureKey: 'reviewQueue' as const },
    { label: 'Submitted Records', href: '/officer/submitted', featureKey: 'historyArchive' as const },
  ];

  const navItems = isDemoUser && demoUser
    ? allNavItems.filter((item) => demoUser.allowedFeatures[item.featureKey])
    : allNavItems;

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
    <div className="ebhoomi-full-portal-layout">
      <DemoWatermark />
      <GovernmentHeader showPublicNav={false} />
      <TopBar
        roleTitle="FIELD / VILLAGE REVENUE PORTAL"
        roleScope="VILLAGE REVENUE OFFICER WORKSPACE"
        userName="Village Revenue Officer"
      />
      <Sidebar items={navItems} />
      <main className="portal-main-content workspace-fitted-viewport">
        <div className="content-container officer-dashboard-main">
          {isFeatureRestricted ? (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 8,
                padding: 32,
                textAlign: 'center',
                marginTop: 24,
              }}
            >
              <ShieldAlert className="w-10 h-10 text-red-600 mx-auto mb-3" />
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#991b1b' }}>
                Feature Restricted by Administrator
              </h2>
              <p style={{ marginTop: 6, fontSize: 14, color: '#7f1d1d' }}>
                This VRO workflow feature has been disabled for your demo account.
              </p>
              <button
                onClick={() => router.push('/officer/dashboard')}
                style={{
                  marginTop: 16,
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  padding: '8px 18px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                Return to VRO Dashboard
              </button>
            </div>
          ) : (
            children
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
