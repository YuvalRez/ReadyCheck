export type CatalogGame = {
  id: string;
  name: string;
};

/**
 * Curated cross-guild catalog. Guilds can add their own games on top of this
 * list; those are stored under guilds/{guildId}/games.
 */
export const GAME_CATALOG: CatalogGame[] = [
  { id: "league-of-legends", name: "League of Legends" },
  { id: "valorant", name: "VALORANT" },
  { id: "counter-strike-2", name: "Counter-Strike 2" },
  { id: "dota-2", name: "Dota 2" },
  { id: "overwatch-2", name: "Overwatch 2" },
  { id: "apex-legends", name: "Apex Legends" },
  { id: "fortnite", name: "Fortnite" },
  { id: "rocket-league", name: "Rocket League" },
  { id: "rainbow-six-siege", name: "Rainbow Six Siege" },
  { id: "call-of-duty-warzone", name: "Call of Duty: Warzone" },
  { id: "the-finals", name: "The Finals" },
  { id: "marvel-rivals", name: "Marvel Rivals" },
  { id: "deadlock", name: "Deadlock" },
  { id: "halo-infinite", name: "Halo Infinite" },
  { id: "destiny-2", name: "Destiny 2" },
  { id: "minecraft", name: "Minecraft" },
  { id: "deep-rock-galactic", name: "Deep Rock Galactic" },
  { id: "helldivers-2", name: "Helldivers 2" },
  { id: "lethal-company", name: "Lethal Company" },
  { id: "phasmophobia", name: "Phasmophobia" },
  { id: "among-us", name: "Among Us" },
  { id: "sea-of-thieves", name: "Sea of Thieves" },
  { id: "warframe", name: "Warframe" },
  { id: "world-of-warcraft", name: "World of Warcraft" },
  { id: "final-fantasy-xiv", name: "Final Fantasy XIV" },
  { id: "guild-wars-2", name: "Guild Wars 2" },
  { id: "baldurs-gate-3", name: "Baldur's Gate 3" },
  { id: "pubg-battlegrounds", name: "PUBG: Battlegrounds" },
];

export function findCatalogGame(gameId: string) {
  return GAME_CATALOG.find((game) => game.id === gameId) ?? null;
}
