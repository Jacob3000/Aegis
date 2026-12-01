import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { useAuth, useUser } from '@clerk/clerk-react';

export interface AppAuthUser {
  fullName: string | null;
  primaryEmailAddress: { emailAddress: string } | null;
  createdAt: Date | null;
}

export interface AppAuthContextValue {
  isLoaded: boolean;
  userId: string | null;
  user: AppAuthUser | null;
  signOut: () => Promise<void> | void;
  clerkEnabled: boolean;
  isIframe: boolean;
  signInLocalPreview: (mode?: 'signin' | 'signup') => void;
}

const AppAuthContext = createContext<AppAuthContextValue | null>(null);

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { isLoaded, userId, signOut } = useAuth();
  const { user } = useUser();

  const mappedUser: AppAuthUser | null = user
    ? {
        fullName: user.fullName ?? null,
        primaryEmailAddress: user.primaryEmailAddress
          ? { emailAddress: user.primaryEmailAddress.emailAddress }
          : null,
        createdAt: user.createdAt ?? null,
      }
    : null;

  const value: AppAuthContextValue = {
    isLoaded,
    userId: userId ?? null,
    user: mappedUser,
    signOut,
    clerkEnabled: true,
    isIframe: false,
    signInLocalPreview: () => {},
  };

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export function PreviewAuthProvider({
  children,
  isIframe,
}: {
  children: ReactNode;
  isIframe: boolean;
}) {
  const [previewUserId, setPreviewUserId] = useState<string | null>(null);
  const [previewUser, setPreviewUser] = useState<AppAuthUser | null>(null);

  const signInLocalPreview = useCallback((mode: 'signin' | 'signup' = 'signin') => {
    setPreviewUserId('preview-user-001');
    setPreviewUser({
      fullName: 'Aegis Engineer',
      primaryEmailAddress: { emailAddress: 'engineer@aegis.local' },
      createdAt: mode === 'signin' ? new Date(0) : new Date(),
    });
  }, []);

  const signOut = useCallback(() => {
    setPreviewUserId(null);
    setPreviewUser(null);
  }, []);

  const value: AppAuthContextValue = {
    isLoaded: true,
    userId: previewUserId,
    user: previewUser,
    signOut,
    clerkEnabled: false,
    isIframe,
    signInLocalPreview,
  };

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export function useAppAuth(): AppAuthContextValue {
  const ctx = useContext(AppAuthContext);
  if (!ctx) {
    throw new Error('useAppAuth must be used within ClerkAuthBridge or PreviewAuthProvider');
  }
  return ctx;
}
