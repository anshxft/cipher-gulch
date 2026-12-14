import { expect, it } from 'vitest'
import { choices, rosterFor } from './council'
import { assessDraw } from './matchAudit'
import { districts, expedition, setExpedition, visit } from '../game/expedition'

it('reads all four joint decisions without treating pending as a winner', () => {
  expect([1, 2, 3, 4].map(choices)).toEqual([
    { map: 'snow', east: false },
    { map: 'sand', east: false },
    { map: 'snow', east: true },
    { map: 'sand', east: true },
  ])
  expect(() => choices(0)).toThrow()
})
it('keeps the host in the roster exactly once', () => {
  const keys = [1, 2, 3].map((i) => '0x' + String(i).repeat(40))
  expect(rosterFor(keys[0], keys.slice(1).join(','))).toEqual(keys)
  expect(() => rosterFor(keys[0], keys.join(','))).toThrow()
})
it('requires the agreed first side and records each district once', () => {
  setExpedition({ id: 'a', owner: 'b', goal: 2, east: true, mask: 0 })
  visit(-20, 30)
  visit(20, 2)
  expect(expedition()?.mask).toBe(0)
  visit(20, 30)
  visit(20, 30)
  visit(-20, 30)
  expect(districts(expedition()!.mask)).toBe(2)
  setExpedition(null)
  visit(20, 20)
  expect(expedition()).toBeNull()
})
it('does not confirm missing, pending, or inconsistent draws', () => {
  const handles = ['0x' + '1'.repeat(64)]
  expect(() => assessDraw(3, 1, true, true, [], [2])).toThrow()
  expect(assessDraw(3, 1, true, false, handles, [])).toContain('waiting')
  expect(() => assessDraw(3, 1, true, true, handles, [2], [1])).toThrow('Mismatch')
  expect(assessDraw(3, 1, true, true, handles, [2], [2])).toContain('match this result')
})
