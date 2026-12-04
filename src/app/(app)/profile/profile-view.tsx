"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { User } from "firebase/auth";
import { ArrowLeft, Camera, Trash2 } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  ProfileError,
  avatarDataUrl,
  updateUserProfile,
} from "@/lib/profile/api";
import { useUserProfile } from "@/lib/profile/hooks";
import { initials } from "@/lib/utils";
import { profileSchema } from "@/lib/validation/profile";

export function ProfileView() {
  const { user } = useAuth();
  const { profile, loading, error: profileError } = useUserProfile(user?.uid);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/guilds"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        All guilds
      </Link>

      <header className="mt-5">
        <p className="text-xs uppercase tracking-[0.22em] text-muted">Account</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Profile</h1>
        <p className="mt-1.5 max-w-lg text-sm text-muted">
          Your nickname and picture follow you into every guild and lobby.
        </p>
      </header>

      {profileError ? (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {profileError}
        </p>
      ) : loading || !user ? (
        <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-border bg-surface/40 px-6 py-14 text-sm text-muted">
          <Spinner className="h-4 w-4 text-primary" />
          Loading your profile
        </div>
      ) : (
        <ProfileForm
          key={user.uid}
          user={user}
          initialDisplayName={
            profile?.displayName ?? user.displayName ?? user.email ?? ""
          }
          initialPhotoURL={
            profile ? profile.photoURL : (user.photoURL ?? null)
          }
        />
      )}
    </div>
  );
}

function ProfileForm({
  user,
  initialDisplayName,
  initialPhotoURL,
}: {
  user: User;
  initialDisplayName: string;
  initialPhotoURL: string | null;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [photoURL, setPhotoURL] = useState<string | null>(initialPhotoURL);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setFormError(null);
    setNotice(null);
    setProcessing(true);

    try {
      setPhotoURL(await avatarDataUrl(file));
    } catch (error) {
      setFormError(
        error instanceof ProfileError
          ? error.message
          : "Could not read that image.",
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    const parsed = profileSchema.safeParse({ displayName });

    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }

    setFieldError(undefined);
    setSaving(true);

    try {
      await updateUserProfile(user, {
        displayName: parsed.data.displayName,
        photoURL,
      });
      setDisplayName(parsed.data.displayName);
      setNotice("Profile updated everywhere you play.");
    } catch (error) {
      console.error("Could not save the profile", error);
      setFormError(
        error instanceof ProfileError
          ? error.message
          : "Could not save your profile. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="mt-6 space-y-6 rounded-2xl border border-border bg-surface/50 p-5 sm:p-6"
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={displayName} photoURL={photoURL} />

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleFile}
          />

          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={processing}
            disabled={saving}
            onClick={() => fileInput.current?.click()}
          >
            {!processing ? <Camera className="h-4 w-4" /> : null}
            Change photo
          </Button>

          {photoURL ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving || processing}
              onClick={() => {
                setPhotoURL(null);
                setNotice(null);
              }}
            >
              <Trash2 className="h-4 w-4" />
              Remove
            </Button>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-muted">
        Photos are cropped square and resized before saving. Square pictures look
        best.
      </p>

      <Input
        label="Nickname"
        name="displayName"
        placeholder="How your guild sees you"
        maxLength={32}
        value={displayName}
        error={fieldError}
        onChange={(event) => {
          setDisplayName(event.target.value);
          setFieldError(undefined);
          setNotice(null);
        }}
      />

      {formError ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {formError}
        </p>
      ) : notice ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-2.5 text-sm text-emerald-300"
        >
          {notice}
        </p>
      ) : null}

      <Button type="submit" className="w-full" loading={saving}>
        Save profile
      </Button>
    </form>
  );
}

function Avatar({
  name,
  photoURL,
}: {
  name: string;
  photoURL: string | null;
}) {
  if (photoURL) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- user-uploaded avatar stored as a data URL
      <img
        src={photoURL}
        alt=""
        className="h-20 w-20 rounded-full border border-border object-cover"
      />
    );
  }

  return (
    <span className="grid h-20 w-20 place-items-center rounded-full border border-border bg-surface-2 text-xl font-semibold text-muted">
      {initials(name)}
    </span>
  );
}
