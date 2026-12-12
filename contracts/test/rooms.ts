import { expect } from "chai";
import { createRooms, MAX_PEERS } from "../scripts/rooms";

type Msg = Record<string, unknown>;
const client = () => {
  const got: Msg[] = [];
  return { got, send: (m: Msg) => got.push(m), last: () => got[got.length - 1], of: (t: string) => got.filter((m) => m.t === t) };
};
const setup = () => {
  let time = 1000;
  const rooms = createRooms({ now: () => time, rand: () => 0.5 });
  const join = (name: string, room = "", extra: Msg = {}) => {
    const c = client();
    rooms.handle(c, { t: "join", room, name, map: "snow", ...extra });
    return c;
  };
  const open = (name = "Ann") => {
    const c = join(name);
    return { c, code: c.got[0].room as string, id: c.got[0].you as string, key: c.got[0].key as string };
  };
  return { rooms, join, open, tick: (ms: number) => (time += ms) };
};

describe("friend rooms", () => {
  it("opens a room with a code; its opener is the host and a friend gets the room's map", () => {
    const { join, open } = setup();
    const a = open();
    expect(a.code).to.match(/^[A-Z2-9]{4}$/);
    expect(a.c.got[0]).to.deep.include({ host: a.id, map: "snow" });
    const b = join("Bo", a.code.toLowerCase(), { map: "sand" });
    expect(b.got[0]).to.deep.include({ t: "joined", room: a.code, map: "snow", host: a.id, key: "", peers: [{ id: a.id, name: "Ann" }] });
    expect(a.c.last()).to.deep.equal({ t: "peer", id: b.got[0].you, name: "Bo" });
  });

  it("refuses an unknown code and a full room", () => {
    const { join, open } = setup();
    expect(join("x", "ZZZZ").got[0].t).to.equal("error");
    const { code } = open("host");
    for (let i = 1; i < MAX_PEERS; i++) join(`p${i}`, code);
    expect(join("late", code).got[0].message).to.match(/full/);
  });

  it("lets only the host start, and tells everyone at once", () => {
    const { rooms, join, open } = setup();
    const a = open();
    const b = join("b", a.code);
    rooms.handle(b, { t: "begin" });
    rooms.handle(b, { t: "sync" });
    expect([...a.c.of("go"), ...b.of("go"), ...b.of("clock")]).to.deep.equal([]);
    rooms.handle(a.c, { t: "begin" });
    expect([a.c.of("go").length, b.of("go").length]).to.deep.equal([1, 1]);
  });

  it("shares the host's clock with late joiners and with anyone who asks", () => {
    const { rooms, join, open, tick } = setup();
    const a = open();
    rooms.handle(a.c, { t: "begin" });
    tick(30_000);
    const b = join("b", a.code);
    expect(b.got[0].elapsed).to.equal(30);
    tick(5_000);
    rooms.handle(b, { t: "sync" });
    expect(b.last()).to.deep.equal({ t: "clock", elapsed: 35 });
  });

  it("keeps a dropped host's place for them, so nobody else can start meanwhile", () => {
    const { rooms, join, open, tick } = setup();
    const a = open();
    const b = join("b", a.code);
    rooms.leave(a.c);
    expect(b.of("left")).to.deep.equal([{ t: "left", id: a.id }]);
    expect(b.last()).to.deep.equal({ t: "host", id: "" });
    tick(60_000);
    rooms.sweep();
    rooms.handle(b, { t: "begin" });
    expect(b.of("go")).to.deep.equal([]);
    const again = join("Ann", a.code, { key: a.key });
    expect(again.got[0].host).to.equal(again.got[0].you);
    expect(b.last()).to.deep.equal({ t: "host", id: again.got[0].you });
    const stranger = join("c", a.code, { key: "guess" });
    expect(stranger.got[0].host).to.equal(again.got[0].you);
  });

  it("hands the place on when the host leaves on purpose, or stays away", () => {
    const { rooms, join, open, tick } = setup();
    const a = open();
    const b = join("b", a.code);
    rooms.handle(a.c, { t: "leave" });
    expect(b.last()).to.deep.equal({ t: "host", id: b.got[0].you });
    const c = join("c", a.code);
    rooms.leave(b);
    tick(90_000);
    rooms.sweep();
    expect(c.last()).to.deep.equal({ t: "host", id: c.got[0].you });
  });

  it("keeps an empty room for a reload, then forgets it", () => {
    const { rooms, join, open, tick } = setup();
    const a = open();
    rooms.leave(a.c);
    tick(60_000);
    const back = join("Ann", a.code, { key: a.key });
    expect(back.got[0].host).to.equal(back.got[0].you);
    rooms.leave(back);
    tick(91_000);
    expect(join("c", a.code).got[0].t).to.equal("error");
  });

  it("relays a hit only to its target, with the damage kept in bounds", () => {
    const { rooms, join, open } = setup();
    const a = open();
    const b = join("b", a.code);
    const c = join("c", a.code);
    const before = c.got.length;
    rooms.handle(a.c, { t: "hit", to: b.got[0].you, dmg: 99999, head: 1 });
    expect(b.last()).to.deep.equal({ t: "hit", from: a.id, dmg: 200, head: true });
    expect(c.got.length).to.equal(before);
  });

  it("passes state and deaths on under the sender's own id, dropping junk", () => {
    const { rooms, join, open } = setup();
    const a = open();
    const b = join("b", a.code);
    rooms.handle(a.c, { t: "state", p: [1, 2, 3], yaw: 1, pitch: 0, crouch: false, prone: false, dead: false, from: "forged", extra: "x" });
    expect(b.last()).to.deep.equal({ t: "state", from: a.id, p: [1, 2, 3], yaw: 1, pitch: 0, crouch: false, prone: false, dead: false });
    const n = b.got.length;
    rooms.handle(a.c, { t: "state", p: [1, Infinity, 3], yaw: 1, pitch: 0 });
    rooms.handle(a.c, { t: "nonsense" });
    expect(b.got.length).to.equal(n);
    rooms.handle(b, { t: "died", by: a.id, head: false });
    expect(a.c.last()).to.deep.equal({ t: "died", from: b.got[0].you, by: a.id, head: false });
    expect(join("c", a.code).got[0].deaths).to.deep.equal([{ from: b.got[0].you, by: a.id, head: false }]);
  });

  it("ends a round on the kill limit, the clock, or the host's word, and says so", () => {
    const { rooms, join, open, tick } = setup();
    const a = open();
    const b = join("b", a.code);
    rooms.handle(a.c, { t: "begin" });
    for (let i = 0; i < 15; i++) rooms.handle(b, { t: "died", by: a.id, head: false });
    expect(b.of("idle").length).to.equal(1);
    const c = join("c", a.code);
    expect([c.got[0].deaths, c.got[0].elapsed]).to.deep.equal([[], null]);

    rooms.handle(a.c, { t: "begin" });
    tick(600_000);
    expect(join("d", a.code).got[0].elapsed).to.equal(null);

    rooms.handle(a.c, { t: "begin" });
    rooms.handle(b, { t: "over" });
    expect(b.of("idle").length).to.equal(2);
    rooms.handle(a.c, { t: "over" });
    expect(b.of("idle").length).to.equal(3);
  });
});
