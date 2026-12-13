/** The relay sits on the chain server's own address: http becomes ws, https becomes wss. */
export const relayUrl = (api: string) => `${api.replace(/^http/, 'ws')}/play`

/** The address that loads the other map and then opens a room on it. */
export function createLink(page: string, map: string): string {
  const url = new URL(page)
  url.search = new URLSearchParams({ mode: 'friends', map, create: '1' }).toString()
  url.hash = ''
  return url.toString()
}

/** A link that opens the game on the right map with the room's code already filled in. */
export function inviteLink(page: string, room: string, map: string): string {
  const url = new URL(page)
  url.search = new URLSearchParams({ mode: 'friends', map, room }).toString()
  url.hash = ''
  return url.toString()
}

/** The four-character room code in what was typed or pasted, which may be a whole invite link. */
export function roomCodeFrom(value: string | null): string {
  const text = value ?? ''
  const linked = /[?&]room=([a-z0-9]+)/i.exec(text)?.[1]
  return (linked ?? text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
}
