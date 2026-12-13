/**
 * Anti-farming rules for the chain server. Kill counts come from the browser, so these cannot prove a match was
 * played; they make a script spend about as long as a player would, and cap how much one address can take.
 *
 * The server never learns the game mode, so the rules hold for all of them: the fastest real end of any match is
 * well over MIN_MATCH_SEC, and nobody kills faster than one bot per MIN_SEC_PER_KILL over a whole match.
 */

/** Earliest a match can be settled, seconds after it was started. */
export const MIN_MATCH_SEC = 45;
export const MIN_SEC_PER_KILL = 3;
/** Crates sit far apart: two may be close to the spawn, then at most one more every CRATE_GAP_SEC. */
export const CRATE_GAP_SEC = 5;
const FIRST_CRATES = 2;
const HOUR_MS = 3_600_000;

/** What one IP address may do in an hour. */
export const IP_LIMITS = { matches: 12, crates: 96, kills: 300, dailies: 12, claims: 8, offers: 12 } as const;
export type LimitKind = keyof typeof IP_LIMITS;

export type MatchInfo = {
  crates: number;
  /** ms since epoch, taken when the start request arrived */
  startedAt: number;
  /** secret handed to the browser that started the match; matches saved before this have none */
  token?: string;
  /** the one address this match belongs to, once it has signed something */
  player?: string;
  /** kills of an accepted settle: a retry of it is not judged again */
  acceptedKills?: number;
  /** crate indices asked for, to pace them (memory only) */
  asked?: Set<number>;
  /** a friends room's match: how many players it was started for. A solo match has none */
  seats?: number;
  /** players and bounty rounds the match was started with: a kill map may name no others */
  slots?: number;
  rounds?: number;
  /** when the relay saw a friends round reach its kill limit (ms since epoch) */
  roundOverAt?: number;
  /** the friends' own records, by address; a solo match keeps its one player's on the match itself */
  players?: Record<string, Seat>;
};

/** What the server keeps about one player of a match. */
export type Seat = {
  acceptedKills?: number;
  asked?: Set<number>;
  /** this player's result is queued to be written (memory only) */
  settling?: boolean;
};

/** a result or crate later than this is refused: far longer than any match, pauses included */
export const MATCH_TTL_MS = 3 * HOUR_MS;
/** how long a friends round lasts on the relay's clock, and the time given to send results after it */
export const ROOM_ROUND_MS = 600_000;
export const ROOM_GRACE_MS = 60_000;

/**
 * How long a friends match's targets still have to stay sealed while someone's result is missing. Opening them drops
 * every kill map that arrives later, so no single player may hurry it: it waits for the round's own time, or for a
 * kill-limit finish the relay saw, plus a minute either way.
 */
export function roomRevealWait(match: MatchInfo, now: number): number {
  const latest = match.startedAt + ROOM_ROUND_MS + ROOM_GRACE_MS;
  const due = match.roundOverAt === undefined ? latest : Math.min(latest, match.roundOverAt + ROOM_GRACE_MS);
  return Math.max(0, due - now);
}

/** Whether a kill map (4 bits per round and player, 16 players a round) names only players and rounds of this match. */
export function bountyFits(map: bigint, slots: number, rounds: number): boolean {
  for (let rest = map, i = 0; rest !== 0n; rest >>= 4n, i += 1) {
    if (rest & 15n && (i % 16 >= slots || Math.floor(i / 16) >= rounds)) return false;
  }
  return true;
}

/** The player's place in the match, or null when it has none left for them. */
export function takeSeat(match: MatchInfo, player: string): Seat | null {
  if (!match.seats) {
    if (match.player && match.player !== player) return null;
    match.player = player;
    return match as Seat;
  }
  const players = (match.players ??= {});
  if (!players[player]) {
    if (Object.keys(players).length >= match.seats) return null;
    players[player] = {};
  }
  return players[player];
}

/** Everyone who has signed something for this match. */
export function matchPlayers(match: MatchInfo): string[] {
  if (match.seats) return Object.keys(match.players ?? {});
  return match.player ? [match.player] : [];
}

