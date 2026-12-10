'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { UserRole } from '@/types';
import { LogOut, KeyRound, Menu, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { signOut } from '@/lib/services/authService';

interface TopBarProps {
  roleTitle: string;
  roleScope: string;
  userRole?: UserRole;
  userName?: string;
  mobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  roleTitle,
  roleScope,
  userName = 'Authorized Officer',
  mobileMenuOpen = false,
  onToggleMobileMenu,
}) => {
  const { status, isDemoUser, demoUser, logoutDemoUser } = useAuth();
  const router = useRouter();
  const isAuthenticated = status === 'AUTHENTICATED';

  const handleLogout = async () => {
    if (isDemoUser) {
      await logoutDemoUser();
      router.push('/login');
      return;
    }
    try {
      await signOut();
      router.push('/admin/login');
    } catch {
      router.push('/admin/login');
    }
  };

  return (
    <div className="contextual-app-header-strip modern-workspace-topbar">
      <div className="workspace-topbar-inner">
        <div className="contextual-title-group">
          {onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="mobile-menu-toggle-btn no-print"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}

          <Link href="/" className="workspace-brand-pill" title="e-Bhoomi Portal Home">
            <img
              src="/assets/e-bhoomi-logo.svg"
              alt="e-Bhoomi"
              className="workspace-brand-logo"
            />
          </Link>

          <div className="workspace-brand-divider" />

          <div className="min-w-0">
            <h1 className="contextual-app-title">{roleTitle}</h1>
            <span className="contextual-app-scope">{roleScope}</span>
          </div>
        </div>

        {isAuthenticated && (
          <div className="officer-user-badge modern-user-pill">
            <div className="user-details-text">
              <span className="user-role-title">
                {isDemoUser ? 'DEMO VRO WORKSPACE' : 'AUTHORIZED SESSION'}
              </span>
              <span className="user-name">
                {isDemoUser ? `DEMO: ${demoUser?.username}` : userName}
              </span>
            </div>
            <div className="user-action-buttons">
              {!isDemoUser && (
                <button
                  type="button"
                  onClick={() => router.push('/auth/change-password')}
                  className="btn-gov btn-gov-secondary btn-gov-sm"
                  title="Change Password"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Password</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="btn-gov btn-gov-danger btn-gov-sm"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
