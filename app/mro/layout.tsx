import React from 'react';
import { PortalShell } from '@/components/navigation/PortalShell';
import { DemoRouteBlocker } from '@/components/auth/DemoRouteBlocker';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { ROLE_NAVIGATION_CONFIG } from '@/config/navigationConfig';

export default function MroLayout({ children }: { children: React.ReactNode }) {
  const config = ROLE_NAVIGATION_CONFIG.MRO;

  return (
    <RouteGuard allowedRoles={['MRO', 'TAHSILDAR_MRO', 'TAHSILDAR']}>
      <DemoRouteBlocker portalName="Mandal Revenue Administration">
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
