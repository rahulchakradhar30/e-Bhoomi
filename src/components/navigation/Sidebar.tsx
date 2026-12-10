'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FilePlus,
  FileText,
  Clock,
  MapPin,
  Edit3,
  CheckCircle,
  Users,
  Building,
  FileCheck,
  BarChart3,
  History,
  Layers,
  Database,
  Bell,
  Settings,
  UserPlus,
  Shield,
  Lock,
  Sparkles,
  ArrowRightLeft,
  KeyRound,
  X,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  FilePlus,
  FileText,
  Clock,
  MapPin,
  Edit3,
  CheckCircle,
  Users,
  Building,
  FileCheck,
  BarChart3,
  History,
  Layers,
  Database,
  Bell,
  Settings,
  UserPlus,
  Shield,
  Lock,
  Sparkles,
  ArrowRightLeft,
  KeyRound,
};

export interface NavItem {
  label: string;
  href: string;
  icon?: string | React.ComponentType<{ className?: string }>;
}

interface SidebarProps {
  items: NavItem[];
  roleTitle?: string;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  items,
  roleTitle = 'Navigation',
  mobileOpen = false,
  onCloseMobile,
}) => {
  const pathname = usePathname();

  const renderNavList = (onNavigate?: () => void) => (
    <ul className="portal-sidebar-list">
      {items.map((item) => {
        const isActive =
          pathname === item.href ||
          (item.href !== '/' &&
            !item.href.endsWith('/dashboard') &&
            pathname.startsWith(`${item.href}/`));

        const IconComponent =
          typeof item.icon === 'string' ? ICON_MAP[item.icon] : item.icon;

        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              className={`portal-sidebar-link ${isActive ? 'active' : ''}`}
            >
              {IconComponent && (
                <IconComponent className="w-4 h-4 flex-shrink-0 portal-sidebar-icon" />
              )}
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {/* Desktop Sticky Left Sidebar */}
      <aside className="portal-sidebar-desktop no-print" aria-label="Workspace navigation">
        <div className="portal-sidebar-brand">
          <img src="/assets/e-bhoomi-logo.svg" alt="e-Bhoomi" className="portal-sidebar-brand-logo" />
          <div className="min-w-0">
            <div className="portal-sidebar-brand-title">e-Bhoomi</div>
            <div className="portal-sidebar-brand-sub">Land Records Portal</div>
          </div>
        </div>
        <div className="portal-sidebar-header">
          <span className="portal-sidebar-kicker">Workspace</span>
          <span className="portal-sidebar-role">{roleTitle}</span>
        </div>
        <nav className="portal-sidebar-nav">{renderNavList()}</nav>
      </aside>

      {/* Mobile / Tablet Slide-Out Drawer */}
      {mobileOpen && (
        <div className="portal-drawer-backdrop no-print" onClick={onCloseMobile}>
          <aside
            className="portal-drawer-panel"
            aria-label="Mobile workspace navigation"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="portal-drawer-header">
              <div>
                <span className="portal-sidebar-kicker">Portal Menu</span>
                <div className="portal-sidebar-role">{roleTitle}</div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                className="btn-gov btn-gov-ghost btn-gov-sm"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="portal-sidebar-nav">{renderNavList(onCloseMobile)}</nav>
          </aside>
        </div>
      )}
    </>
  );
};
