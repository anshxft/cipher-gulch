import { expect } from "chai";
import { ethers } from "ethers";
import http from "node:http";
import { AddressInfo } from "node:net";

import { ArenaDeps, createArena } from "../scripts/arena";
import { createBoundedMap, createHourCap, createRateLimit, originRefused, publicError, readsChain } from "../scripts/guard";
import { attachRelay } from "../scripts/relay";
import { clientIp, createIpLimits, IP_LIMITS, MatchInfo, parseMatches, serializeMatches, tokenRefusal } from "../scripts/limits";

const START = 1_000_000;

describe("server guards", function () {
  it("refuses a POST from a website that is not the game, and lets scripts without an origin through", function () {
    const allowed = new Set(["https://game.example"]);
    expect(originRefused("POST", "https://evil.example", allowed)).to.eq(true);
    expect(originRefused("POST", "null", allowed)).to.eq(true);
    expect(originRefused("POST", "https://game.example", allowed)).to.eq(false);
    expect(originRefused("POST", undefined, allowed)).to.eq(false);
    expect(originRefused("GET", "https://evil.example", allowed)).to.eq(false);
  });

  it("keeps only the newest jobs, so memory cannot grow for as long as the server runs", function () {
    const jobs = createBoundedMap<string, number>(2);
    jobs.set("a", 1);
    jobs.set("b", 2);
    jobs.set("a", 10); // an update is not a new job
    expect([...jobs.keys()]).to.deep.eq(["a", "b"]);
    jobs.set("c", 3);
    expect([...jobs.keys()]).to.deep.eq(["b", "c"]);
    expect(jobs.get("c")).to.eq(3);
  });

  it("limits the reads that reach the chain, never the polling of a job", function () {
    for (const path of ["/vault/0xabc", "/arena/player/0xabc", "/arena/leaderboard", "/market/player/0xabc?x=1"]) {
      expect(readsChain(path), path).to.eq(true);
    }
    for (const path of ["/health", "/crate/1/0", "/match/1/result", "/vault/daily/0xabc", "/vault/crate/k", "/arena/settle/0xabc/1", "/market/offer/0xabc"]) {
      expect(readsChain(path), path).to.eq(false);
    }
  });

  it("never puts an RPC address (and the key inside it) in an error", function () {
    const raw = new Error('could not coalesce error (requestUrl="https://sepolia.infura.io/v3/abc123secretkey", code=1)');
    expect(publicError(raw)).to.not.include("abc123secretkey");
    expect(publicError(raw)).to.not.include("infura");
    expect(publicError({ shortMessage: "insufficient funds for gas", message: "x".repeat(900) })).to.eq("insufficient funds for gas");
    expect(publicError(new Error("y".repeat(900))).length).to.be.at.most(300);
  });

  it("keeps the two things the game reads out of an error", function () {
    const buried = { shortMessage: "could not coalesce error", message: 'could not coalesce error (error={"message":"insufficient funds for gas"})' };
    expect(publicError(buried)).to.match(/insufficient funds/);
    expect(publicError({ shortMessage: "execution reverted", revert: { name: "NothingToMove" } })).to.include("NothingToMove");
  });

  it("caps an action for everyone together, and frees it after an hour", function () {
    let time = 0;
    const cap = createHourCap(2, () => time);
    expect([cap(), cap(), cap()]).to.deep.eq([true, true, false]);
    time = 3_600_000;
    expect(cap()).to.eq(true);
  });

  it("limits each caller per minute without touching the others", function () {
    let time = 0;
    const limited = createRateLimit(2, () => time);
    expect([limited("a"), limited("a"), limited("a"), limited("b")]).to.deep.eq([false, false, true, false]);
    time = 60_000;
    expect(limited("a")).to.eq(false);
  });

  it("counts one IPv6 network as one caller", function () {
    const ip = (v: string) => clientIp({ "cf-connecting-ip": v }, undefined);
    expect(ip("2001:db8:1:2:aaaa::1")).to.eq(ip("2001:db8:1:2:bbbb:cccc:dddd:2"));
    expect(ip("2001:db8:1:2::1")).to.eq(ip("2001:0db8:0001:0002:0:0:0:9"));
    expect(ip("2001:db8:1:3::1")).to.not.eq(ip("2001:db8:1:2::1"));
    expect(ip("::ffff:1.2.3.4")).to.eq("1.2.3.4");
    expect(ip("1.2.3.4")).to.eq("1.2.3.4");
  });

  it("has an hourly budget for the actions that had none", function () {
    const limits = createIpLimits();
    for (const kind of ["dailies", "claims", "offers"] as const) {
      for (let i = 0; i < IP_LIMITS[kind]; i++) expect(limits.take(kind, "a")).to.eq(true);
      expect(limits.take(kind, "a")).to.eq(false);
    }
  });
});

