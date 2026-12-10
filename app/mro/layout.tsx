import React from 'react';
import { PortalShell } from '@/components/navigation/PortalShell';
import { DemoRouteBlocker } from '@/components/auth/DemoRouteBlocker';
import { ROLE_NAVIGATION_CONFIG } from '@/config/navigationConfig';

export default function MroLayout({ children }: { children: React.ReactNode }) {
  const config = ROLE_NAVIGATION_CONFIG.MRO;

  return (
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
  );
}
