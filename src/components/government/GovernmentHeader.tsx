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

  return (
    <header className={`header-master-wrapper ${compact ? 'header-compact' : ''}`}>
      {/* Top Utility Strip (Portal Identity Only) */}
      <div className="top-utility-bar">
        <div className="content-container utility-content">
          <div className="goi-flag-text">
            GOVERNMENT OF INDIA • LAND RECORDS MODERNIZATION PORTAL
          </div>
        </div>
      </div>

      {/* Tricolor Accent Strip */}
      <div className="top-tricolor-bar" />

      {/* Main Branding Strip */}
      <div className="header-container">
        <div className="content-container header-inner">
          <GovernmentLogos />

          {showPublicNav && (
            <nav
              aria-label="Public portal actions"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                marginLeft: 'auto',
                flexShrink: 0,
              }}
            >
              <Link
                href="/notifications"
                className={`btn-gov btn-gov-secondary btn-gov-sm ${
                  pathname === '/notifications' ? 'btn-gov-active' : ''
                }`}
              >
                Notifications
              </Link>
              <Link href="/login" className="btn-gov btn-gov-primary btn-gov-sm">
                Login
              </Link>
            </nav>
          )}
        </div>
      </div>
    </header>
  );
};
