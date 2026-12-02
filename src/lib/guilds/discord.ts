export type DiscordInvite = {
  discordGuildId: string;
  code: string;
  inviteUrl: string;
  name: string;
  iconUrl: string | null;
};

export type DiscordInviteErrorKind =
  | "malformed"
  | "invalid"
  | "not-a-server"
  | "rate-limited"
  | "unreachable";

export class DiscordInviteError extends Error {
  kind: DiscordInviteErrorKind;

  constructor(kind: DiscordInviteErrorKind, message: string) {
    super(message);
    this.name = "DiscordInviteError";
    this.kind = kind;
  }
}

const INVITE_HOSTS = new Set([
  "discord.gg",
  "www.discord.gg",
  "discord.com",
  "www.discord.com",
  "discordapp.com",
  "www.discordapp.com",
]);

const CODE_PATTERN = /^[A-Za-z0-9-]{2,64}$/;

/**
 * Accepts a full invite URL, a bare `discord.gg/xxxx`, or just the code.
 * Returns the invite code, or null when the input is not an invite link.
 */
export function parseDiscordInviteCode(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  // Bare code, e.g. "aBcD1234".
  if (!value.includes("/") && !value.includes(".")) {
    return CODE_PATTERN.test(value) ? value : null;
  }

  let url: URL;
  try {
    url = new URL(value.includes("://") ? value : `https://${value}`);
  } catch {
    return null;
  }

  if (!INVITE_HOSTS.has(url.hostname.toLowerCase())) return null;

  const parts = url.pathname.split("/").filter(Boolean);

  // discord.com/invite/{code} and discord.gg/{code}
  if (parts[0] === "invite" && parts[1]) return parts[1];
  if (url.hostname.toLowerCase().endsWith("discord.gg") && parts[0]) {
    return parts[0];
  }

  return null;
}

type DiscordApiInvite = {
  code?: string;
  guild?: {
    id?: string;
    name?: string;
    icon?: string | null;
  } | null;
};

function iconUrlFor(
  guildId: string,
  icon: string | null | undefined,
): string | null {
  if (!icon) return null;

  const extension = icon.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/icons/${guildId}/${icon}.${extension}?size=128`;
}

/**
 * Resolves an invite through Discord's public API. Discord reflects the
 * request origin in CORS headers for this endpoint, so this runs safely from
 * the browser without proxying through our server.
 */
export async function resolveDiscordInvite(
  raw: string,
): Promise<DiscordInvite> {
  const code = parseDiscordInviteCode(raw);

  if (!code) {
    throw new DiscordInviteError(
      "malformed",
      "That does not look like a Discord invite link.",
    );
  }

  let response: Response;

  try {
    response = await fetch(
      `https://discord.com/api/v10/invites/${encodeURIComponent(code)}?with_counts=true`,
      { headers: { Accept: "application/json" } },
    );
  } catch {
    throw new DiscordInviteError(
      "unreachable",
      "Could not reach Discord. Check your connection and try again.",
    );
  }

  if (response.status === 404 || response.status === 410) {
    throw new DiscordInviteError(
      "invalid",
      "That invite is invalid or has expired.",
    );
  }

  if (response.status === 429) {
    throw new DiscordInviteError(
      "rate-limited",
      "Discord is rate limiting us. Wait a moment and try again.",
    );
  }

  if (!response.ok) {
    throw new DiscordInviteError(
      "unreachable",
      "Discord rejected the request. Please try again.",
    );
  }

  const data = (await response.json()) as DiscordApiInvite;
  const guild = data.guild;

  if (!guild?.id || !guild.name) {
    throw new DiscordInviteError(
      "not-a-server",
      "That invite points to a group chat, not a server.",
    );
  }

  // Discord returns the canonical casing/vanity for the code.
  const canonicalCode = data.code ?? code;

  return {
    discordGuildId: guild.id,
    code: canonicalCode,
    inviteUrl: `https://discord.gg/${canonicalCode}`,
    name: guild.name.slice(0, 80),
    iconUrl: iconUrlFor(guild.id, guild.icon),
  };
}
