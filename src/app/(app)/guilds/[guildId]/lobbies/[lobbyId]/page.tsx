import { LobbyView } from "./lobby-view";

// Auth-gated route: the (app) layout withholds children until the Firebase
// session resolves, so there is no server-rendered UI to validate.
export const instant = false;

export default async function LobbyPage({
  params,
}: {
  params: Promise<{ guildId: string; lobbyId: string }>;
}) {
  const { guildId, lobbyId } = await params;

  return <LobbyView guildId={guildId} lobbyId={lobbyId} />;
}
