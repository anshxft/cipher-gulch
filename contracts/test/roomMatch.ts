/** Friends rooms on-chain: one match, a seat per player, targets opened only after everyone has signed their kills. */
import { expect } from "chai";
import { ethers } from "hardhat";

import { ArenaDeps, createArena, payBounty } from "../scripts/arena";
import { createEndGate } from "../scripts/endGate";
import { bountyFits, createIpLimits, everySeatSettled, MatchInfo, parseMatches, roomRevealWait, serializeMatches, takeSeat } from "../scripts/limits";
import { createRooms } from "../scripts/rooms";

const START = 1_000_000;
const coder = ethers.AbiCoder.defaultAbiCoder();

describe("room match seats", function () {
  const room = (): MatchInfo => ({ crates: 12, startedAt: START, seats: 2 });

  it("gives each friend their own seat and nobody a third", function () {
    const match = room();
    const a = takeSeat(match, "0xa");
    const b = takeSeat(match, "0xb");
    expect(a).to.not.eq(null);
    expect(b).to.not.eq(null);
    expect(a).to.not.eq(b);
    expect(takeSeat(match, "0xc")).to.eq(null);
    expect(takeSeat(match, "0xa")).to.eq(a);
  });

  it("keeps a solo match to its one player, on the match itself", function () {
    const match: MatchInfo = { crates: 12, startedAt: START };
    expect(takeSeat(match, "0xa")).to.eq(match);
    expect(takeSeat(match, "0xb")).to.eq(null);
  });

  it("is settled only once every seat has sent its result", function () {
    const match = room();
    takeSeat(match, "0xa")!.settling = true;
    expect(everySeatSettled(match)).to.eq(false);
    takeSeat(match, "0xb")!.settling = true;
    expect(everySeatSettled(match)).to.eq(true);
    expect(everySeatSettled({ crates: 1, startedAt: START })).to.eq(false);
  });

  it("survives a restart with its seats", function () {
    const match = room();
    takeSeat(match, "0xa")!.acceptedKills = 3;
    const back = parseMatches(serializeMatches(new Map([[7, match]])), START).get(7)!;
    expect(back.seats).to.eq(2);
    expect(back.players?.["0xa"].acceptedKills).to.eq(3);
  });
});

