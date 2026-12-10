import React from 'react';
import { PortalShell } from '@/components/navigation/PortalShell';
import { DemoRouteBlocker } from '@/components/auth/DemoRouteBlocker';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { ROLE_NAVIGATION_CONFIG } from '@/config/navigationConfig';

export default function RdoLayout({ children }: { children: React.ReactNode }) {
  const config = ROLE_NAVIGATION_CONFIG.RDO;

  return (
    <RouteGuard allowedRoles={['RDO', 'RDO_OFFICER', 'AC_OFFICER']}>
      <DemoRouteBlocker portalName="Revenue Division Administration">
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
