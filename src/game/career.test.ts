import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE, sanitizeProfile, withMatch } from './profile'
import { LOBBY_MISSIONS, claimMission, lobbyMissions, readyCount } from './career'

const match = { kills: 12, deaths: 3, won: true, headshots: 4, crates: 1 }
const played = withMatch(DEFAULT_PROFILE, match, 'd1')
const get = (p = played, day = 'd1') => Object.fromEntries(lobbyMissions(p, day).map((m) => [m.id, m]))

describe('lobby missions', () => {
  test('every mission has its own id and pays something', () => {
    expect(new Set(LOBBY_MISSIONS.map((m) => m.id)).size).toBe(LOBBY_MISSIONS.length)
    expect(LOBBY_MISSIONS.every((m) => m.xp > 0 && m.goal > 0)).toBe(true)
  })

  test('progress comes from finished matches and never passes the goal', () => {
    expect(get()['day-kills']).toMatchObject({ value: 10, done: true, claimed: false })
    expect(get()['day-heads']).toMatchObject({ value: 3, done: true })
    expect(get()['day-matches']).toMatchObject({ value: 1, done: false })
    expect(get()['kills-100']).toMatchObject({ value: 12, done: false })
  })

  test('collecting pays once', () => {
    const paid = claimMission(played, 'first-ride', 'd1')
    expect(paid.missionXp).toBe(50)
    expect(get(paid)['first-ride'].claimed).toBe(true)
    expect(claimMission(paid, 'first-ride', 'd1')).toBe(paid)
  })

  test('an unfinished or unknown mission pays nothing', () => {
    expect(claimMission(played, 'kills-500', 'd1')).toBe(played)
    expect(claimMission(played, 'nope', 'd1')).toBe(played)
  })

  test('daily missions start over the next day, career ones stay collected', () => {
    const paid = claimMission(claimMission(played, 'day-kills', 'd1'), 'first-ride', 'd1')
    expect(get(paid, 'd2')['day-kills']).toMatchObject({ value: 0, done: false, claimed: false })
    expect(get(paid, 'd2')['first-ride'].claimed).toBe(true)
    const nextDay = claimMission(withMatch(paid, match, 'd2'), 'day-kills', 'd2')
    expect(nextDay.claimed).toEqual(['first-ride', 'd2:day-kills'])
  })

  test('counts what is waiting to be collected', () => {
    expect(readyCount(DEFAULT_PROFILE, 'd1')).toBe(0)
    const before = readyCount(played, 'd1')
    expect(before).toBeGreaterThan(0)
    expect(readyCount(claimMission(played, 'first-ride', 'd1'), 'd1')).toBe(before - 1)
  })

  test('an old or damaged save still loads', () => {
    const old = sanitizeProfile({ name: 'Ada', kills: 30, matches: 2 })
    expect(old).toMatchObject({ headshots: 0, crates: 0, claimed: [] })
    expect(sanitizeProfile({ claimed: ['a', 5, null] }).claimed).toEqual(['a'])
  })
})
