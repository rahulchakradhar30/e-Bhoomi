'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GovernmentLogos } from './GovernmentLogos';

interface GovernmentHeaderProps {
  showPublicNav?: boolean;
  compact?: boolean;
}

export const GovernmentHeader: React.FC<GovernmentHeaderProps> = ({
  showPublicNav = false,
  compact = false,
}) => {
  const pathname = usePathname();

  const utilityLinks = [
    { label: 'Home', href: '/' },
    { label: 'Notifications', href: '/notifications' },
    { label: 'Officer Login', href: '/login' },
    { label: 'System Admin', href: '/admin/login' },
  ];

  return (
    <header className={`header-master-wrapper ${compact ? 'header-compact' : ''}`}>
      {/* Top Utility Strip */}
      <div className="top-utility-bar">
        <div className="content-container utility-content">
          <div className="goi-flag-text">
            GOVERNMENT OF INDIA • LAND RECORDS MODERNIZATION PORTAL
          </div>
          <nav className="utility-right" aria-label="Portal utility navigation">
            {utilityLinks.map((link, idx) => {
              const isActive = pathname === link.href;
              return (
                <React.Fragment key={link.href}>
                  {idx > 0 && <span className="utility-sep">|</span>}
                  <Link
                    href={link.href}
                    className={`utility-link ${isActive ? 'utility-link-active' : ''}`}
                  >
                    {link.label}
                  </Link>
                </React.Fragment>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tricolor Accent Strip */}
      <div className="top-tricolor-bar" />

      {/* Main Branding Strip */}
      <div className="header-container">
        <div className="content-container header-inner">
          <GovernmentLogos />

          {showPublicNav && (
            <nav className="public-header-actions" aria-label="Public portal actions">
              <Link
                href="/notifications"
                className={`btn-gov btn-gov-secondary btn-gov-sm ${
                  pathname === '/notifications' ? 'btn-gov-active' : ''
                }`}
              >
                Notifications
              </Link>
              <Link href="/login" className="btn-gov btn-gov-primary btn-gov-sm">
                Officer Login
              </Link>
            </nav>
          )}
        </div>
      </div>
    </header>
  );
};
