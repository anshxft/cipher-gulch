import { Contract, FetchRequest, JsonRpcProvider } from 'ethers'
import { SEPOLIA_RPC } from './fheDecrypt'

// Pin the published deployment independently of the relay's health response.
export const LOOT_ADDRESS = '0x1ab0c71fca20a7a12b75e31576af99a615f7a219'
const abi = [
  'function matches(uint256) view returns(uint8,uint8,uint8,bool,bool)',
  'function getBountyHandles(uint256) view returns(bytes32[])',
  'function getBountyPlayers(uint256) view returns(uint8[])',
]

export function assessDraw(
  players: number,
  rounds: number,
  ended: boolean,
  revealed: boolean,
  handles: string[],
  targets: number[],
  expected?: number[],
) {
  if (
    players < 2 ||
    !rounds ||
    handles.length !== rounds ||
    handles.some((h) => !/^0x[0-9a-f]{64}$/i.test(h) || BigInt(h) === 0n)
  )
    throw Error('No complete encrypted draw for this match.')
  if (!revealed && targets.length) throw Error('Invalid reveal data.')
  if (!revealed) return ended ? 'Match closed · waiting for proof' : 'Encrypted draw recorded · reveal pending'
  if (!ended || targets.length !== rounds || targets.some((n) => n < 0 || n >= players))
    throw Error('Invalid reveal data.')
  if (expected && (targets.length !== expected.length || targets.some((v, i) => expected[i] !== v))) {
    throw Error('Mismatch between the game result and Sepolia.')
  }
  return expected ? 'Contract accepted the proof · targets match this result' : 'Contract accepted the reveal proof'
}

export async function readDraw(id: string, expected?: number[]) {
  if (!/^[1-9]\d{0,19}$/.test(id)) throw Error('Enter a positive match number.')
  const request = new FetchRequest(SEPOLIA_RPC)
  request.timeout = 20000
  const rpc = new JsonRpcProvider(request, 11155111)
  try {
    const c = new Contract(LOOT_ADDRESS, abi, rpc)
    const blockTag = await rpc.getBlockNumber()
    const [meta, handles, players] = await Promise.all([
      c.matches(id, { blockTag }),
      c.getBountyHandles(id, { blockTag }),
      c.getBountyPlayers(id, { blockTag }),
    ])
    const targets = Array.from(players as bigint[], Number)
    const message = assessDraw(Number(meta[1]), Number(meta[2]), meta[3], meta[4], handles, targets, expected)
    return { message, blockTag, targets, handles: Array.from(handles as string[]) }
  } finally {
    rpc.destroy()
  }
}