describe("room match end", function () {
  const gate = (ready: () => boolean) => {
    const ran: number[] = [];
    const jobs = new Map<string, { status: "pending" | "done" | "error" }>();
    const start = createEndGate({ jobs, ready, run: (id) => void ran.push(id), waitMs: 20 });
    return { ran, start };
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("runs at once when nothing is left to wait for, and only once", function () {
    const g = gate(() => true);
    g.start(1);
    g.start(1);
    expect(g.ran).to.deep.eq([1]);
  });

  it("waits for the others, and runs as soon as they are in", function () {
    let all = false;
    const g = gate(() => all);
    expect(g.start(2).status).to.eq("pending");
    expect(g.ran).to.deep.eq([]);
    all = true;
    g.start(2);
    expect(g.ran).to.deep.eq([2]);
  });

  it("does not wait for ever on a friend who has gone", async function () {
    const g = gate(() => false);
    g.start(3);
    g.start(3);
    await sleep(60);
    expect(g.ran).to.deep.eq([3]);
  });
});

describe("room match on the arena route", function () {
  function server(matchId: number) {
    const sent: string[] = [];
    const ended: number[] = [];
    const arena = {
      ACTION_SETTLE: async () => ethers.id("settle"),
      actionDigest: async (_action: string, _player: string, params: string) => ethers.keccak256(params),
      settleMatch: async (who: string) => {
        sent.push(who);
        return { hash: "0x1", wait: async () => undefined };
      },
      openedCrates: async () => 0n,
    };
    const matches = new Map<number, MatchInfo>([[matchId, { crates: 12, startedAt: START, seats: 2, token: "t" }]]);
    let body: Record<string, unknown> = {};
    const route = createArena({
      arena: arena as unknown as ArenaDeps["arena"],
      matches,
      saveMatches: () => undefined,
      ip: "3.3.3.3",
      limits: createIpLimits(() => START),
      now: () => START + 300_000,
      serial: (fn) => fn(),
      publicDecrypt: async () => ({ abiEncodedClearValues: "0x", decryptionProof: "0x" }),
      readBody: async () => body,
      intIn: (v) => Number(v),
      address: (v) => String(v),
      signature: (v) => String(v),
      deadline: (v) => Number(v),
      errorText: String,
      onBountySettled: (id) => ended.push(id),
    });
    const settle = async (player: ReturnType<typeof ethers.Wallet.createRandom>) => {
      const params = coder.encode(["uint256", "uint8", "uint8", "uint256"], [matchId, 0, 0, "0"]);
      const signature = await player.signMessage(ethers.getBytes(ethers.keccak256(ethers.keccak256(params))));
      body = { player: player.address, matchId, kills: 0, headshots: 0, bountyKills: "0", signature, token: "t" };
      return route("POST", ["arena", "settle"]);
    };
    return { sent, ended, settle };
  }

  it("settles both friends on one match and asks for the reveal once both are in", async function () {
    const s = server(9101);
    const [ann, bo, eve] = [ethers.Wallet.createRandom(), ethers.Wallet.createRandom(), ethers.Wallet.createRandom()];
    expect((await s.settle(ann)).code).to.eq(200);
    expect(s.ended).to.deep.eq([]);
    expect((await s.settle(bo)).code).to.eq(200);
    expect(s.ended).to.deep.eq([9101]);
    expect((await s.settle(eve)).code).to.eq(403);
    expect(s.sent).to.deep.eq([ann.address, bo.address]);
  });

  it("pays every friend with a waiting bounty", async function () {
    const paid: string[] = [];
    const arena = {
      pendingBounty: async (who: string) => (who === "0xc" ? 0n : 5n),
      payBounty: async (who: string) => {
        paid.push(who);
        return { hash: "0x9", wait: async () => undefined };
      },
    } as unknown as ArenaDeps["arena"];
    const matches = new Map<number, MatchInfo>([[1, { crates: 12, startedAt: START, seats: 3, players: { "0xa": {}, "0xb": {}, "0xc": {} } }]]);
    expect(await payBounty(arena, (fn) => fn(), matches, 1)).to.eq("0x9");
    expect(paid).to.deep.eq(["0xa", "0xb"]);
  });
});

describe("room match hand-out", function () {
  type Msg = Record<string, unknown>;
  const client = () => {
    const got: Msg[] = [];
    return { got, send: (m: Msg) => got.push(m), of: (t: string) => got.filter((m) => m.t === t) };
  };
  const setup = () => {
    const rooms = createRooms({ rand: () => 0.5 });
    const host = client();
    rooms.handle(host, { t: "join", room: "", name: "Ann", map: "snow" });
    const code = host.got[0].room as string;
    const guest = client();
    rooms.handle(guest, { t: "join", room: code, name: "Bo" });
    const chain = { t: "chain", matchId: "12", token: "a".repeat(32), roster: [host.got[0].you, guest.got[0].you] };
    return { rooms, host, guest, code, chain };
  };

  it("passes the host's match to the players, and keeps its token from whoever joins later", function () {
    const { rooms, host, guest, code, chain } = setup();
    rooms.handle(host, { t: "begin" });
    rooms.handle(host, { ...chain, extra: "dropped" });
    expect(guest.of("chain")).to.deep.eq([chain]);
    const late = client();
    rooms.handle(late, { t: "join", room: code, name: "Cy" });
    expect(late.got[0].chain).to.deep.eq({ matchId: "12", token: "", roster: chain.roster });
  });

  it("keeps the token from someone who joined before the announcement but is not playing", function () {
    const { rooms, host, guest, code, chain } = setup();
    rooms.handle(host, { t: "begin" });
    const late = client();
    rooms.handle(late, { t: "join", room: code, name: "Cy" });
    rooms.handle(host, chain);
    expect(guest.of("chain")).to.deep.eq([chain]);
    expect(late.of("chain")).to.deep.eq([{ ...chain, token: "" }]);
  });

  it("takes it only from the host, once, during a round, and well formed", function () {
    const { rooms, host, guest, chain } = setup();
    rooms.handle(host, chain); // no round yet
    rooms.handle(host, { t: "begin" });
    rooms.handle(guest, chain);
    rooms.handle(host, { ...chain, token: "nope" });
    rooms.handle(host, { ...chain, matchId: "1e9" });
    rooms.handle(host, { ...chain, roster: ["player"] });
    expect(guest.of("chain")).to.deep.eq([]);
    expect(host.of("chain")).to.deep.eq([]);
    rooms.handle(host, chain);
    rooms.handle(host, { ...chain, matchId: "13" });
    expect(guest.of("chain")).to.have.length(1);
  });

  it("can say the round is practice, and forgets the match when the round ends", function () {
    const { rooms, host, guest, code, chain } = setup();
    rooms.handle(host, { t: "begin" });
    rooms.handle(host, { t: "chain", matchId: "", token: "", roster: [] });
    expect(guest.of("chain")).to.have.length(1);
    rooms.handle(host, { t: "over" });
    rooms.handle(host, { t: "begin" });
    rooms.handle(host, chain);
    rooms.handle(host, { t: "over" });
    const late = client();
    rooms.handle(late, { t: "join", room: code, name: "Cy" });
    expect(late.got[0]).to.not.have.property("chain");
  });
});

describe("one player cannot open a friends match's targets early", function () {
  const match = (over?: number): MatchInfo => ({ crates: 12, startedAt: START, seats: 2, roundOverAt: over });
  const MIN = 60_000;

  it("waits out the whole round when a player has not sent a result, however early the request", function () {
    expect(roomRevealWait(match(), START + 45_000)).to.eq(11 * MIN - 45_000);
  });

  it("waits one more minute after the relay has seen the round end", function () {
    expect(roomRevealWait(match(START + 2 * MIN), START + 2 * MIN)).to.eq(MIN);
  });

  it("opens an abandoned room's targets once the round's time is over, never later", function () {
    expect(roomRevealWait(match(), START + 30 * MIN)).to.eq(0);
    expect(roomRevealWait(match(START + 20 * MIN), START + 20 * MIN)).to.eq(0);
  });

  it("says when it will open, and opens sooner once the round is known to be over", async function () {
    let wait = 10_000;
    const ran: number[] = [];
    const jobs = new Map<string, { status: "pending" | "done" | "error"; opensAt?: number }>();
    const gate = createEndGate({ jobs, ready: () => false, run: (id) => void ran.push(id), waitMs: () => wait });
    const before = Date.now();
    expect(gate(5).opensAt).to.be.at.least(before + 9_000);
    gate(5);
    wait = 5;
    gate.hurry(5);
    gate.hurry(6); // nothing is waiting there: nothing happens
    await new Promise((r) => setTimeout(r, 40));
    expect(ran).to.deep.eq([5]);
  });

  it("is told of a kill-limit finish by the relay, with the match's secret, and never by the host's word", function () {
    const ended: [string, string][] = [];
    const rooms = createRooms({ now: () => START, onKillLimit: (id, token) => void ended.push([id, token]) });
    const got: Record<string, unknown>[] = [];
    const player = () => ({ send: (m: Record<string, unknown>) => void got.push(m) });
    const [host, friend] = [player(), player()];
    rooms.handle(host, { t: "join", name: "a" });
    const room = String(got.find((m) => m.t === "joined")!.room);
    rooms.handle(friend, { t: "join", name: "b", room });
    const ids = got.filter((m) => m.t === "joined").map((m) => String(m.you));
    const chain = { t: "chain", matchId: "41", token: "ab".repeat(16), roster: ids };
    rooms.handle(host, { t: "begin" });
    rooms.handle(host, chain);
    rooms.handle(host, { t: "over" });
    expect(ended).to.deep.eq([]);
    rooms.handle(host, { t: "begin" });
    rooms.handle(host, chain);
    for (let i = 0; i < 15; i++) rooms.handle(friend, { t: "died", by: ids[0] });
    expect(ended).to.deep.eq([["41", "ab".repeat(16)]]);
  });

  it("takes a kill map only for players and rounds the match has", function () {
    const at = (round: number, player: number) => 1n << BigInt((round * 16 + player) * 4);
    expect(bountyFits(at(0, 1) + at(2, 3), 4, 3)).to.eq(true);
    expect(bountyFits(at(0, 4), 4, 3)).to.eq(false);
    expect(bountyFits(at(3, 0), 4, 3)).to.eq(false);
    expect(bountyFits(0n, 2, 0)).to.eq(true);
  });
});

describe("results that do not belong to the match", function () {
  const route = (info: Partial<MatchInfo>, body: Record<string, unknown>, now: number) =>
    createArena({
      arena: { ACTION_SETTLE: async () => ethers.id("settle") } as unknown as ArenaDeps["arena"],
      matches: new Map<number, MatchInfo>([[1, { crates: 12, startedAt: START, token: "t", slots: 4, rounds: 3, ...info }]]),
      saveMatches: () => undefined,
      ip: "4.4.4.4",
      limits: createIpLimits(() => now),
      now: () => now,
      serial: (fn) => fn(),
      publicDecrypt: async () => ({ abiEncodedClearValues: "0x", decryptionProof: "0x" }),
      readBody: async () => ({ player: "0xa", matchId: 1, kills: 2, headshots: 0, bountyKills: "0", signature: "s", token: "t", ...body }),
      intIn: (v) => Number(v),
      address: (v) => String(v),
      signature: (v) => String(v),
      deadline: (v) => Number(v),
      errorText: String,
      onBountySettled: () => undefined,
    })("POST", ["arena", "settle"]);

  it("refuses a kill on a player the match does not have", async function () {
    const reply = await route({}, { bountyKills: String(1n << 16n) }, START + 300_000);
    expect(reply).to.deep.eq({ code: 400, body: { error: "bountyKills names a player or round this match does not have" } });
  });

  it("refuses a result, or a crate, for a match that has expired", async function () {
    const reply = await route({}, {}, START + 4 * 3_600_000);
    expect(reply).to.deep.eq({ code: 410, body: { error: "this match has expired" } });
  });
});
