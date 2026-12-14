import { describe, expect, it } from 'vitest'
import { startGate } from './startGate'

const base = { worldReady: true, loadName: null, mode: 'online' } as const

describe('startGate', () => {
  it('waits while the chain server is still being reached, so a match is not thrown away as practice', () => {
    expect(startGate({ ...base, mode: 'checking' })).toEqual({ disabled: true, label: 'Connecting to chain…' })
  })

  it('stops waiting after a long silence, so nobody is locked out of the game', () => {
    expect(startGate({ ...base, mode: 'checking', slow: true })).toEqual({ disabled: false, label: 'Start practice' })
  })

  it('starts an on-chain match when the server is live', () => {
    expect(startGate(base)).toEqual({ disabled: false, label: 'Start match' })
  })

  it('still lets a player in as practice when the server is really unreachable', () => {
    expect(startGate({ ...base, mode: 'offline' })).toEqual({ disabled: false, label: 'Start practice' })
  })

  it('waits for the world first, and loads another map without needing the chain', () => {
    expect(startGate({ ...base, worldReady: false })).toEqual({ disabled: true, label: 'Loading' })
    expect(startGate({ ...base, mode: 'checking', loadName: 'Silver Creek' })).toEqual({ disabled: false, label: 'Load Silver Creek' })
  })
})
