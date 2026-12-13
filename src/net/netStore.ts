import { useSyncExternalStore } from 'react'
import { api, CHAIN_API } from '../chain/api'
import { waitForServer } from '../chain/connect'
import { roomAnnounced, roomReset, toast, type RoomMatch } from '../chain/chainStore'
import { addPlayer, dropIdlePlayer, matchKill, setTimeLeft } from '../game/matchStore'
import { MAP } from '../map/theme'
import { inviteLink, relayUrl } from './relayUrl'

/**
 * The friends room: one WebSocket to the chain server's relay. Locally you are always 'player'; the room's ids are
 * translated here, at the edge. The relay cannot check hits; on-chain it only passes on which match the host started.
 *
 * Whoever opens a room is its host and alone can start the match. The room is remembered for this tab, so a reload
 * (another map, "back to room" after a match) comes back to it.
 */
export type PeerState = { p: [number, number, number]; yaw: number; pitch: number; crouch: boolean; prone: boolean; dead: boolean; at: number }
export type Peer = { id: string; name: string }
export type Net = {
  status: 'idle' | 'connecting' | 'joined' | 'error'
  message: string
  room: string
  you: string
  host: string
  peers: Peer[]
  /** the host has started and the match is still on */
  running: boolean
}
export type NetEvent = { t: 'hit'; from: string; dmg: number; head: boolean } | { t: 'shot'; from: string }

type Death = { from: string; by: string; head: boolean }
type ServerMsg =
  | { t: 'joined'; room: string; map: string; you: string; host: string; key: string; peers: Peer[]; elapsed: number | null; deaths: Death[]; chain?: RoomMatch }
  | ({ t: 'chain' } & RoomMatch)
  | { t: 'host'; id: string }
  | { t: 'go' }
  | { t: 'idle' }
  | ({ t: 'peer' } & Peer)
  | { t: 'left'; id: string }
  | { t: 'error'; message: string }
  | { t: 'clock'; elapsed: number }
  | ({ t: 'state'; from: string } & Omit<PeerState, 'at'>)
  | ({ t: 'died' } & Death)
  | NetEvent

const IDLE: Net = { status: 'idle', message: '', room: '', you: '', host: '', peers: [], running: false }
const SAVED = 'dd-room'

type Saved = { room: string; key: string }
/** The room this tab was last in, if it has not been left on purpose. */
export function savedRoom(): Saved | null {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(SAVED) ?? 'null') as Saved | null
    return v && typeof v.room === 'string' ? v : null
  } catch {
    return null
  }
}
function remember(value: Saved | null): void {
  try {
    if (value) window.sessionStorage.setItem(SAVED, JSON.stringify(value))
    else window.sessionStorage.removeItem(SAVED)
  } catch {
    // storage blocked: a reload will ask for the code again
  }
}
let net: Net = IDLE
let socket: WebSocket | null = null
let duration = 0
/** bumped by every join and leave, so a slow connect that was abandoned does nothing */
let attempt = 0
const listeners = new Set<() => void>()
const eventListeners = new Set<(e: NetEvent) => void>()
/** Latest position of each friend, read every frame (not React state: it changes 15 times a second). */
export const peerStates = new Map<string, PeerState>()

const set = (patch: Partial<Net>) => {
  net = { ...net, ...patch }
  listeners.forEach((l) => l())
}

export const getNet = () => net
export function useNet<T>(select: (n: Net) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => select(net),
  )
}

export function onNetEvent(fn: (e: NetEvent) => void): () => void {
  eventListeners.add(fn)
  return () => eventListeners.delete(fn)
}

export function sendNet(msg: Record<string, unknown>): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg))
}

const mine = (id: string) => (id === net.you ? 'player' : id)

