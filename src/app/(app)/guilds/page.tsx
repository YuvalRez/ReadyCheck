import { GuildsView } from "./guilds-view";

// The whole app is behind client-side Firebase auth: the (app) layout renders a
// loader until the session resolves, so this page never renders on the server
// and instant-navigation insight has nothing to measure. Opt the segment out
// rather than leaving a permanent dev-overlay error.
// https://nextjs.org/docs/messages/instant-unrendered-segment
export const instant = false;

export default function GuildsPage() {
  return <GuildsView />;
}
