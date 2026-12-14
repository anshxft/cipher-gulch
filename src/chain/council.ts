import {
  FetchRequest,
  JsonRpcProvider,
  Contract,
  getAddress,
  isHexString,
  hexlify,
  randomBytes,
  ZeroAddress,
} from 'ethers'
import { connectWallet } from './identity'
import { decryptMine, sdk, SEPOLIA_RPC } from './fheDecrypt'
import { councilAddress, districts, expedition, setExpedition } from '../game/expedition'
import { MAP, chooseMap, pickMap } from '../map/theme'

const abi = [
  'function create(bytes32,address[])',
  'function vote(bytes32,bytes32,bytes32,bytes)',
  'function report(bytes32,bytes32,bytes)',
  'function pending(bytes32) view returns(bytes32)',
  'function publish(bytes32,bytes,bytes)',
  'function status(bytes32,address) view returns(uint8 size,uint8 ballots,uint8 reports,uint8 decision,bool published,uint8 completed,bool invited,bool voted,bool reported,bytes32 goal)',
]
export type CouncilAction = 'create' | 'read' | 'vote' | 'publish' | 'mission' | 'report'
export function choices(code: number) {
  if (!Number.isInteger(code) || code < 1 || code > 4) throw Error('Invalid council decision.')
  return { map: (code - 1) & 1 ? ('sand' as const) : ('snow' as const), east: code > 2 }
}
export function rosterFor(owner: string, others: string) {
  const roster = [owner, ...others.split(/[,\s]+/).filter(Boolean)].map((a) => getAddress(a))
  if (roster.includes(ZeroAddress) || roster.length < 3 || roster.length > 12 || new Set(roster).size !== roster.length)
    throw Error('Invite 2–11 different wallets, excluding your own.')
  return roster
}
export async function council(
  action: CouncilAction,
  key: string,
  invites: string,
  dust: boolean,
  east: boolean,
  remember: (id: string) => void,
  submitted: (hash: string) => void,
) {
  if (!councilAddress) throw Error('Council deployment unavailable.')
  const address = getAddress(councilAddress)
  const id = action === 'create' ? hexlify(randomBytes(32)) : key.trim()
  if (!isHexString(id, 32)) throw Error('Paste the complete squad ID.')
  const player = await connectWallet()
  const owner = player.address
  const c = new Contract(address, abi, player.signer)
  const tx = async (send: Promise<{ hash: string; wait: () => Promise<unknown> }>) => {
    const response = await send
    remember(id)
    submitted(response.hash)
    await response.wait()
  }
  if (action === 'create') await tx(c.create(id, rosterFor(owner, invites)))
  const state = await c.status(id, owner)
  if (!state.invited) throw Error('This wallet is not in that squad.')
  remember(id)
  if (action === 'vote') {
    const input = (await sdk()).createEncryptedInput(address, owner)
    const encrypted = await input.add8(Number(dust)).add8(Number(east)).encrypt()
    await tx(c.vote(id, encrypted.handles[0], encrypted.handles[1], encrypted.inputProof))
  } else if (action === 'publish') {
    const handle = await c.pending(id)
    const result = await (await sdk()).publicDecrypt([handle])
    await tx(c.publish(id, result.abiEncodedClearValues, result.decryptionProof))
  } else if (action === 'mission') {
    const choice = choices(Number(state.decision))
    if (MAP !== choice.map) {
      chooseMap(choice.map)
      return
    }
    const [quota] = await decryptMine(player, address, [state.goal], false)
    if (quota < 1n || quota > 4n || state.reported) throw Error('No active objective.')
    if ((await connectWallet()).address !== owner) throw Error('Account changed.')
    pickMap(choice.map)
    const old = expedition()
    setExpedition({
      id,
      owner,
      goal: Number(quota),
      east: choice.east,
      mask: old?.id === id && old.owner === owner ? old.mask : 0,
    })
  } else if (action === 'report') {
    const active = expedition()
    if (!active || active.owner !== owner || active.id !== id) throw Error('Open your own objective first.')
    const input = (await sdk()).createEncryptedInput(address, owner)
    const encrypted = await input.add8(districts(active.mask)).encrypt()
    await tx(c.report(id, encrypted.handles[0], encrypted.inputProof))
    setExpedition(null)
  }
  const s = await c.status(id, owner)
  return {
    id,
    owner,
    size: Number(s.size),
    votes: Number(s.ballots),
    reports: Number(s.reports),
    voted: Boolean(s.voted),
    reported: Boolean(s.reported),
    decision: s.decision ? choices(Number(s.decision)) : null,
    total: s.published ? Number(s.completed) : null,
  }
}

// Public state only. Never ask for a signer when inspecting an expedition.
export const demoCouncil = '0x6fe01ce313225a386ff2c001dbf030b4ab6bd1da727b51e1f6bbdf29149a7222'
export function publicSummary(
  size: number,
  votes: number,
  reports: number,
  decision: number,
  published: boolean,
  total: number,
) {
  if (size < 3 || size > 12) throw Error('Unknown squad ID.')
  if (
    votes > size ||
    reports > votes ||
    (decision && votes !== size) ||
    (reports && !decision) ||
    (published && reports !== size) ||
    total > reports
  )
    throw Error('Inconsistent council state.')
  return { size, votes, reports, winner: decision ? choices(decision) : null, completed: published ? total : null }
}

export async function inspectCouncil(id: string) {
  if (!councilAddress || !isHexString(id, 32)) throw Error('Paste a complete squad ID.')
  const request = new FetchRequest(SEPOLIA_RPC)
  request.timeout = 20000
  const rpc = new JsonRpcProvider(request, 11155111)
  try {
    const c = new Contract(councilAddress, abi, rpc)
    const s = await c.status(id, ZeroAddress)
    return publicSummary(
      Number(s.size),
      Number(s.ballots),
      Number(s.reports),
      Number(s.decision),
      s.published,
      Number(s.completed),
    )
  } finally {
    rpc.destroy()
  }
}
