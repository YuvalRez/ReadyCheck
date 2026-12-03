import { GuildSettingsView } from "./settings-view";

// Auth-gated route: the (app) layout withholds children until the Firebase
// session resolves, so there is no server-rendered UI to validate.
export const instant = false;

export default async function GuildSettingsPage({
  params,
}: {
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = await params;

  return <GuildSettingsView guildId={guildId} />;
}
