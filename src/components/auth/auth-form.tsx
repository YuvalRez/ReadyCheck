"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from "firebase/auth";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/providers/auth-provider";
import { authErrorMessage } from "@/lib/firebase/auth-errors";
import { auth } from "@/lib/firebase/client";
import { ensureUserProfile } from "@/lib/firebase/users";
import { signInSchema, signUpSchema } from "@/lib/validation/auth";

type Mode = "signin" | "signup";
type FieldName = "displayName" | "email" | "password";
type FieldErrors = Partial<Record<FieldName, string>>;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

/**
 * Inside an installed PWA a popup opens in a separate browser context and the
 * credential never comes back, so redirect is the only option there.
 */
function isInstalledPwa() {
  if (typeof window === "undefined") return false;

  const standalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true;

  return Boolean(standalone || iosStandalone);
}

const POPUP_UNAVAILABLE = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
  "auth/web-storage-unsupported",
]);

function collectFieldErrors(issues: z.ZodIssue[]): FieldErrors {
  const errors: FieldErrors = {};

  for (const issue of issues) {
    const key = issue.path[0];

    if (
      (key === "displayName" || key === "email" || key === "password") &&
      !errors[key]
    ) {
      errors[key] = issue.message;
    }
  }

  return errors;
}

export function AuthForm() {
  const router = useRouter();
  const { authError, clearAuthError } = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [values, setValues] = useState({
    displayName: "",
    email: "",
    password: "",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<"email" | "google" | null>(null);

  const isSignUp = mode === "signup";

  function updateField(field: FieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    clearAuthError();
  }

  function switchMode(next: Mode) {
    setMode(next);
    setFieldErrors({});
    setFormError(null);
    clearAuthError();
  }

  async function finishSignIn() {
    if (!auth.currentUser) {
      throw new Error("Sign-in did not complete. Please try again.");
    }

    await ensureUserProfile(auth.currentUser);
    router.replace("/guilds");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    clearAuthError();

    if (isSignUp) {
      const parsed = signUpSchema.safeParse(values);

      if (!parsed.success) {
        setFieldErrors(collectFieldErrors(parsed.error.issues));
        return;
      }

      setPending("email");

      try {
        const credential = await createUserWithEmailAndPassword(
          auth,
          parsed.data.email,
          parsed.data.password,
        );
        await updateProfile(credential.user, {
          displayName: parsed.data.displayName,
        });
        await finishSignIn();
      } catch (error) {
        setFormError(authErrorMessage(error));
      } finally {
        setPending(null);
      }

      return;
    }

    const parsed = signInSchema.safeParse(values);

    if (!parsed.success) {
      setFieldErrors(collectFieldErrors(parsed.error.issues));
      return;
    }

    setPending("email");

    try {
      await signInWithEmailAndPassword(
        auth,
        parsed.data.email,
        parsed.data.password,
      );
      await finishSignIn();
    } catch (error) {
      setFormError(authErrorMessage(error));
    } finally {
      setPending(null);
    }
  }

  async function handleGoogle() {
    setFormError(null);
    setFieldErrors({});
    clearAuthError();
    setPending("google");

    try {
      // Redirect is required in an installed PWA, but in a normal browser tab
      // the popup is far more reliable: the redirect flow keeps its pending
      // credential on the *.firebaseapp.com origin, which modern browsers
      // partition or block as third-party storage, and then returns null with
      // no error.
      if (isInstalledPwa()) {
        await signInWithRedirect(auth, googleProvider);
        return; // the page is navigating away
      }

      try {
        await signInWithPopup(auth, googleProvider);
        await finishSignIn();
      } catch (error) {
        const code = error instanceof FirebaseError ? error.code : "";

        if (!POPUP_UNAVAILABLE.has(code)) throw error;

        // Popups can still be refused (blockers, mobile browsers). Fall back to
        // the redirect flow, which is a top-level navigation.
        await signInWithRedirect(auth, googleProvider);
        return;
      }
    } catch (error) {
      setFormError(authErrorMessage(error));
      setPending(null);
    }
  }

  const displayedError = formError ?? authError;

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          {isSignUp ? "Create your account" : "Welcome back"}
        </h1>
        <p className="text-sm text-muted">
          {isSignUp
            ? "One account, every guild you join."
            : "Sign in to see who's ready to play."}
        </p>
      </div>

      <Button
        type="button"
        variant="secondary"
        size="lg"
        className="w-full"
        onClick={handleGoogle}
        loading={pending === "google"}
        disabled={pending !== null}
      >
        {pending === "google" ? null : <GoogleIcon />}
        Continue with Google
      </Button>

      <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-muted">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {isSignUp ? (
          <Input
            label="Display name"
            name="displayName"
            autoComplete="nickname"
            placeholder="How your guild sees you"
            value={values.displayName}
            error={fieldErrors.displayName}
            onChange={(event) => updateField("displayName", event.target.value)}
          />
        ) : null}

        <Input
          label="Email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={values.email}
          error={fieldErrors.email}
          onChange={(event) => updateField("email", event.target.value)}
        />

        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete={isSignUp ? "new-password" : "current-password"}
          placeholder="••••••••"
          value={values.password}
          error={fieldErrors.password}
          hint={isSignUp ? "At least 8 characters." : undefined}
          onChange={(event) => updateField("password", event.target.value)}
        />

        {displayedError ? (
          <p
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
          >
            {displayedError}
          </p>
        ) : null}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={pending === "email"}
          disabled={pending !== null}
        >
          {isSignUp ? "Create account" : "Sign in"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted">
        {isSignUp ? "Already have an account?" : "New to Ready Check?"}{" "}
        <button
          type="button"
          className="font-medium text-primary hover:text-primary-hover"
          onClick={() => switchMode(isSignUp ? "signin" : "signup")}
        >
          {isSignUp ? "Sign in" : "Create one"}
        </button>
      </p>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}
