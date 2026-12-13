import { describe, expect, it } from 'vitest'
import type { Health } from './api'
import { RECHECKS, RETRY_DELAYS_MS, keepWatching, waitForServer } from './connect'

const up = { ok: true } as Health
const noWait = async () => {}
const failing = (times: number) => {
  let calls = 0
  const health = async () => {
    calls += 1
    if (calls <= times) throw new Error('sleeping')
    return up
  }
  return { health, calls: () => calls }
}

describe('waitForServer', () => {
  it('keeps asking a sleeping server until it wakes, and says it is waking', async () => {
    const server = failing(3)
    let woke = 0
    expect(await waitForServer(server.health, () => (woke += 1), () => true, noWait)).toBe(up)
    expect(server.calls()).toBe(4)
    expect(woke).toBe(3)
  })

  it('gives up after the last delay', async () => {
    const server = failing(99)
    expect(await waitForServer(server.health, () => {}, () => true, noWait)).toBeNull()
    expect(server.calls()).toBe(RETRY_DELAYS_MS.length + 1)
  })

  it('stops asking once the answer is no longer wanted', async () => {
    const server = failing(99)
    let wanted = true
    expect(await waitForServer(server.health, () => (wanted = false), () => wanted, noWait)).toBeNull()
    expect(server.calls()).toBe(1)
  })
})

describe('keepWatching', () => {
  it('notices a server that wakes late, and says so once', async () => {
    const server = failing(3)
    let up = 0
    await keepWatching(server.health, () => (up += 1), () => true, noWait)
    expect([up, server.calls()]).toEqual([1, 4])
  })

  it('stops after its last check, and at once when nobody is waiting any more', async () => {
    const asleep = failing(999)
    await keepWatching(asleep.health, () => {}, () => true, noWait)
    expect(asleep.calls()).toBe(RECHECKS)
    const unwanted = failing(0)
    await keepWatching(unwanted.health, () => {}, () => false, noWait)
    expect(unwanted.calls()).toBe(0)
  })
})
