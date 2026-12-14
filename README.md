# Cipher Gulch

[![ci](https://github.com/anshxft/dust-deathmatch/actions/workflows/ci.yml/badge.svg)](https://github.com/anshxft/dust-deathmatch/actions/workflows/ci.yml)
[![tests](https://img.shields.io/badge/tests-470%2B%20passing-brightgreen)](#tests)

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

Western FPS deathmatch game where loot and rewards stay sealed until revealed, powered by the Zama Protocol.

Built for the Zama Developer Program, Season 5 (Confidential Gaming). Runs on Ethereum Sepolia. No wallet or signup is needed to play.

**Live demo:** https://dust-deathmatch.vercel.app

**470+ tests passing** (Hardhat contracts + vitest game logic, full CI on every push). On 14 December 2026: 124 Hardhat tests (contracts and server rules) and 385 vitest game tests. See [Tests](#tests).

![A scoped firefight in Silver Creek: two enemies taken down with the M4](docs/media/scope-fight.webp)

## Why this needs FHE

On a public chain every value can be read by anyone, so a mystery box is not a mystery and a secret target is not secret. These mechanics only work because the contracts compute on values that nobody can read.

| Mechanic | If the state were public | With Zama FHE | Where |
|---|---|---|---|
| Sealed loot crate | Anyone reads what you drew, and the draw can be seen before you act on it | `FHE.randEuint8` draws the roll, `FHE.select` turns it into coins, only you can decrypt | [DustArena.openCrate](contracts/contracts/DustArena.sol) |
| Secret bounty | The marked player is known from the first second, so friends can farm them | Each round's target is an encrypted random number, opened after the match with a KMS proof | [DustLoot.startMatch, revealBounties](contracts/contracts/DustLoot.sol) |
| Bounty bonus | Everyone sees what each hit paid | `FHE.mul` of a hidden rate by your hits | [DustArena.payBounty](contracts/contracts/DustArena.sol) |
| Black market | Anyone reads the dealer's price before offering, so there is nothing to guess | Offer and price are both ciphertexts, compared with `FHE.ge` and `FHE.le`; only sold or not sold goes public | [BlackMarket.makeOffer](contracts/contracts/BlackMarket.sol) |
| Coins | Everyone knows who is rich | ERC-7984 confidential token; only you can decrypt your balance | [DustCoin](contracts/contracts/DustCoin.sol) |
| Fair draws | Whoever runs the server could pick outcomes | Randomness is made on-chain; the server cannot choose or preview it | all of the above |

### Why not commit-reveal?

A commit-reveal scheme can hide a choice until its owner reveals it. It cannot do these, which the game needs:

- **Draw a value nobody chose.** The crate roll and the bounty target come from `FHE.randEuint8`, so no player or server picks them or sees them early.
- **Compute on hidden values.** The black market compares a sealed offer with a sealed price (`FHE.ge`, `FHE.le`), the bounty bonus multiplies a hidden rate (`FHE.mul`), and balances are added and spent while encrypted.
- **Publish one bit and keep both inputs.** A sale reveals sold or not sold; the offer and the dealer's price are never opened to the public.

FHE is not the only way to build confidential games. It does not prove that kills were earned either: those are reported by the browser (see [SECURITY.md](SECURITY.md)).

## For judges: try the encrypted parts first

No wallet or ETH is needed. Wait for the **Zama FHE · Sepolia live** badge (the free chain server can take a minute or two to wake). Sepolia is slow, so a draw or a decryption takes several seconds and a black market offer about a minute.

1. **Open a sealed crate.** Start a match, walk to a glowing chest and press F. The panel shows sealed, drawn, then decrypted for you only. The coins are yours at once, so you can stop here: press Esc, then **Leave to lobby**.
2. **See your sealed balance.** In the lobby open **Zama vault**, then **Rewards**, and press **Decrypt Vault**.
3. **Try to peek as a stranger.** On the same screen. The game asks Zama to decrypt your balance with a brand-new key, and Zama refuses.
4. **Place a sealed offer.** Open **Black market**, pick a badge and press **Send sealed**. The chain only ever sees a ciphertext. With the coins of one crate, "no deal" is likely: the cheapest badge costs 30 to 93.
5. **Claim a confidential reward.** Finish a match and press **Decrypt my reward**, or use **Daily**, then **Claim daily** in the vault for a sealed daily amount without playing.

With a friend: choose **With Friends**, share the room code and start. You both play one on-chain match, and neither can see who the marked player is. Use two devices, or a normal and a private window: two tabs of one browser share the same guest key.

## See it in play

### A sealed crate, start to finish

![Opening a sealed crate: drawn on-chain, decrypted only for the player, then the loot drops](docs/media/sealed-crate.webp)

Press F at a glowing chest. The contract draws the loot as a ciphertext, your browser alone decrypts it, and only then does it drop.

![A Rare crate revealed, with the Zama FHE log showing the draw and the decryption times](docs/media/loot-revealed.jpg)

The log on the right shows the real steps: the draw with `FHE.randEuint8`, then the decryption for you only.

### Take the high ground

![Climbing the windmill and sniping from the top](docs/media/windmill-sniper.webp)

### Two towns

| Silver Creek | Dust Gulch |
|---|---|
| ![Silver Creek seen from a balcony](docs/media/silver-creek.jpg) | ![A sniper scope on the Dust Gulch main street](docs/media/dust-gulch-scope.jpg) |
| **Zama's telegraph poster** | **The result screen** |
| ![A period Zama Private Telegraph poster on a Silver Creek wall](docs/media/zama-poster.jpg) | ![Victory screen with the match reward being sealed on-chain and the fairness proof links](docs/media/victory-proof.jpg) |

## Who can see what, and when

| Value | While the match runs | Afterwards |
|---|---|---|
| What your match crate held | Only you | The roll and its tier become public, so anyone can check the draw |
| The coins in that crate | Only you | Only you |
| Your match reward | Not minted yet | Only you |
| Your coin balance (ERC-7984) | Only you | Only you |
| Who the bounty target is | Nobody, not even the server | Public, with a KMS proof the contract checks |
| Your bounty bonus | Not paid yet | The amount is yours alone; how many hits it paid for is public |
| Daily claim amount | Only you | Only you |
| Black market offer and the dealer's price | Your offer is yours alone; the dealer's price is drawn sealed as it arrives | Only you can read the dealer's price; everyone learns sold or not sold |
| A lobby vault crate (not a match crate) | Public as soon as it is revealed | Public |

### Why not commit-reveal

Commit-reveal hides a value that somebody already knows, until that somebody comes back to reveal it. Here the crate contents and the bounty target are drawn by the contract and known to nobody, so there is no one who could leak them or walk away. The contract also computes on them while they stay sealed: it turns a crate's roll into coins, multiplies a bounty bonus by the number of hits, and compares your black market offer with the dealer's price.

### A match played in the browser

Match #99 on 13 December 2026: one player against bots, played by hand on the live site (21 kills, one sealed crate).

| Step | Seconds after the start | Transaction |
|---|---|---|
| Match started, bounty targets drawn sealed | 0 | [0x243557cf…](https://sepolia.etherscan.io/tx/0x243557cf0ea4d1bef9df53250b8586ebee908cdd4d0a157204e7ad9f666029e5) |
| Sealed crate opened | 24 | [0x8612d82e…](https://sepolia.etherscan.io/tx/0x8612d82eb5c1fca181d7b7fa82787fc8ed4c04e628d81cdea812f2009a526afd) |
| Result recorded, reward minted encrypted | 612 | [0xb30f6ea5…](https://sepolia.etherscan.io/tx/0xb30f6ea5524169e2eba5c6a383086d3fe403a9eec4a7e35fe821034b3160293b) |
| Crate roll published with its KMS proof | 672 | [0x06292527…](https://sepolia.etherscan.io/tx/0x06292527ba1f682868de327712a6f1fe3d340eba8323f1e5da7d947a25b115fb) |
| Bounty targets revealed | 684 | [0xeca0821d…](https://sepolia.etherscan.io/tx/0xeca0821df0f07e5c29365b871057d15ce9238c7ceafabf28caf1090aeecb50e9) |
| Bounty bonus paid for 3 hits | 696 | [0x9c2acf6c…](https://sepolia.etherscan.io/tx/0x9c2acf6c5588df7bb5040a7051d735697c809e94b0fc82f626b2827d9710dc51) |

In the same session the crate took 8.6 s to draw on-chain and 4.8 s to decrypt in the browser (the in-game Zama log, shown in the screenshot above). The proofs after the match took about a minute.

### A two-player run

A friends match on 13 December 2026. This was a scripted integration test, not two people playing: the transactions are real, but the kills were set by a test script.

| Step | Transaction |
|---|---|
| Match started, bounty targets drawn sealed | [0xb2bff9b5…](https://sepolia.etherscan.io/tx/0xb2bff9b590ecd9e526086f48e4b03a6c94c9f5c44619991243cb29d1c38d38a0) |
| Each player opens their own sealed crate | [0xc9a7c9e0…](https://sepolia.etherscan.io/tx/0xc9a7c9e03b879342d5f92a757b963210068ab7eb7bcb110b31d50bb2978f1610), [0x80a22845…](https://sepolia.etherscan.io/tx/0x80a22845682388b2333aba696480e725af8eb8ab4a963010b3e5ed3e7400cf71) |
| Both results recorded, rewards minted encrypted | [0xe384049e…](https://sepolia.etherscan.io/tx/0xe384049e16b9e45c1d02379d07e85a8e00d4d5f6b8f6e45a090abf22df55a955), [0x9a477381…](https://sepolia.etherscan.io/tx/0x9a477381e27829cec825060f1d16ff6168fa7d58fd62883426cd03da7d41210f) |
| Targets opened, then revealed with proof | [0x116a1f99…](https://sepolia.etherscan.io/tx/0x116a1f99d053e26010eb2b06c44f6b4abf85045510bca36e6e4018070aa65814), [0xf612acc7…](https://sepolia.etherscan.io/tx/0xf612acc7a8fc42095650b1d33affe3253dec1e903bf67f59a185e1013c9ef45d) |
| Bounty bonus paid | [0x36e46285…](https://sepolia.etherscan.io/tx/0x36e46285ed1e71d95bf358b69017d7ecfa0cf55617dff36f85c5d2e9e8666c30) |

## Tests

470+ tests run on every push and pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)), together with lint, type check and build.

| Area | What is tested |
|---|---|
| Sealed crates and rewards | Draws, who is allowed to decrypt, KMS proof checks, claims to a wallet, operator rotation |
| Secret bounty | Encrypted targets, reveal with proof, bonus on the right hits only, targets stay sealed until results are in |
| Black market | Sealed offer against the hidden price, settlement proof, change returned |
| Daily vault | Streaks, signatures and replay protection, encrypted balance checks |
| Server rules | Anti-farming pacing and caps, friends match seats and end conditions, room code guessing |
| Game logic | Weapons and damage, bots, maps and collision, game modes, player, input, chain client and UI helpers |

The contract tests use the FHEVM mock, so they need no key and send no transaction. They check the contract logic, not the real Sepolia coprocessor; the live Sepolia runs above do that. This is a count of tests, not a coverage percentage.

```bash
npx vitest run                     # game logic
npm run build                      # type check and production build
cd contracts && npx hardhat test   # contracts
```

## Features

- **Sealed loot crates.** Open a crate in a match and the contract draws its contents with encrypted randomness: a loot tier (guns, sight, ammo, armor vest, damage tonic) plus a hidden number of coins. Your browser decrypts it; nobody else can.
- **Confidential rewards vault.** Crates and finished matches mint GULCH, an ERC-7984 token. The vault shows it locked until you press **Decrypt Vault**. The public leaderboard holds addresses and kills, never amounts.
- **Black market.** Spend GULCH on a cosmetic badge. The dealer's price is drawn on-chain as a ciphertext and your offer is encrypted in your browser, so neither number is ever public. You learn whether it sold, and only you can read what the dealer wanted.
- **Check it yourself, in the game.** **Try to peek as a stranger** asks Zama to decrypt your balance with a brand-new key and shows the refusal. **Verify my crates** reads the KMS-proven results straight from Sepolia after a match.
- **Play first, connect later.** A key made in your browser holds your rewards, so there is no popup mid-game. When you want them in your wallet, press **Claim to my wallet**; they move over still encrypted.
- **Game modes.** Quick Draw (5 minutes, first to 15 kills), Deathmatch (10 minutes, first to 30), High Noon (15 minutes, first to 50), Bomb Squad (defuse 5 bombs, 3 blasts lose) and With Friends (a room code, no bots). Two maps: Dust Gulch and Silver Creek. A friends match with two or more players is one shared on-chain match: everyone gets their own sealed crates and reward, and one secretly marked player per round is revealed after everyone's result is in (or 30 seconds after the first). Alone in a room, it stays practice.
- **On-chain fairness.** After a match, each opened crate's roll is published with a Zama KMS proof that the contract checks on-chain.
- **Secret bounty.** Each match has three rounds with a hidden target each. After the match the targets are revealed and the result screen shows who hunted them. Each kill you made on that round's target pays 10 to 25 GULCH, at an encrypted random rate. You sign your kill counts before the targets are opened, and `DustArena` checks on-chain that they are still sealed, so the numbers cannot be written to fit.
- **Daily vault.** A daily login reward and a 50-coin vault crate that grants a perk for your next match, with its own encrypted balance, separate from GULCH.

## How it works

### Architecture

```mermaid
flowchart LR
  subgraph Browser
    game["Game<br/>React, three.js, Rapier"]
    key["Player key<br/>guest key or wallet"]
    sdk["Zama relayer SDK<br/>encrypt, user-decrypt"]
  end
  subgraph Server["Game server (Render)"]
    api["HTTP API<br/>relays signed requests, pays gas"]
    ws["WebSocket relay<br/>friend rooms"]
  end
  subgraph Sepolia
    arena["DustArena + DustCoin"]
    loot["DustLoot"]
    vault["DustVault"]
    market["BlackMarket"]
  end
  zama["Zama coprocessor,<br/>relayer and KMS"]

  game -- signed request --> api
  game <-- positions, shots --> ws
  api -- transactions --> arena & loot & vault & market
  arena & loot & vault & market -- encrypted operations --> zama
  sdk -- user decryption with the player's permit --> zama
  game -- reads handles and proofs --> arena
  key --- game
  key --- sdk
```

### Where the secret lives: one sealed crate

```mermaid
sequenceDiagram
  participant P as Your browser
  participant S as Game server
  participant C as DustArena (Sepolia)
  participant Z as Zama KMS
  P->>S: signature: open crate N of match M
  S->>C: openCrate (server pays gas)
  C->>C: roll = FHE.randEuint8, coins = FHE.select(...)
  C-->>C: allow(roll, coins) to you only
  Note over P,C: on-chain there are only ciphertext handles
  P->>Z: user decryption, signed permit
  Z-->>P: roll and coins, re-encrypted to your throw-away key
  P->>S: signature: match result
  S->>C: settleMatch: roll becomes publicly decryptable
  S->>Z: public decrypt
  Z-->>S: clear roll + KMS proof
  S->>C: revealCrate: the contract checks the proof
```

**Opening a crate**

1. You press F at a crate. Your browser key signs "open crate N in match M".
2. The game server relays it and pays the gas. `DustArena.openCrate` draws the roll and the coins as ciphertexts, allows only you to decrypt them, and mints the coins to you.
3. Your browser asks the Zama relayer to user-decrypt the two values, and the loot drops. On Sepolia this has taken between about 13 and 25 seconds.

**Finishing a match**

1. Your key signs the result. `DustArena.settleMatch` adds your kills to the public leaderboard and mints an encrypted reward: 5 per kill, 3 per headshot, plus a hidden random bonus of 0 to 63.
2. The match's crate rolls become publicly decryptable, and the server submits each one with its proof (`revealCrate`).
3. You decrypt the reward from the result screen, or later from the vault.

```
Browser (game)  ──signed request──▶  Game server (relays, pays gas)  ──tx──▶  DustArena / DustCoin on Sepolia
      │                                                                              │
      └──────────────── user decryption (only your key) ──▶  Zama relayer + KMS  ◀───┘
```

**Buying on the black market**

1. Your browser encrypts your offer. Your key signs it, together with a claim that lets the market take your balance for the length of one transaction.
2. `BlackMarket.makeOffer` receives the balance, draws the dealer's price (`floor + FHE.randEuint8`), compares the two ciphertexts and returns everything except what you paid, all in one transaction.
3. Only the sold / not sold bit is made public, and it is accepted on-chain with a KMS proof (`settleOffer`). You user-decrypt the dealer's price and what you paid.

| Badge | Dealer's hidden price |
|---|---|
| Outlaw | 30 to 93 |
| Marshal | 80 to 143 |
| Legend | 200 to 263 |

A new price is drawn for every offer, so a refused offer tells you nothing about the next one. Badges are cosmetic.

### Published odds

The crate roll is uniform in [0, 128):

| Roll | Tier | Chance | Coins (plus a hidden 0 to 15) |
|---|---|---|---|
| 0–63 | Common | 50.00 % | 10 |
| 64–95 | Armor | 25.00 % | 20 |
| 96–119 | Rare | 18.75 % | 40 |
| 120–127 | Legendary | 6.25 % | 100 |

The secret bounty of each round is `roll % playerCount`, with the roll uniform in [0, 256).

## Contracts

| Contract | What it does | In the live game |
|---|---|---|
| `DustArena` | Sealed crates, the reward for a finished match, the public leaderboard, and moving your coins to a wallet. Creates `DustCoin`. | Yes: every crate, match reward, leaderboard and claim |
| `DustLoot` | Draws the three encrypted bounty targets when a match starts and reveals them when it ends. It can also run crates with a public reveal. | Yes: every on-chain match starts and ends here (its match id is the one `DustArena` uses, and `DustArena` reads its targets to pay the bounty). Its crates are only the fallback if a sealed crate fails |
| `DustVault` | Daily login coins and the lobby's vault crate, with its own encrypted balance. | Yes: the daily reward and vault crate in the lobby |
| `BlackMarket` | Sealed offers for three cosmetic badges against the dealer's hidden price. | Yes: the Black market in the lobby |

Network: **Sepolia** (chain id 11155111)

| Contract | Address | What is encrypted |
|---|---|---|
| `DustArena` | [`0x014da3D94f7ea8f0CeA52eb8F4F432D413Cf408F`](https://sepolia.etherscan.io/address/0x014da3D94f7ea8f0CeA52eb8F4F432D413Cf408F) | Crate rolls, crate coins, match rewards, the bounty rate and bonus |
| `DustCoin` (ERC-7984) | [`0xB677b2847563E5B79dF8025B3712E86aCc5191eC`](https://sepolia.etherscan.io/address/0xB677b2847563E5B79dF8025B3712E86aCc5191eC) | Balances, transfer amounts, total supply |
| `DustLoot` | [`0x1ab0c71FcA20A7a12b75e31576Af99A615f7A219`](https://sepolia.etherscan.io/address/0x1ab0c71FcA20A7a12b75e31576Af99A615f7A219) | Secret bounty rolls (and crate rolls if `DustArena` is unreachable) |
| `BlackMarket` | [`0x2a7Fd86D0b92d3201756E943d5CC3B2387fd7456`](https://sepolia.etherscan.io/address/0x2a7Fd86D0b92d3201756E943d5CC3B2387fd7456) | Offers, the dealer's price, the amount paid |
| `WinterCouncil` | [`0x983B06b13d5BbDC03793785e15C0F0398f12e308`](https://sepolia.etherscan.io/address/0x983B06b13d5BbDC03793785e15C0F0398f12e308) | Optional squad expedition: encrypted map vote, private goals, one public total ([how it works](docs/winter-council.md)) |
| `DustVault` | [`0x2E3CE9a96d38E46304E817A4aF5f27960Af12a17`](https://sepolia.etherscan.io/address/0x2E3CE9a96d38E46304E817A4aF5f27960Af12a17) | Daily login coins and their balance |

All six contracts are verified on Sourcify: [WinterCouncil](https://repo.sourcify.dev/11155111/0x983B06b13d5BbDC03793785e15C0F0398f12e308), [DustArena](https://repo.sourcify.dev/11155111/0x014da3D94f7ea8f0CeA52eb8F4F432D413Cf408F), [DustCoin](https://repo.sourcify.dev/11155111/0xB677b2847563E5B79dF8025B3712E86aCc5191eC), [DustLoot](https://repo.sourcify.dev/11155111/0x1ab0c71FcA20A7a12b75e31576Af99A615f7A219), [BlackMarket](https://repo.sourcify.dev/11155111/0x2a7Fd86D0b92d3201756E943d5CC3B2387fd7456), [DustVault](https://repo.sourcify.dev/11155111/0x2E3CE9a96d38E46304E817A4aF5f27960Af12a17).

Source: [contracts/contracts](contracts/contracts). Function reference: [contracts/README.md](contracts/README.md). Deployment history: [contracts/DEPLOYMENTS.md](contracts/DEPLOYMENTS.md).

### What is public, and what you have to trust

- The bots run in your browser and never read the chain, so encryption does not protect you from them. It keeps your loot and coins from other people who share the chain, and stops the server choosing or previewing outcomes.
- Kills, matches played, and the fact that a crate was opened are public on purpose.
- Once a match is settled its crate tiers are public, so an observer can estimate roughly what you earned. The exact amounts stay hidden behind the random bonuses.
- On the black market, who made an offer, for which badge, and whether it sold are public. So a sale tells an observer only that the buyer paid at least the badge's lowest price.
- A claim whose receiver is a contract (the black market) can only be sent by that contract, so nobody can front-run it. Claims to a wallet can be relayed by anyone, but the coins only go where you signed. A contract wallet such as a Safe cannot receive a claim; a normal wallet, including one delegated under EIP-7702, can.
- **Kill and headshot counts come from the game client.** A chain cannot watch a browser, so a modified client can lie about them. The contract caps them at 50 and accepts each match once. They are visible in the transaction data. The same goes for how many of them were on each player, which the bounty bonus uses: a modified client cannot aim them, because the targets are still sealed when they are signed, but it earns a bonus on kills it made up.
- **Friends can trade kills.** The relay only passes messages between players, so friends who agree to take turns dying earn coins and leaderboard kills. The same per-match and per-hour caps apply.
- Ending a match needs that match's secret token, so a stranger cannot do it by its number. In a friends room one player cannot open the targets early: the server waits for every player's result, or for the relay to see the kill limit reached (counted from deaths that the victims' own games report, so a modified client could fake 15 of its own and start that last minute early), or for the round's 10 minutes to pass, then a minute more. A player who never sends a result can delay the others' bounty by that long, not remove it. This rule lives in the server: the operator could still open targets early.
- **What is proven and what is reported.** Proven on-chain: crate and bounty randomness, encrypted balances and rewards, revealed values (KMS proof), and that the player signed the result. Only reported by the game, not proven: kills, headshots and which player each kill was on.
- The game server makes farming slow, not impossible: it refuses a result that arrives sooner than the match could have been played, paces crate opens, and caps matches, crates and rewarded kills per IP address. A script can still earn about what a fast player earns, several IP addresses raise the caps, and the counters reset when the server restarts. These rules live in the server, not in the contracts.
- The server holds the operator key, pays gas and decides which requests to relay, so it can refuse or delay you. In `DustArena`, `DustVault` and `BlackMarket` it cannot act in your name (each request needs your signature) and it cannot decrypt your values. In `DustLoot` it alone starts, opens and ends matches, but cannot choose what is inside.
- If the chain or relayer is unavailable, the game keeps working and labels those results as not verified.

## Loading time

On a laptop with an RTX 3050 (Chrome, 14 December 2026), with the files already cached the live game reached the lobby in a median **14.2 s on High, 11.1 s on Medium and 9.5 s on Low**. A first load with an empty cache (30 MB) took 21 to 62 s on High in an earlier session, which was also slower when cached (22 s), so treat these as approximate. The free chain server can add its own wake-up time before a match can start. Hardware, every run and the limits of these numbers: [docs/frontend-qa.md](docs/frontend-qa.md). That file also holds software-rendering runs, which do not describe normal play.

## How to run and demo

### Play

1. Open the demo, wait for the **Zama FHE · Sepolia live** badge, then press **Start match**. (The chain server sleeps on its free host; if it is waking, give it a minute or two. A match started before the badge is green is practice only.) WASD to move, mouse to aim and shoot, F to open a crate. Touch controls appear on phones.
2. Walk up to a glowing crate and press F. The panel on the right shows each step: sealed, drawn, decrypted for you.
3. Finish the match and press **Decrypt my reward**.

### Decrypt your vault

1. In the lobby, open **Zama vault**.
2. Under **Everyone can see** are your rank, kills and matches. Under **Only you can see** the balance is locked.
3. Press **Decrypt Vault**. The value is decrypted in your browser through the Zama relayer.
4. Optional: press **Claim to my wallet** (MetaMask or similar) to move the coins to your own address.

### Check fairness

1. The match result screen links your crate and reward transactions on Sepolia Etherscan.
2. Opening a crate emits `SealedCrateOpened`, which carries only ciphertext handles.
3. After the match the server calls `revealCrate` for each opened crate, which emits `CrateRevealed` with the roll and tier. Compare them with the odds table above, or call `tierOf(roll)` on the contract.
4. `revealCrate` succeeds only because `FHE.checkSignatures` accepted the KMS proof for that exact ciphertext. A made-up value reverts ([test](contracts/test/DustArena.ts)).

### Black market

1. Finish a match so you have coins, then open **Zama vault** in the lobby.
2. Pick a badge, type an offer and press **Send sealed**. The panel shows the only thing the chain sees: a ciphertext handle.
3. After about a minute it says sold or no deal, and what the dealer wanted (decrypted for you alone).

### Run locally

Requires Node 20+.

```bash
npm install
npm --prefix contracts install
```

Create `.env` in the repo root (it is gitignored):

```
PRIVATE_KEY=0x...            # Sepolia test wallet with a little test ETH
SEPOLIA_RPC_URL=https://...  # optional, defaults to a public node
```

The chain server only works with the contracts' operator key. With your own wallet, deploy your own contracts first (below).

Then in two terminals:

```bash
npm run chain   # chain server on http://127.0.0.1:8787
```

```bash
npm run dev     # game on http://localhost:5173
```

The game is playable without the chain server. Point it at another server with `VITE_CHAIN_API`.

### Deploy to Sepolia

```bash
cd contracts
npx hardhat test          # contract tests on the FHEVM mock
npm run deploy:sepolia    # DustLoot, DustVault, DustArena (which creates DustCoin) and BlackMarket
```

Set `DUSTLOOT_ADDRESS`, `DUSTVAULT_ADDRESS`, `DUSTARENA_ADDRESS` and `BLACKMARKET_ADDRESS` on the chain server's host (see [docs/DEPLOY.md](docs/DEPLOY.md)). The deployer becomes the owner and the operator; the owner can move the operator role to a new key with `setOperator`.

## Frontend interaction example

The pattern the game uses (full code in [src/chain/arena.ts](src/chain/arena.ts) and [src/chain/fheDecrypt.ts](src/chain/fheDecrypt.ts)):

```ts
import { AbiCoder, getBytes, id, keccak256 } from 'ethers'

// 1. The player signs the exact action
const coder = AbiCoder.defaultAbiCoder()
const params = keccak256(coder.encode(['uint256', 'uint256'], [matchId, crateIndex]))
const digest = keccak256(coder.encode(
  ['bytes32', 'address', 'uint256', 'address', 'bytes32'],
  [id('DustArena.openCrate'), ARENA, 11155111, player.address, params],
))
const signature = await player.signMessage(getBytes(digest))

// 2. The operator (game server) sends it
await (await arena.openCrate(player.address, matchId, crateIndex, signature)).wait()
const { roll, coins } = await arena.getCrate(player.address, matchId, crateIndex)

// 3. Only the player can decrypt, with the Zama relayer SDK
const { publicKey, privateKey } = fhe.generateKeypair()
const start = Math.floor(Date.now() / 1000)
const eip712 = fhe.createEIP712(publicKey, [ARENA], start, 1)
const permit = await player.signTypedData(
  eip712.domain,
  { UserDecryptRequestVerification: [...eip712.types.UserDecryptRequestVerification] },
  eip712.message,
)
const clear = await fhe.userDecrypt(
  [{ handle: roll, contractAddress: ARENA }, { handle: coins, contractAddress: ARENA }],
  privateKey, publicKey, permit.replace(/^0x/, ''), [ARENA], player.address, start, 1,
)
```

## Tech stack

- **Contracts:** Solidity 0.8.27, Zama Protocol (`@fhevm/solidity` 0.11.1), OpenZeppelin Confidential Contracts 0.5.3 (ERC-7984), Hardhat
- **Frontend:** React 19, TypeScript, Vite, Three.js with React Three Fiber, Rapier physics, Tailwind CSS
- **Decryption:** `@zama-fhe/relayer-sdk` in the browser
- **Hosting:** Vercel (game), Render (chain server)

## Credits

All 3D models and textures are free-licence assets. Full list: [public/ASSET_CREDITS.md](public/ASSET_CREDITS.md).
