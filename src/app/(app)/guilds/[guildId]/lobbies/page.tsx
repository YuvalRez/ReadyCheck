import { LobbiesView } from "./lobbies-view";

// Auth-gated route: the (app) layout withholds children until the Firebase
// session resolves, so there is no server-rendered UI to validate.
export const instant = false;

export default async function LobbiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { guildId } = await params;
  const { new: openCreate } = await searchParams;

  return (
    <LobbiesView
      guildId={guildId}
      initialCreating={openCreate === "1"}
    />
  );
}
