/**
 * Missions collected in the lobby. Progress is read from the saved profile (finished matches only), and the reward
 * is XP towards level and rank. GULCH is not paid here: only the contracts make it, from matches, crates and bounties.
 */
import { commit, DAILY_KILL_GOAL, dailyKillsOn, dayKey, getProfile, type Profile } from './profile'

type Stat = (p: Profile, day: string) => number
export type LobbyMission = { id: string; title: string; goal: number; xp: number; daily: boolean; stat: Stat }
export type LobbyMissionState = LobbyMission & { value: number; done: boolean; claimed: boolean }

const today = (pick: (p: Profile) => number): Stat => (p, day) => (p.dailyDay === day ? pick(p) : 0)
const daily = (id: string, title: string, goal: number, xp: number, stat: Stat): LobbyMission => ({ id, title, goal, xp, stat, daily: true })
const career = (id: string, title: string, goal: number, xp: number, stat: Stat): LobbyMission => ({ id, title, goal, xp, stat, daily: false })

export const LOBBY_MISSIONS: readonly LobbyMission[] = [
  daily('day-kills', `Land ${DAILY_KILL_GOAL} kills`, DAILY_KILL_GOAL, 100, dailyKillsOn),
  daily('day-matches', 'Finish 2 matches', 2, 80, today((p) => p.dailyMatches)),
  daily('day-heads', 'Land 3 headshot kills', 3, 120, today((p) => p.dailyHeadshots)),
  daily('day-crate', 'Open a crate', 1, 80, today((p) => p.dailyCrates)),
  career('first-ride', 'First ride: finish a match', 1, 50, (p) => p.matches),
  career('matches-5', 'Finish 5 matches', 5, 150, (p) => p.matches),
  career('matches-20', 'Finish 20 matches', 20, 500, (p) => p.matches),
  career('win-1', 'Win a match', 1, 200, (p) => p.wins),
  career('win-5', 'Win 5 matches', 5, 600, (p) => p.wins),
  career('kills-25', '25 kills', 25, 150, (p) => p.kills),
  career('kills-100', '100 kills', 100, 400, (p) => p.kills),
  career('kills-500', '500 kills', 500, 1500, (p) => p.kills),
  career('heads-25', '25 headshot kills', 25, 300, (p) => p.headshots),
  career('crates-10', 'Open 10 crates', 10, 250, (p) => p.crates),
]

const claimKey = (m: LobbyMission, day: string) => (m.daily ? `${day}:${m.id}` : m.id)

export function lobbyMissions(p: Profile, day: string): LobbyMissionState[] {
  return LOBBY_MISSIONS.map((m) => {
    const raw = m.stat(p, day)
    return { ...m, value: Math.min(m.goal, raw), done: raw >= m.goal, claimed: p.claimed.includes(claimKey(m, day)) }
  })
}

export const readyCount = (p: Profile, day: string) => lobbyMissions(p, day).filter((m) => m.done && !m.claimed).length

/** Pure: pay a finished mission once. Old days' claims are dropped so the save does not grow. */
export function claimMission(p: Profile, id: string, day: string): Profile {
  const m = lobbyMissions(p, day).find((x) => x.id === id)
  if (!m || !m.done || m.claimed) return p
  const kept = p.claimed.filter((k) => !k.includes(':') || k.startsWith(`${day}:`))
  return { ...p, missionXp: p.missionXp + m.xp, claimed: [...kept, claimKey(m, day)] }
}

export const collectMission = (id: string) => commit(claimMission(getProfile(), id, dayKey(new Date())))
