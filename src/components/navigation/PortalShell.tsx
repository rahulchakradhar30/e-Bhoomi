'use client';

import React, { useState } from 'react';
import { GovernmentHeader } from '@/components/government/GovernmentHeader';
import { TopBar } from '@/components/navigation/TopBar';
import { Sidebar, NavItem } from '@/components/navigation/Sidebar';
import { Footer } from '@/components/government/Footer';

interface PortalShellProps {
  roleTitle: string;
  roleScope: string;
  userName?: string;
  navItems: NavItem[];
  children: React.ReactNode;
  banner?: React.ReactNode;
}

export const PortalShell: React.FC<PortalShellProps> = ({
  roleTitle,
  roleScope,
  userName,
  navItems,
  children,
  banner,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="portal-shell-root">
      <div className="portal-sticky-chrome no-print">
        <GovernmentHeader showPublicNav={false} compact />
        <TopBar
          roleTitle={roleTitle}
          roleScope={roleScope}
          userName={userName}
          mobileMenuOpen={mobileMenuOpen}
          onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
        />
      </div>

      <div className="portal-workspace-body">
        <Sidebar
          items={navItems}
          roleTitle={roleTitle}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="portal-main-content portal-workspace-main">
          <div className="content-container officer-dashboard-main">
            {banner}
            {children}
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
};
