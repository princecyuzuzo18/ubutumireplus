import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLanguage } from './LanguageContext';
import { apiRequest, setApiToken } from '../services/api';
import type { AuthUser } from '../types';

export type LoginResult =
  | { user: AuthUser }
  | { twoFactorRequired: true; challengeToken: string };

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string, rememberMe?: boolean) => Promise<LoginResult>;
  verifyTwoFactor: (challengeToken: string, code: string) => Promise<AuthUser>;
  register: (payload: Record<string, unknown>) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setSession: (token: string, user: AuthUser) => void;
}

interface LoginResponse {
  token?: string;
  user?: AuthUser;
  twoFactorRequired?: boolean;
  challengeToken?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setLang } = useLanguage();
  const syncedUserId = useRef<number | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
      setApiToken(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  // Adopt the account's saved language when the signed-in user changes.
  useEffect(() => {
    if (!user || syncedUserId.current === user.id) return;
    syncedUserId.current = user.id;
    if (user.preferredLanguage) setLang(user.preferredLanguage);
  }, [user, setLang]);

  const setSession = (token: string, nextUser: AuthUser) => {
    setApiToken(token);
    setUser(nextUser);
  };

  const login = async (identifier: string, password: string, rememberMe = false): Promise<LoginResult> => {
    const data = await apiRequest<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, rememberMe }),
    });

    if (data.twoFactorRequired && data.challengeToken) {
      return { twoFactorRequired: true, challengeToken: data.challengeToken };
    }
    if (!data.token || !data.user) {
      throw new Error('Sign in failed.');
    }
    setSession(data.token, data.user);
    return { user: data.user };
  };

  const verifyTwoFactor = async (challengeToken: string, code: string): Promise<AuthUser> => {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code }),
    });
    setSession(data.token, data.user);
    return data.user;
  };

  const register = async (payload: Record<string, unknown>) => {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setSession(data.token, data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setApiToken(null);
    setUser(null);
    syncedUserId.current = null;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, verifyTwoFactor, register, logout, refreshUser, setSession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
