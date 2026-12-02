import { GuildView } from "./guild-view";

// Auth-gated route: the (app) layout withholds children until the Firebase
// session resolves, so there is no server-rendered UI to validate.
// https://nextjs.org/docs/messages/instant-unrendered-segment
export const instant = false;

export default async function GuildPage({
  params,
}: {
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = await params;

  return <GuildView guildId={guildId} />;
}
