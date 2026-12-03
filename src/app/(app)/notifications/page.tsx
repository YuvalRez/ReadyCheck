import type { Metadata } from "next";

import { NotificationsView } from "@/components/notifications/notifications-view";

// Auth-gated route: the (app) layout withholds children until the Firebase
// session resolves, so there is no server-rendered UI to validate.
export const instant = false;

export const metadata: Metadata = {
  title: "Notifications",
};

export default function NotificationsPage() {
  return <NotificationsView />;
}
