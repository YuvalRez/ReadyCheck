import type { Metadata } from "next";

import { ProfileView } from "./profile-view";

// Auth-gated route: the (app) layout withholds children until the Firebase
// session resolves, so there is no server-rendered UI to validate.
export const instant = false;

export const metadata: Metadata = {
  title: "Profile",
};

export default function ProfilePage() {
  return <ProfileView />;
}
