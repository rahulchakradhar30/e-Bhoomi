import React from 'react';
import { PortalShell } from '@/components/navigation/PortalShell';
import { DemoRouteBlocker } from '@/components/auth/DemoRouteBlocker';
import { ROLE_NAVIGATION_CONFIG } from '@/config/navigationConfig';

export default function DistrictLayout({ children }: { children: React.ReactNode }) {
  const config = ROLE_NAVIGATION_CONFIG.DISTRICT;

  return (
    <DemoRouteBlocker portalName="District Land Record Administration">
      <PortalShell
        roleTitle={config.appTitle}
        roleScope={config.contextLabel}
        userName={config.defaultUserName}
        navItems={config.navItems}
      >
        {children}
      </PortalShell>
    </DemoRouteBlocker>
  );
}
