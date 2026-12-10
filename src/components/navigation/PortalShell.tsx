'use client';

import React, { useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { GovernmentHeader } from '@/components/government/GovernmentHeader';
import { TopBar } from '@/components/navigation/TopBar';
import { Sidebar, NavItem } from '@/components/navigation/Sidebar';
import { Breadcrumbs, BreadcrumbItem } from '@/components/navigation/Breadcrumbs';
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
  const pathname = usePathname();

  const breadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
    const dashboardItem = navItems[0];
    const items: BreadcrumbItem[] = [
      {
        label: roleTitle,
        href: dashboardItem?.href,
      },
    ];

    const matchedNav = navItems.find(
      (item) =>
        pathname === item.href ||
        (item.href !== dashboardItem?.href && pathname.startsWith(`${item.href}/`))
    );

    if (matchedNav && matchedNav.href !== dashboardItem?.href) {
      items.push({ label: matchedNav.label });
    } else if (pathname === dashboardItem?.href) {
      items.push({ label: 'Dashboard' });
    }

    return items;
  }, [navItems, pathname, roleTitle]);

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
            <div className="portal-breadcrumb-bar no-print">
              <Breadcrumbs items={breadcrumbItems} />
            </div>
            {banner}
            {children}
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
};
