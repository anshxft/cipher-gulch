import { describe, expect, it } from 'vitest'
import { createLink, inviteLink, relayUrl } from './relayUrl'

describe('friend room addresses', () => {
  it('turns the chain server address into the relay address', () => {
    expect(relayUrl('https://example.com')).toBe('wss://example.com/play')
    expect(relayUrl('http://127.0.0.1:8787')).toBe('ws://127.0.0.1:8787/play')
  })

  it('makes the address that opens a room on another map', () => {
    expect(createLink('https://game.test/?room=OLD1', 'sand')).toBe('https://game.test/?mode=friends&map=sand&create=1')
  })

  it('makes an invite link that keeps only the room, map and mode', () => {
    expect(inviteLink('https://game.test/?quality=low#x', 'AB2C', 'snow')).toBe('https://game.test/?mode=friends&map=snow&room=AB2C')
  })
})
