"use client";

import React from 'react';
import { usePathname } from 'next/navigation';
import { PortalShell } from '@/components/navigation/PortalShell';
import { DemoRouteBlocker } from '@/components/auth/DemoRouteBlocker';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { ROLE_NAVIGATION_CONFIG } from '@/config/navigationConfig';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const config = ROLE_NAVIGATION_CONFIG.SYSTEM_ADMIN;

  // Login page uses its own full-page layout — skip admin chrome entirely
  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  return (
    <RouteGuard allowedRoles={['SYSTEM_ADMIN']}>
      <DemoRouteBlocker portalName="System Administration Console">
        <PortalShell
          roleTitle={config.appTitle}
          roleScope={config.contextLabel}
          userName={config.defaultUserName}
          navItems={config.navItems}
        >
          {children}
        </PortalShell>
      </DemoRouteBlocker>
    </RouteGuard>
  );
}
