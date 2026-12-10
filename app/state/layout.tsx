import React from 'react';
import { PortalShell } from '@/components/navigation/PortalShell';
import { DemoRouteBlocker } from '@/components/auth/DemoRouteBlocker';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { ROLE_NAVIGATION_CONFIG } from '@/config/navigationConfig';

export default function StateLayout({ children }: { children: React.ReactNode }) {
  const config = ROLE_NAVIGATION_CONFIG.STATE;

  return (
    <RouteGuard allowedRoles={['STATE_ADMIN']}>
      <DemoRouteBlocker portalName="State Land Record Administration">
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