function receive(m: ServerMsg): void {
  if (m.t === 'joined') {
    const before = savedRoom()
    remember({ room: m.room, key: m.key || (before?.room === m.room ? before.key : '') })
    // the town is built for one map, so joining a room on the other one means loading it, then coming back
    if (m.map !== MAP) {
      disconnect()
      window.location.replace(inviteLink(window.location.href, m.room, m.map))
      return
    }
    for (const p of m.peers) addPlayer(p)
    if (m.chain) roomAnnounced(m.chain)
    set({ status: 'joined', message: '', room: m.room, you: m.you, host: m.host, peers: m.peers, running: m.elapsed !== null })
    for (const d of m.deaths) matchKill(mine(d.by), mine(d.from), d.head)
    if (m.elapsed !== null) setTimeLeft(duration - m.elapsed)
  } else if (m.t === 'peer') {
    addPlayer({ id: m.id, name: m.name })
    set({ peers: [...net.peers.filter((p) => p.id !== m.id), { id: m.id, name: m.name }] })
  } else if (m.t === 'left') {
    peerStates.delete(m.id)
    dropIdlePlayer(m.id)
    set({ peers: net.peers.filter((p) => p.id !== m.id) })
  } else if (m.t === 'host') set({ host: m.id })
  else if (m.t === 'go') {
    roomReset()
    set({ running: true })
  } else if (m.t === 'chain') roomAnnounced({ matchId: m.matchId, token: m.token, roster: m.roster })
  else if (m.t === 'idle') set({ running: false })
  else if (m.t === 'error') {
    leaveRoom()
    set({ status: 'error', message: m.message })
  } else if (m.t === 'clock') setTimeLeft(duration - m.elapsed)
  else if (m.t === 'state') peerStates.set(m.from, { p: m.p, yaw: m.yaw, pitch: m.pitch, crouch: m.crouch, prone: m.prone, dead: m.dead, at: performance.now() })
  else if (m.t === 'died') matchKill(mine(m.by), mine(m.from), m.head)
  else eventListeners.forEach((fn) => fn(m))
}

/** Leave for good: the room is forgotten, and its code comes out of the address. */
export function leaveRoom(): void {
  // says it is on purpose, so a leaving host's place is passed on at once
  sendNet({ t: 'leave' })
  disconnect()
  remember(null)
  const url = new URL(window.location.href)
  if (url.searchParams.has('room') || url.searchParams.has('create')) {
    url.searchParams.delete('room')
    url.searchParams.delete('create')
    window.history.replaceState(window.history.state, '', url)
  }
}

/** Drop the connection, keeping the room in mind. */
function disconnect(): void {
  attempt += 1
  peerStates.clear()
  const s = socket
  socket = null
  s?.close()
  net = IDLE
  listeners.forEach((l) => l())
}

/** Open a new room (no code) or join a friend's. Waits for a sleeping server first. */
export async function joinRoom(code: string, name: string, durationSec: number): Promise<void> {
  disconnect()
  const mineAttempt = attempt
  duration = durationSec
  set({ status: 'connecting', message: 'Connecting' })
  const health = await waitForServer(
    api.health,
    () => set({ message: 'Waking the server, this can take a minute' }),
    () => mineAttempt === attempt,
  )
  if (mineAttempt !== attempt) return
  if (!health) return set({ status: 'error', message: 'The game server is not answering. Try again in a minute' })
  const ws = new WebSocket(relayUrl(CHAIN_API))
  socket = ws
  const saved = savedRoom()
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room: code, name, map: MAP, key: saved && saved.room === code ? saved.key : undefined }))
  ws.onmessage = (e) => {
    if (socket !== ws) return
    try {
      receive(JSON.parse(String(e.data)) as ServerMsg)
    } catch {
      // not ours: ignore it
    }
  }
  ws.onclose = () => {
    if (socket !== ws) return
    socket = null
    peerStates.clear()
    set({ status: 'error', message: 'Lost the connection to the room', peers: [], running: false })
    toast('Lost the connection to your friends', '#ffb35a')
  }
}