/** A room match where every seat has sent its result: nothing is left to wait for before opening the targets. */
export function everySeatSettled(match: MatchInfo): boolean {
  return !!match.seats && Object.values(match.players ?? {}).filter((s) => s.settling).length >= match.seats;
}

/**
 * Why this caller may not act on the match, or null. Match numbers count up, so anyone can name one: without the
 * secret a stranger could open another player's crates, end their match or sign it as their own.
 */
export function tokenRefusal(match: MatchInfo, token: unknown): string | null {
  return !match.token || token === match.token ? null : "this match was started by another browser";
}

/** Why this settle cannot be real yet, or null. */
export function settleRefusal(startedAt: number, kills: number, now: number): string | null {
  const need = Math.max(MIN_MATCH_SEC, kills * MIN_SEC_PER_KILL);
  const elapsed = (now - startedAt) / 1000;
  return elapsed >= need ? null : `too soon for ${kills} kills: try again in ${Math.ceil(need - elapsed)} s`;
}

/** Why this crate cannot have been reached yet, or null. Asking again for the same crate is always fine. */
export function crateRefusal(match: MatchInfo, index: number, now: number): string | null {
  const asked = (match.asked ??= new Set());
  if (asked.has(index)) return null;
  const allowed = FIRST_CRATES + Math.floor((now - match.startedAt) / 1000 / CRATE_GAP_SEC);
  return asked.size < allowed ? null : "crates opened faster than they can be reached: try again shortly";
}

/** Sliding one-hour budgets per IP. In memory: they reset on restart, which is fine for one instance. */
export function createIpLimits(now: () => number = Date.now) {
  const used = new Map<string, { at: number; n: number }[]>();
  return {
    /** Takes `n` from the budget; false (and nothing taken) when it would exceed the limit. */
    take(kind: LimitKind, ip: string, n = 1): boolean {
      const key = `${kind}/${ip}`;
      const recent = (used.get(key) ?? []).filter((e) => now() - e.at < HOUR_MS);
      if (recent.reduce((sum, e) => sum + e.n, 0) + n > IP_LIMITS[kind]) return false;
      if (used.size > 10_000) used.clear();
      used.set(key, [...recent, { at: now(), n }]);
      return true;
    },
  };
}
export type IpLimits = ReturnType<typeof createIpLimits>;

/**
 * The caller's address. Render sits behind Cloudflare, which overwrites cf-connecting-ip; the first entry of
 * x-forwarded-for can be written by the caller, so it is only the fallback for a host without that header.
 */
export function clientIp(headers: Record<string, string | string[] | undefined>, remote: string | undefined): string {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.split(",")[0].trim();
  return callerKey(one(headers["cf-connecting-ip"]) || one(headers["x-forwarded-for"]) || remote || "");
}

/** One subscriber gets a whole IPv6 /64, so its addresses share one budget. IPv4 stays as it is. */
function callerKey(address: string): string {
  if (!address.includes(":")) return address;
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(address)) return address.slice(7);
  const [head, tail] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g || "0", 16).toString(16)).join(":")}::/64`;
}

/** The matches saved on disk. Entries from before start times were kept count as starting now. */
export function parseMatches(raw: string, now: number): Map<number, MatchInfo> {
  const { matches = [] } = JSON.parse(raw) as { matches?: [number, number | MatchInfo][] };
  const out = new Map<number, MatchInfo>();
  for (const [id, saved] of matches) {
    const info = typeof saved === "number" ? { crates: saved, startedAt: now } : saved;
    if (Number.isInteger(id) && Number.isInteger(info?.crates) && Number.isFinite(info.startedAt)) out.set(id, info);
  }
  return out;
}

export function serializeMatches(matches: Map<number, MatchInfo>): string {
  // keep the newest 200: older matches are long over
  const kept = ({ asked: _, players, ...info }: MatchInfo) =>
    players
      ? { ...info, players: Object.fromEntries(Object.entries(players).map(([who, { asked: _a, settling: _s, ...seat }]) => [who, seat])) }
      : info;
  return JSON.stringify({ matches: [...matches].slice(-200).map(([id, info]) => [id, kept(info)]) });
}
