/** The WebSocket door to the friend rooms, on the chain server's port at /play. It never touches the operator key. */
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";

import { createRateLimit } from "./guard";
import { clientIp } from "./limits";
import { createRooms } from "./rooms";

type Socket = {
  send: (data: string) => void;
  close: () => void;
  terminate: () => void;
  ping: () => void;
  readyState: number;
  on: (event: string, cb: (arg?: unknown) => void) => void;
};
type SocketServer = { handleUpgrade: (req: IncomingMessage, socket: Duplex, head: Buffer, cb: (ws: Socket) => void) => void };
// ws comes without types here; only these few calls are used
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { WebSocketServer } = require("ws") as { WebSocketServer: new (options: object) => SocketServer };

const MAX_MESSAGE_BYTES = 512;
const MAX_SOCKETS = 120;
const MAX_PER_IP = 8;
/** 15 state messages a second is normal; far past that is a flood */
const MAX_PER_SECOND = 90;
const PING_MS = 25_000;
const SWEEP_MS = 5_000;
/** refused joins a caller may make in a minute before being shut out for one: room codes are short enough to guess */
const MAX_REFUSALS_PER_MIN = 20;
const SHUT_OUT_MS = 60_000;

export function attachRelay(server: Server, allowedOrigins: Set<string>, onKillLimit?: (matchId: string, token: string) => void): void {
  // no automatic pongs: a caller flooding pings it never reads would fill the server's memory (browsers send none)
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES, autoPong: false });
  const rooms = createRooms({ onKillLimit });
  setInterval(rooms.sweep, SWEEP_MS).unref();
  const perIp = new Map<string, number>();
  let sockets = 0;
  const refusals = createRateLimit(MAX_REFUSALS_PER_MIN);
  const shutOut = new Map<string, number>();
  const isShutOut = (ip: string) => (shutOut.get(ip) ?? 0) > Date.now();

  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const ip = clientIp(req.headers, req.socket.remoteAddress);
    const here = perIp.get(ip) ?? 0;
    const path = (req.url ?? "").split("?")[0];
    if (path !== "/play" || !allowedOrigins.has(req.headers.origin ?? "") || sockets >= MAX_SOCKETS || here >= MAX_PER_IP || isShutOut(ip)) {
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      sockets += 1;
      perIp.set(ip, here + 1);
      let alive = true;
      let second = 0;
      let count = 0;
      const client = {
        send: (msg: Record<string, unknown>) => {
          if (ws.readyState === 1) ws.send(JSON.stringify(msg));
          if (msg.t === "error" && refusals(ip)) {
            shutOut.set(ip, Date.now() + SHUT_OUT_MS);
            ws.close();
          }
        },
      };
      const ping = setInterval(() => {
        if (!alive) return ws.terminate();
        alive = false;
        ws.ping();
      }, PING_MS);
      ws.on("pong", () => {
        alive = true;
      });
      ws.on("message", (data) => {
        const now = Math.floor(Date.now() / 1000);
        if (now !== second) {
          second = now;
          count = 0;
        }
        if (++count > MAX_PER_SECOND || isShutOut(ip)) return ws.close();
        try {
          rooms.handle(client, JSON.parse(String(data)));
        } catch {
          // not JSON: ignore it
        }
      });
      ws.on("error", () => ws.terminate());
      ws.on("close", () => {
        clearInterval(ping);
        rooms.leave(client);
        sockets -= 1;
        const left = (perIp.get(ip) ?? 1) - 1;
        if (left > 0) perIp.set(ip, left);
        else perIp.delete(ip);
      });
    });
  });
}
