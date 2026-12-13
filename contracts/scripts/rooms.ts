/**
 * Friend rooms: who is in which room and what gets passed to whom. No chain, nothing kept on disk.
 * Whoever opens a room is its host, and only the host starts the match. A host whose page is only reloading keeps the
 * place for a while; one who leaves on purpose, or stays away, hands it to the next player.
 * A relay cannot check a hit, so it takes no part in the chain: it only hands the others the number of the match the
 * host's browser started with the chain server, so that all of them play that one match.
 */
import { randomUUID } from "node:crypto";

export const MAX_PEERS = 4;
const MAX_ROOMS = 50;
const MAX_DAMAGE = 200;
const NAME_LEN = 16;
/** a finished match frees the clock and forgets its deaths, so the same room can play again */
const ROUND_SEC = 600;
/** the friends mode's kill limit (src/game/lobbyConfig.ts) */
const KILL_LIMIT = 15;
/** deaths kept for late joiners; a round ends at 15 kills, so this is plenty */
const MAX_DEATHS = 100;
/** an empty room waits this long, so players reloading the page find it again */
const EMPTY_MS = 90_000;
/** how long a dropped host's place waits for them: a reload of the whole town takes a while on a slow phone */
const HOST_GRACE_MS = 90_000;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const MAPS = ["sand", "snow"];

export type Client = { send: (msg: Record<string, unknown>) => void };
type Death = { from: string; by: string; head: boolean };
type Room = {
  code: string;
  map: string;
  /** proves who opened the room, so the host is the host again after a reload */
  key: string;
  host: string;
  /** set while the host's place is waiting for them to come back */
  awaySince: number;
  emptyAt: number;
  startedAt: number | null;
  deaths: Death[];
  /** this round's on-chain match as the host's browser announced it, for whoever joins late */
  chain: ChainMatch | null;
  peers: Map<string, { client: Client; name: string }>;
};
type Seat = { room: Room; id: string };
/** an empty matchId means this round is practice */
type ChainMatch = { matchId: string; token: string; roster: string[] };
/** what someone outside the roster gets: enough to know they are not in it, nothing that acts on the match */
const withoutToken = (match: ChainMatch): ChainMatch => ({ ...match, token: "" });

/** The host's announcement, rebuilt field by field; null when anything about it is off. */
function chainMatch(msg: Record<string, unknown>): ChainMatch | null {
  const { matchId, token, roster } = msg;
  if (matchId === "") return { matchId: "", token: "", roster: [] };
  if (typeof matchId !== "string" || !/^\d{1,9}$/.test(matchId)) return null;
  if (typeof token !== "string" || !/^[0-9a-f]{32}$/.test(token)) return null;
  if (!Array.isArray(roster) || roster.length < 2 || roster.length > MAX_PEERS) return null;
  if (!roster.every((id): id is string => typeof id === "string" && /^net-\d{1,9}$/.test(id))) return null;
  return { matchId, token, roster: [...roster] };
}

const num = (v: unknown, limit: number) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= limit ? v : null);