describe("match ownership", function () {
  const coder = ethers.AbiCoder.defaultAbiCoder();

  it("asks for the match's secret, and lets matches from before it pass", function () {
    expect(tokenRefusal({ crates: 1, startedAt: START, token: "s3cret" }, "s3cret")).to.eq(null);
    expect(tokenRefusal({ crates: 1, startedAt: START, token: "s3cret" }, "guess")).to.not.eq(null);
    expect(tokenRefusal({ crates: 1, startedAt: START, token: "s3cret" }, undefined)).to.not.eq(null);
    expect(tokenRefusal({ crates: 1, startedAt: START }, undefined)).to.eq(null);
  });

  it("keeps the secret across a restart", function () {
    const saved = new Map([[1, { crates: 12, startedAt: START, token: "s3cret" }]]);
    expect(parseMatches(serializeMatches(saved), START).get(1)?.token).to.eq("s3cret");
  });

  it("does not let a stranger take over a match by guessing its number", async function () {
    const stranger = ethers.Wallet.createRandom();
    const sent: string[] = [];
    const matches = new Map<number, MatchInfo>([[7, { crates: 12, startedAt: START, token: "s3cret" }]]);
    let body: Record<string, unknown> = {};
    const route = createArena({
      arena: {
        ACTION_SETTLE: async () => ethers.id("settle"),
        ACTION_CRATE: async () => ethers.id("crate"),
        actionDigest: async (_a: string, _p: string, params: string) => params,
        settleMatch: async () => (sent.push("settle"), { hash: "0x1", wait: async () => ({ logs: [] }) }),
        openCrate: async () => (sent.push("crate"), { hash: "0x2", wait: async () => ({ logs: [] }) }),
        openedCrates: async () => 0n,
      } as unknown as ArenaDeps["arena"],
      matches,
      saveMatches: () => undefined,
      ip: "stranger",
      limits: createIpLimits(),
      now: () => START + 600_000,
      serial: (fn) => fn(),
      publicDecrypt: async () => ({ abiEncodedClearValues: "0x", decryptionProof: "0x" }),
      readBody: async () => body,
      intIn: (v) => Number(v),
      address: (v) => String(v),
      signature: (v) => String(v),
      deadline: () => 0,
      errorText: (e) => String(e),
      onBountySettled: () => undefined,
    });
    const sign = (types: string[], values: unknown[]) => stranger.signMessage(ethers.getBytes(ethers.keccak256(coder.encode(types, values))));

    const settle = { player: stranger.address, matchId: 7, kills: 0, headshots: 0, bountyKills: "0" };
    body = { ...settle, signature: await sign(["uint256", "uint8", "uint8", "uint256"], [7, 0, 0, 0]) };
    expect((await route("POST", ["arena", "settle"])).code).to.eq(403);
    body = { player: stranger.address, matchId: 7, index: 0, signature: await sign(["uint256", "uint256"], [7, 0]) };
    expect((await route("POST", ["arena", "crate"])).code).to.eq(403);

    expect(sent).to.deep.eq([]);
    expect(matches.get(7)?.player).to.eq(undefined);

    body = { ...settle, token: "s3cret", signature: await sign(["uint256", "uint8", "uint8", "uint256"], [7, 0, 0, 0]) };
    expect((await route("POST", ["arena", "settle"])).code).to.eq(200);
    expect(matches.get(7)?.player).to.eq(stranger.address);
  });
});

describe("friend rooms: code guessing", function () {
  it("shuts out a caller who keeps trying room codes", async function () {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const WebSocket = require("ws");
    const origin = "https://game.example";
    const server = http.createServer();
    attachRelay(server, new Set([origin]));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/play`;

    const guesser = new WebSocket(url, { origin });
    await new Promise((done) => guesser.on("open", done));
    let answers = 0;
    guesser.on("message", () => (answers += 1));
    const closed = new Promise((done) => guesser.on("close", done));
    for (let i = 0; i < 60; i++) guesser.send(JSON.stringify({ t: "join", room: "ZZZZ" }));
    await closed;
    expect(answers).to.be.at.most(21);

    const again = new WebSocket(url, { origin });
    const outcome = await new Promise((done) => {
      again.on("open", () => done("open"));
      again.on("error", () => done("refused"));
    });
    expect(outcome).to.eq("refused");
    server.close();
  });

  it("does not answer a caller's pings, so a ping flood cannot pile replies up in memory", async function () {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const WebSocket = require("ws");
    const origin = "https://game.example";
    const server = http.createServer();
    attachRelay(server, new Set([origin]));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const client = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}/play`, { origin });
    await new Promise((done) => client.on("open", done));
    let pongs = 0;
    client.on("pong", () => (pongs += 1));
    for (let i = 0; i < 20; i++) client.ping();
    await new Promise((done) => setTimeout(done, 300));
    expect(pongs).to.eq(0);
    client.close();
    server.close();
  });
});
