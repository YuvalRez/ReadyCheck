import { FirebaseError } from "firebase/app";

const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/user-not-found": "No account found with that email.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/user-disabled": "That account has been disabled.",
  "auth/email-already-in-use": "An account with that email already exists.",
  "auth/weak-password": "Use a stronger password.",
  "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
  "auth/popup-closed-by-user": "Google sign-in was cancelled.",
  "auth/popup-blocked": "Your browser blocked the Google sign-in popup.",
  "auth/cancelled-popup-request": "Another sign-in is already in progress.",
  "auth/redirect-cancelled-by-user": "Google sign-in was cancelled.",
  "auth/redirect-operation-pending": "A sign-in is already in progress.",
  "auth/web-storage-unsupported":
    "Your browser is blocking storage, which sign-in needs. Turn off private mode or third-party blocking for this site.",
  "auth/operation-not-allowed":
    "That sign-in method isn't enabled for this Firebase project.",
  "auth/network-request-failed":
    "Network error. Check your connection and try again.",
  "auth/unauthorized-domain":
    "This domain isn't authorised for sign-in in Firebase.",
  "auth/invalid-api-key": "The Firebase configuration is invalid.",
};

export function authErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    return MESSAGES[error.code] ?? `Something went wrong (${error.code}).`;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Something went wrong. Please try again.";
}