export function createRooms({
  now = Date.now,
  rand = Math.random,
  onKillLimit,
}: {
  now?: () => number;
  rand?: () => number;
  /** a round's on-chain match, when the deaths the victims reported reach the kill limit */
  onKillLimit?: (matchId: string, token: string) => void;
} = {}) {
  const rooms = new Map<string, Room>();
  const seats = new Map<Client, Seat>();
  let nextId = 0;

  const all = (room: Room, msg: Record<string, unknown>) => {
    for (const p of room.peers.values()) p.client.send(msg);
  };
  const others = (seat: Seat, msg: Record<string, unknown>) => {
    for (const [id, p] of seat.room.peers) if (id !== seat.id) p.client.send(msg);
  };
  const endRound = (room: Room) => {
    if (room.startedAt === null) return;
    room.startedAt = null;
    room.deaths = [];
    room.chain = null;
    all(room, { t: "idle" });
  };
  const elapsed = (room: Room) => {
    if (room.startedAt !== null && now() - room.startedAt >= ROUND_SEC * 1000) endRound(room);
    return room.startedAt === null ? null : Math.floor((now() - room.startedAt) / 1000);
  };
  const forgetEmpty = () => {
    for (const [code, room] of rooms) if (room.peers.size === 0 && now() - room.emptyAt >= EMPTY_MS) rooms.delete(code);
  };

  const newCode = () => {
    for (let tries = 0; ; tries++) {
      let code = "";
      for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(rand() * LETTERS.length)];
      if (tries > 20) code = code.slice(0, 3) + LETTERS[tries % LETTERS.length];
      if (!rooms.has(code)) return code;
    }
  };

  const passOn = (room: Room) => {
    room.awaySince = 0;
    room.host = room.peers.keys().next().value as string;
    all(room, { t: "host", id: room.host });
  };

  /** Called now and then: a host who has been gone too long loses the place. */
  const sweep = () => {
    for (const room of rooms.values()) if (room.awaySince && room.peers.size > 0 && now() - room.awaySince >= HOST_GRACE_MS) passOn(room);
  };

  const leave = (client: Client, onPurpose = false) => {
    const seat = seats.get(client);
    if (!seat) return;
    seats.delete(client);
    const { room, id } = seat;
    room.peers.delete(id);
    if (room.peers.size === 0) {
      room.emptyAt = now();
      room.startedAt = null;
      room.deaths = [];
      room.chain = null;
      return;
    }
    all(room, { t: "left", id });
    if (room.host !== id) return;
    if (onPurpose) return passOn(room);
    room.host = "";
    room.awaySince = now();
    all(room, { t: "host", id: "" });
  };

  const join = (client: Client, msg: Record<string, unknown>) => {
    const refuse = (message: string) => client.send({ t: "error", message });
    leave(client, true);
    forgetEmpty();
    const name = (typeof msg.name === "string" ? msg.name : "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, NAME_LEN) || "Player";
    const wanted = typeof msg.room === "string" ? msg.room.trim().toUpperCase().slice(0, 4) : "";
    let room = wanted ? rooms.get(wanted) : undefined;
    if (wanted && !room) return refuse("No room has that code");
    if (!room) {
      if (rooms.size >= MAX_ROOMS) return refuse("Every room is busy, try again shortly");
      const map = typeof msg.map === "string" && MAPS.includes(msg.map) ? msg.map : "snow";
      room = { code: newCode(), map, key: randomUUID(), host: "", awaySince: 0, emptyAt: 0, startedAt: null, deaths: [], chain: null, peers: new Map() };
      rooms.set(room.code, room);
    }
    if (room.peers.size >= MAX_PEERS) return refuse("That room is full");
    const id = `net-${++nextId}`;
    // the opener, the first one back into an empty room, or the returning host takes the host's place
    const opener = !wanted || msg.key === room.key;
    const takes = opener || room.peers.size === 0;
    const returning = takes && room.peers.size > 0;
    if (takes) {
      room.host = id;
      room.awaySince = 0;
    }
    // before the newcomer is in: a round that has just timed out is closed for the others only
    const since = elapsed(room);
    const peers = [...room.peers].map(([peerId, p]) => ({ id: peerId, name: p.name }));
    room.peers.set(id, { client, name });
    const seat = { room, id };
    seats.set(client, seat);
    client.send({ t: "joined", room: room.code, map: room.map, you: id, host: room.host, key: opener ? room.key : "", peers, elapsed: since, deaths: room.deaths, ...(room.chain ? { chain: withoutToken(room.chain) } : {}) });
    others(seat, { t: "peer", id, name });
    if (returning) others(seat, { t: "host", id });
  };

  const handle = (client: Client, raw: unknown) => {
    if (!raw || typeof raw !== "object") return;
    const msg = raw as Record<string, unknown>;
    if (msg.t === "join") return join(client, msg);
    const seat = seats.get(client);
    if (!seat) return;
    const from = seat.id;
    const hosting = seat.room.host === from;
    // every message is rebuilt field by field: nothing a client adds is passed on
    if (msg.t === "leave") {
      leave(client, true);
    } else if (msg.t === "begin") {
      if (!hosting || elapsed(seat.room) !== null) return;
      seat.room.startedAt = now();
      seat.room.deaths = [];
      seat.room.chain = null;
      all(seat.room, { t: "go" });
    } else if (msg.t === "chain") {
      const match = hosting && elapsed(seat.room) !== null && !seat.room.chain ? chainMatch(msg) : null;
      if (!match) return;
      // "practice" is only for those here now: it must not stop a returning host from announcing a real match
      if (match.matchId) seat.room.chain = match;
      for (const [id, p] of seat.room.peers) {
        if (id !== from) p.client.send({ t: "chain", ...(match.roster.includes(id) ? match : withoutToken(match)) });
      }
    } else if (msg.t === "sync") {
      const since = elapsed(seat.room);
      if (since !== null) client.send({ t: "clock", elapsed: since });
    } else if (msg.t === "over") {
      if (hosting) endRound(seat.room);
    } else if (msg.t === "state") {
      const p = Array.isArray(msg.p) && msg.p.length === 3 ? msg.p.map((v) => num(v, 500)) : null;
      const yaw = num(msg.yaw, 1e5);
      const pitch = num(msg.pitch, 10);
      if (!p || p.includes(null) || yaw === null || pitch === null) return;
      others(seat, { t: "state", from, p, yaw, pitch, crouch: !!msg.crouch, prone: !!msg.prone, dead: !!msg.dead });
    } else if (msg.t === "shot") {
      others(seat, { t: "shot", from });
    } else if (msg.t === "hit") {
      const dmg = num(msg.dmg, 1e6);
      const target = typeof msg.to === "string" ? seat.room.peers.get(msg.to) : undefined;
      if (dmg === null || dmg <= 0 || !target || msg.to === from) return;
      target.client.send({ t: "hit", from, dmg: Math.min(MAX_DAMAGE, Math.round(dmg)), head: !!msg.head });
    } else if (msg.t === "died") {
      if (typeof msg.by !== "string" || !seat.room.peers.has(msg.by)) return;
      const death = { from, by: msg.by, head: !!msg.head };
      if (seat.room.deaths.length < MAX_DEATHS) seat.room.deaths.push(death);
      others(seat, { t: "died", ...death });
      const kills = seat.room.deaths.filter((d) => d.by === death.by && d.from !== d.by).length;
      if (kills >= KILL_LIMIT) {
        const chain = seat.room.chain;
        endRound(seat.room);
        if (chain) onKillLimit?.(chain.matchId, chain.token);
      }
    }
  };

  return { handle, leave, sweep };
}
