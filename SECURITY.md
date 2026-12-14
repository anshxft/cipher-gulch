# Security

Cipher Gulch runs on Sepolia testnet. No real money is involved. This file says what is protected, how, and what
still has to be trusted.

## What the contracts guarantee

- Loot rolls, coin amounts and balances are encrypted with Zama FHE. Only the owner can decrypt their own values.
- All randomness is drawn on-chain. The server cannot choose or preview it.
- Vault and arena actions need the player's signature, bound to the contract and chain, and cannot be replayed. The
  server pays the gas but cannot act in a player's name.
- Results published on-chain are checked against a Zama KMS proof.

## What the chain server enforces

- A browser on another website cannot make the server spend gas.
- Every match has a secret token. Match numbers count up, so the number alone gives no control over a match.
- Actions that cost gas have hourly limits, per caller and for everyone together.
- A match cannot be settled or emptied of crates faster than it could be played.
- Error messages carry no RPC address. The operator key never reaches the browser.
- A caller who keeps guessing friend room codes is shut out for a while.

## What still has to be trusted

- **Kills are reported by the game in the browser.** The chain cannot watch a match, so a modified client can claim
  kills it did not make. Contracts and server cap the amount (50 per match, per-hour budgets) but cannot prove it.
- **The operator** chooses when to reveal and can refuse to relay, but cannot change an outcome.
- **The guest key** is stored in the browser's local storage. Clearing site data loses it; claim to a wallet to keep
  rewards. The browser also keeps the Zama decryption permit (its key pair and signature, valid for 1 day) there, so a
  script running on this site could read whatever that player can read. Nothing here protects against that.
- **DustLoot's operator address is fixed.** Changing the server key means deploying DustLoot again, then the arena
  and market that point at it.
- The server keeps its limits in memory, so they reset when it restarts.
- Friend matches are recorded on-chain like solo ones. The relay cannot check a hit, so friends who agree to die for
  each other earn coins and leaderboard kills, within the same caps. Everyone who was in the room at the start holds that match's token.
- One player in a friends room cannot open its targets early: the server waits for every result, a kill-limit finish
  the relay saw, or the end of the round's time, plus a minute. A match also stops accepting results after three hours.
- FHE keeps values secret and lets revealed ones be checked. It does not prove that a reported kill happened.

## Dependency advisories

Checked with `npm audit` on 13 December 2026. No versions were changed.

- In the game, the flagged `ws` comes in through the Zama relayer SDK and `ethers`, and `cross-spawn` through
  `@react-three/drei`. The browser uses its own WebSocket, and a search of the production build found no
  `ws` server code and no `cross-spawn`.
- On the chain server, `ethers` carries its own older `ws`. The friends relay uses a separate, newer `ws`
  (8.23 or later), and the server's scripts do not open an `ethers` WebSocket provider.

## Reporting a problem

Open an issue on the repository. Do not post keys or seed phrases.
