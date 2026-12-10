import React, { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseClients, isFirebaseConfigured } from "../lib/firebase";
import {
  fetchOrProvisionUserProfile,
  mapAuthErrorMessage,
  registerStudentAccount,
  requestPasswordResetEmail,
  signInAccount,
  signOutAccount
} from "../services/authService";
import type { UserProfile } from "../types/models";
import { AuthContext, type AuthContextValue } from "./useAuth";

export interface AuthProviderProps {
  children: React.ReactNode;
  mockValue?: Partial<AuthContextValue>;
}

export function AuthProvider({ children, mockValue }: AuthProviderProps) {
  const [user, setUser] = useState<UserProfile | null>(mockValue?.user ?? null);
  const [loading, setLoading] = useState<boolean>(
    mockValue ? (mockValue.loading ?? false) : isFirebaseConfigured
  );
  const [error, setError] = useState<string | null>(mockValue?.error ?? null);

  useEffect(() => {
    if (mockValue || !isFirebaseConfigured) {
      setLoading(false);
      return;
    }

    const { auth } = getFirebaseClients();
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const profile = await fetchOrProvisionUserProfile(firebaseUser);
        setUser(profile);
      } catch (err) {
        setError(mapAuthErrorMessage(err));
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [mockValue]);

  const login = useCallback(
    async (email: string, password: string) => {
      if (mockValue?.login) return mockValue.login(email, password);
      setError(null);
      try {
        const profile = await signInAccount({ email, password });
        setUser(profile);
      } catch (err) {
        const msg = mapAuthErrorMessage(err);
        setError(msg);
        throw new Error(msg);
      }
    },
    [mockValue]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      if (mockValue?.register) return mockValue.register(name, email, password);
      setError(null);
      try {
        const profile = await registerStudentAccount({ name, email, password });
        setUser(profile);
      } catch (err) {
        const msg = mapAuthErrorMessage(err);
        setError(msg);
        throw new Error(msg);
      }
    },
    [mockValue]
  );

  const requestPasswordReset = useCallback(
    async (email: string) => {
      if (mockValue?.requestPasswordReset) return mockValue.requestPasswordReset(email);
      setError(null);
      try {
        await requestPasswordResetEmail(email);
      } catch (err) {
        const msg = mapAuthErrorMessage(err);
        setError(msg);
        throw new Error(msg);
      }
    },
    [mockValue]
  );

  const logout = useCallback(async () => {
    if (mockValue?.logout) return mockValue.logout();
    setError(null);
    await signOutAccount();
    setUser(null);
  }, [mockValue]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: mockValue?.user !== undefined ? mockValue.user : user,
      loading: mockValue?.loading !== undefined ? mockValue.loading : loading,
      isConfigured: mockValue?.isConfigured ?? isFirebaseConfigured,
      isAdmin: (mockValue?.user ?? user)?.role === "admin",
      login,
      register,
      requestPasswordReset,
      logout,
      error: mockValue?.error !== undefined ? mockValue.error : error,
      clearError
    }),
    [mockValue, user, loading, login, register, requestPasswordReset, logout, error, clearError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
