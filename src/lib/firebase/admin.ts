import "server-only";

import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

export class AdminConfigError extends Error {}

type CredentialSource = "base64" | "json" | "application-default";

type ParsedServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

function stripWrappingQuotes(value: string) {
  const trimmed = value.trim();

  if (trimmed.length < 2) return trimmed;

  const first = trimmed[0];
  const last = trimmed[trimmed.length - 1];

  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return trimmed.slice(1, -1).trim();
  }

  return trimmed;
}

/**
 * Dashboards sometimes store the JSON with real newlines inside the private
 * key, which is not valid JSON. Walk the text and escape control characters
 * only while inside a string literal.
 */
function escapeControlCharsInStrings(text: string) {
  let result = "";
  let inString = false;
  let escaped = false;

  for (const char of text) {
    if (!inString) {
      if (char === '"') inString = true;
      result += char;
      continue;
    }

    if (escaped) {
      result += char;
      escaped = false;
      continue;
    }

    if (char === "\\") {
      result += char;
      escaped = true;
      continue;
    }

    if (char === '"') {
      result += char;
      inString = false;
      continue;
    }

    if (char === "\n") {
      result += "\\n";
      continue;
    }

    if (char === "\r") {
      result += "\\r";
      continue;
    }

    if (char === "\t") {
      result += "\\t";
      continue;
    }

    result += char;
  }

  return result;
}

function parseServiceAccountText(raw: string): ParsedServiceAccount {
  const direct = raw.trim();

  if (!direct) {
    throw new AdminConfigError("The service account value is empty.");
  }

  const candidates = [direct];
  const unquoted = stripWrappingQuotes(direct);

  if (unquoted !== direct) {
    candidates.push(unquoted);
  }

  const repaired = escapeControlCharsInStrings(unquoted);

  if (repaired !== unquoted) {
    candidates.push(repaired);
  }

  let value: unknown;
  let parsed = false;

  for (const candidate of candidates) {
    if (!candidate) continue;

    try {
      value = JSON.parse(candidate);
      parsed = true;
      break;
    } catch {
      // Try the next shape before giving up.
    }
  }

  if (!parsed) {
    throw new AdminConfigError("The service account is not valid JSON.");
  }

  // A dashboard paste can double-encode the object as a JSON string.
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      throw new AdminConfigError(
        "The service account JSON is double-encoded and could not be read.",
      );
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AdminConfigError(
      "The service account must decode to a JSON object.",
    );
  }

  const record = value as Record<string, unknown>;
  const projectId = record.project_id ?? record.projectId;
  const clientEmail = record.client_email ?? record.clientEmail;
  const privateKey = record.private_key ?? record.privateKey;

  if (typeof projectId !== "string" || !projectId) {
    throw new AdminConfigError('The service account is missing "project_id".');
  }

  if (typeof clientEmail !== "string" || !clientEmail) {
    throw new AdminConfigError(
      'The service account is missing "client_email".',
    );
  }

  if (typeof privateKey !== "string" || !privateKey) {
    throw new AdminConfigError('The service account is missing "private_key".');
  }

  return {
    projectId,
    clientEmail,
    // JSON-escaped newlines survive some dashboard pastes.
    privateKey: privateKey.replace(/\\n/g, "\n"),
  };
}

function readServiceAccount() {
  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();

  if (base64) {
    let decoded: string;

    try {
      decoded = Buffer.from(base64, "base64").toString("utf8");
    } catch {
      throw new AdminConfigError(
        "FIREBASE_SERVICE_ACCOUNT_BASE64 could not be decoded.",
      );
    }

    return { source: "base64" as const, ...parseServiceAccountText(decoded) };
  }

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (raw && raw.trim()) {
    return { source: "json" as const, ...parseServiceAccountText(raw) };
  }

  return null;
}

let cachedApp: App | null = null;
let cachedError: Error | null = null;

export function getAdminApp(): App {
  if (cachedApp) return cachedApp;
  if (cachedError) throw cachedError;

  try {
    const [existing] = getApps();

    if (existing) {
      cachedApp = existing;
      return existing;
    }

    const account = readServiceAccount();

    cachedApp = initializeApp({
      projectId:
        process.env.FIREBASE_PROJECT_ID ??
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??
        account?.projectId,
      credential: account
        ? cert({
            projectId: account.projectId,
            clientEmail: account.clientEmail,
            privateKey: account.privateKey,
          })
        : applicationDefault(),
    });

    return cachedApp;
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Firebase Admin could not start.";

    cachedError =
      error instanceof AdminConfigError ? error : new AdminConfigError(message);

    throw cachedError;
  }
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

export function getAdminDb() {
  return getFirestore(getAdminApp());
}

/**
 * Safe, secret-free description of the Admin setup. Used by the diagnostic
 * route so a blank 500 can be replaced with a specific reason.
 */
export function adminConfigStatus() {
  const source: CredentialSource = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim()
    ? "base64"
    : process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
      ? "json"
      : "application-default";

  try {
    const app = getAdminApp();

    return {
      ok: true as const,
      source,
      projectId: app.options.projectId ?? null,
      error: null,
    };
  } catch (error) {
    return {
      ok: false as const,
      source,
      projectId: null,
      error:
        error instanceof Error
          ? error.message
          : "Firebase Admin could not start.",
    };
  }
}
