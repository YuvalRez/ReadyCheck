"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  getRedirectResult,
  onIdTokenChanged,
  type User,
} from "firebase/auth";

import { authErrorMessage } from "@/lib/firebase/auth-errors";
import { auth } from "@/lib/firebase/client";
import { ensureUserProfile } from "@/lib/firebase/users";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  /** Error from completing a redirect sign-in (shown on the login screen). */
  authError: string | null;
  clearAuthError: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  useEffect(() => {
    let active = true;

    const unsubscribe = onIdTokenChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setLoading(false);
    });

    // Completes a Google redirect sign-in on return to the app, and makes sure
    // the profile document exists (idempotent for returning users).
    getRedirectResult(auth)
      .then(async (result) => {
        if (!active || !result?.user) return;

        try {
          await ensureUserProfile(result.user);
        } catch (error) {
          console.error("Could not finish the Google sign-in profile", error);
          if (active) setAuthError(authErrorMessage(error));
        }
      })
      .catch((error: unknown) => {
        console.error("Google redirect sign-in failed", error);
        if (!active) return;
        setAuthError(authErrorMessage(error));
        setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({ user, loading, authError, clearAuthError }),
    [user, loading, authError, clearAuthError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }

  return context;
}
