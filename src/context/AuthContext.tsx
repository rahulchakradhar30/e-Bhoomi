'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { onAuthStateChange } from '../lib/services/authService';
import { getUserProfile } from '../lib/services/userService';
import { getOfficerByAuthUid } from '../lib/services/officerService';
import { UserProfile } from '../types/user';
import { OfficerProfile } from '../types/officer';
import { DemoUserContextState } from '../types/demo';

export type AuthStateStatus = 'LOADING' | 'AUTHENTICATED' | 'UNAUTHENTICATED' | 'ERROR';

interface AuthContextType {
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  officerProfile: OfficerProfile | null;
  isDemoUser: boolean;
  demoUser: DemoUserContextState | null;
  status: AuthStateStatus;
  error: string | null;
  refetchProfiles: () => Promise<void>;
  refreshDemoSession: () => Promise<boolean>;
  logoutDemoUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userProfile: null,
  officerProfile: null,
  isDemoUser: false,
  demoUser: null,
  status: 'LOADING',
  error: null,
  refetchProfiles: async () => {},
  refreshDemoSession: async () => false,
  logoutDemoUser: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [officerProfile, setOfficerProfile] = useState<OfficerProfile | null>(null);
  const [demoUser, setDemoUser] = useState<DemoUserContextState | null>(null);
  const [status, setStatus] = useState<AuthStateStatus>('LOADING');
  const [error, setError] = useState<string | null>(null);

  const checkDemoSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/demo/auth/session', { cache: 'no-store' });
      if (!res.ok) {
        setDemoUser(null);
        return false;
      }
      const data = await res.json();
      if (data?.authenticated && data?.demoUser) {
        setDemoUser(data.demoUser);
        setStatus('AUTHENTICATED');
        setError(null);
        return true;
      }
      setDemoUser(null);
      return false;
    } catch {
      setDemoUser(null);
      return false;
    }
  }, []);

  const fetchProfiles = async (currentUser: FirebaseUser) => {
    try {
      await currentUser.getIdToken(true);

      const [uProfile, oProfile] = await Promise.all([
        getUserProfile(currentUser.uid),
        getOfficerByAuthUid(currentUser.uid),
      ]);
      setUserProfile(uProfile);
      setOfficerProfile(oProfile);
      setDemoUser(null);
      setStatus('AUTHENTICATED');
      setError(null);
    } catch (err) {
      console.error('Failed to load user/officer profile from Firestore:', err);
      setError(err instanceof Error ? err.message : 'Error fetching user profile.');
      setStatus('ERROR');
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChange(async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        await fetchProfiles(currentUser);
      } else {
        setUserProfile(null);
        setOfficerProfile(null);
        const hasDemo = await checkDemoSession();
        if (!hasDemo) {
          setStatus('UNAUTHENTICATED');
        }
        setError(null);
      }
    });

    return () => unsubscribe();
  }, [checkDemoSession]);

  // Periodically revalidate active demo session so admin remote logout / deactivation takes effect immediately
  useEffect(() => {
    if (!demoUser || user) return;

    const revalidate = async () => {
      const stillValid = await checkDemoSession();
      if (!stillValid) {
        setStatus('UNAUTHENTICATED');
      }
    };

    const interval = setInterval(revalidate, 15_000);
    const onFocus = () => {
      revalidate();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [demoUser, user, checkDemoSession]);

  const refetchProfiles = async () => {
    if (user) {
      await fetchProfiles(user);
    } else {
      const hasDemo = await checkDemoSession();
      if (!hasDemo) setStatus('UNAUTHENTICATED');
    }
  };

  const refreshDemoSession = async (): Promise<boolean> => {
    const ok = await checkDemoSession();
    if (!ok && !user) {
      setStatus('UNAUTHENTICATED');
    }
    return ok;
  };

  const logoutDemoUser = async () => {
    try {
      await fetch('/api/demo/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setDemoUser(null);
      if (!user) {
        setStatus('UNAUTHENTICATED');
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        officerProfile,
        isDemoUser: !!demoUser && !user,
        demoUser: !user ? demoUser : null,
        status,
        error,
        refetchProfiles,
        refreshDemoSession,
        logoutDemoUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const useCurrentUser = () => {
  const { user, userProfile, officerProfile, isDemoUser, demoUser, status, error } = useAuth();
  return {
    user,
    userProfile,
    officerProfile,
    isDemoUser,
    demoUser,
    isAuthenticated: status === 'AUTHENTICATED',
    isLoading: status === 'LOADING',
    error,
    role: isDemoUser
      ? ('DEMO_VRO' as const)
      : officerProfile?.roleId || userProfile?.role || 'PUBLIC_USER',
  };
};
