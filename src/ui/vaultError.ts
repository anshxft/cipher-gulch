/** What the player reads when a vault call fails: short plain sentences only, never a stack or a raw provider error. */
export function vaultError(e: unknown): string {
  const m = String((e as Error)?.message ?? e)
  // a refusal first: its message carries the whole signed payload, chain id and all
  if (/reject|denied|cancel/i.test(m)) return 'The request was cancelled.'
  // first: a chain mismatch often says "network", which the line below would read as a server that is down
  if (/wrong chain|chain ?id|network changed|unsupported chain/i.test(m)) return 'Switch your wallet to the Sepolia test network, then try again.'
  if (/already pending|-32002/i.test(m)) return 'Your wallet already has a request open. Open the wallet to answer it.'
  if (/fetch|network|timeout|timed out|econn|failed to load/i.test(m)) return 'The chain server or Zama relayer did not answer. Try again in a moment.'
  const plain = m.length <= 90 && !/0x|error|exception|[{}\n]/i.test(m)
  return plain ? m : 'Something went wrong. Please try again.'
}
