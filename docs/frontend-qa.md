# Cipher Gulch frontend QA

## Real hardware: load times · 14 December 2026

The live site (commit 09951f8) on a physical GPU. Use these, not the software-rendering table below, for what loading is like on a PC.

| | |
|---|---|
| Machine | Laptop, Intel Core i5-12450H (8 cores, 12 threads), 16 GB RAM, NVIDIA GeForce RTX 3050 Laptop GPU (the renderer the browser reported) and Intel UHD |
| System | Windows 11 Home, build 26300, Balanced power plan; on battery when the session began, on mains when it ended |
| Browser | Chrome 159, a visible window driven by Playwright with its own profile |
| Window | 1536 x 720 CSS pixels, device pixel ratio 1.25, screen 1536 x 864 |
| Graphics | Auto (no saved setting). The canvas rendered at 1536 x 720, the render scale of the High preset |

**Game loading time** is measured from navigation until the loading screen is gone and the lobby shows.

### First session: cold and warm, Auto preset (High)

Runs in this order: cold 1, three warm, cold 2, cold 3.

| Run | Cold cache | Warm cache |
|---|---:|---:|
| 1 | 62.4 s | 24.5 s |
| 2 | 26.8 s | 22.4 s |
| 3 | 21.1 s | 21.9 s |
| **Median** | **26.8 s** | **22.4 s** |
| Downloaded | 30.3 MB | 7.5 MB |

- Cold means the browser's HTTP cache and the site's storage were cleared first. DNS and the GPU driver's shader cache were not, so this is not a first-ever visit.
- Warm is a later load with the cache kept. Both lobby films were downloaded again.
- Cold 1 followed an attempt that died with `ERR_NETWORK_IO_SUSPENDED` (the machine's network was suspended). Its 62.4 s is kept; network speed was not recorded, so the cause is not established.

### Second session, later the same day: warm loads by preset

A new browser session, preset forced with `?quality=`, three warm loads each. The first load of each preset is left out because its cache state was not controlled.

| Preset | Canvas | Runs | Median |
|---|---|---|---:|
| High | 1536 wide | 14.5, 14.2, 12.2 s | **14.2 s** |
| Medium | 1305 wide | 11.4, 10.1, 11.1 s | **11.1 s** |
| Low | 1152 wide | 9.5, 9.4, 11.0 s | **9.5 s** |

High was much quicker here (14.2 s) than in the first session (22.4 s) on the same machine and site. The conditions that differed were not recorded well enough to say why, so read any single figure as approximate.

- The author reports the game opening in under 10 s on their own PC and phone. That was not instrumented, and the browser, phone model and settings were not recorded. Phones start on Low.
- No phone was measured.

### In a match: one reading

The author's screenshot of a live on-chain match (match #108, 14 December 2026) shows **115 FPS, 14 ms per frame**, on the **Medium** preset with **9 bots**, on their own computer. It is a single moment from the in-game counter, not an average or a low, and which of the laptop's two GPUs the browser used was not recorded.

### In a match: measured runs

Same laptop on mains power, Chrome 159 driven by Playwright, live site, Quick Draw with 9 bots, the player standing still. The game's canvas reported the RTX 3050. Taken before the two later commits of the same day that changed the Silver Creek storefronts and startup handling.

| | Silver Creek | Dust Gulch |
|---|---:|---:|
| Preset | Auto, began on Medium and stepped down to Low | Medium (forced) |
| Canvas width | 1152 | 1305 |
| Sampled | 272 s of one match | 90 s of one match |
| Average FPS | 37.1 | 57.8 |
| 1% low FPS | 16.9 | 21.8 |
| Frame time p50 / p95 / p99 | 27.7 / 35.0 / 41.7 ms | 14.5 / 27.6 / 34.0 ms |
| Longest frame | 783 ms | 491 ms |
| Frames over 50 ms | 13 | 3 |
| JavaScript heap, start / peak / end | 225 / 243 / 211 MB | 251 / 276 / 183 MB |

- **These are well below the 115 FPS reading above**, taken by the author in their own browser. The two are not comparable: different browser setup, and the maps and moments may differ. The machine was not quiet: it was also running other development work (one CPU reading during a run showed 57%), which may account for part of the gap. That was not isolated.
- In the automated browser the limit was the CPU, not the graphics card. `?bench` on Dust Gulch at Medium: 39 fps normally, 36 at half resolution, 65 with props hidden, 76 with nothing drawn (CPU 23 ms per frame, then 13 and 11 ms). Those rows run one after another during a live fight, so compare them loosely.
- Heap did not keep growing within a match. Leaving a match or changing map reloads the page, so memory does not carry from one to the next. **A 30-minute soak was not run.**
- The first change to Dust Gulch, with its files not cached, took 50.6 s until the lobby was ready.

### Live confidential checks · 14 December 2026

On the live site with a new guest key, on Sepolia: a daily claim (32 coins, decrypted in the browser), match #111 (crate rolls and bounty drawn, reward minted encrypted and decrypted as 48 GULCH, bounty targets opened with a verified KMS proof), a stranger key refused by Zama, and a sealed black market offer of 40 (not sold, the dealer's price decrypted as 89 for the player, [transaction](https://sepolia.etherscan.io/tx/0xe73b84f9b219e1283cea5605cef6ba2d920d6177f5312228a6f41c096c8a3b46)). No console errors. Not exercised in this pass: opening a crate inside a match, a vault crate, claiming to a wallet, and a two-player room.

### Backend readiness, a different clock

With the chain server already awake, its `/health` check answered in 0.7 to 0.8 s. The table shows when the lobby first displayed "Zama FHE · Sepolia live", which also includes starting the page, so it is not server time alone.

| First session run | Cold cache | Warm cache |
|---|---:|---:|
| 1 | 61.6 s | 3.6 s |
| 2 | 5.5 s | 3.6 s |
| 3 | 3.0 s | 3.4 s |

The game loads without the chain, but Start waits for it. **A sleeping server's cold start was not measured.** The free host sleeps when idle and can take a minute or more to wake, whatever the hardware.

## Software rendering: before and after · 13 December 2026

**Not representative of normal play.** These runs had no graphics card: every pixel was drawn by the CPU. They only compare two versions of the code under the same handicap.

### How to read these results

One run per map and version against local Vite production builds with the same renderer probe enabled. Each run used a fresh headless Chromium 141 process with SwiftShader, Low, 480 × 270 CSS pixels and DPR 1. Baseline was 7d9c168. No physical GPU was available. The measurements include software rendering, browser scheduling and shared host contention. They cannot predict a gaming PC's frame rate or isolate individual causes.

Times start at navigation. Screen is the first observed loading indicator, world is the first observed mounted town, and lobby is when the loading overlay disappeared. After one more second, 180 requestAnimationFrame intervals were sampled in the lobby. The 1% low uses the mean of the two longest intervals. Percentiles use nearest rank. Renderer counts come from the last 3D frame before idle. Heap is JavaScript memory after sampling, excluding GPU memory. Long tasks were counted through lobby arrival.

| Measurement | Silver Creek before | Silver Creek after | Dust Gulch before | Dust Gulch after |
|---|---:|---:|---:|---:|
| Screen (s) | 3.45 | 4.17 | 2.25 | 1.35 |
| World (s) | 220.23 | 192.04 | 153.31 | 73.35 |
| Lobby (s) | 310.61 | 319.56 | 195.67 | 132.87 |
| Lobby FPS | 2.43 | 3.58 | 2.03 | 2.56 |
| 1% low FPS | 0.053 | 0.069 | 0.046 | 0.053 |
| p95 (ms) | 850.0 | 416.6 | 949.9 | 783.3 |
| p99 (ms) | 7283.1 | 10032.9 | 17482.7 | 7999.7 |
| Draw calls | 333 | 336 | 270 | 270 |
| Geometries | 559 | 559 | 461 | 461 |
| Textures | 231 | 231 | 231 | 231 |
| Heap (MB) | 267.0 | 268.9 | 226.6 | 226.6 |
| Long tasks | 197 | 190 | 205 | 110 |
| Longest task (ms) | 90916 | 98275 | 31014 | 40794 |

### Changes and checks

- Limited pre-mount rendering to invalidations. Kept full match resolution and existing manual presets. The hidden upload pass uses a 2 × 2 viewport and restores camera, visibility and viewport on failure. Removed intermediate per-vertex arrays during LOD construction and avoided recomposing static building transforms.
- Preserved the upstream Silver Creek floor offset. Both maps, assets, branding, weather and animation remain. The map selector still loads a different town by page navigation when a match starts.
- Stopped the hidden radar and frame meter in the lobby. Avoided concurrent playback of the lobby and loader films. Honoured reduced motion. Announced progress as estimated and reduced repeated deployment updates.
- Added a keyboard-accessible settings dialog, visible focus and small-screen scrolling. Reused the GPU probe, kept Auto's existing step-down logic and preserved manual choices. No new dynamic resolution changes.
- Added a shared audio output with short gain ramps, tab muting, saved pre-mute volume, user activation checks, fewer ambient updates and reusable listener and step data. Added a context-loss notice and requested new static shadows after restoration.
- Settings checks in Chromium at 320 × 568 and 844 × 390 with DPR 2 and 1440 × 900 with DPR 1 covered focus, Escape, four reopen cycles per size, quality changes, reduced motion and simulated context events. No horizontal dialog overflow. The injected events check the notice only.
- No added project dependencies. No contracts, chain code, reward logic, APIs or multiplayer protocols changed. The upstream floor placement change in SilverBlock was reviewed before reapplying the local optimization.

### Limits

The test does not measure match FPS. The very long stalls deserve a hardware trace of shader compilation, texture upload and garbage collection before any claim of smoothness. Silver Creek's p95 improved but its p99 and total lobby time increased. Preview switching is not full map unloading. Real GPU loss, prolonged matches, repeated full match exits, live multiplayer, listening tests, a room-by-room visual pass and Chrome, Edge, Safari and Firefox releases remain unverified.

### Changed source files

- `src/App.tsx`
- `src/audio/AudioLifecycle.tsx`
- `src/audio/SpatialAudio.tsx`
- `src/audio/sfx.ts`
- `src/audio/spatial.ts`
- `src/game/WorldWarmup.tsx`
- `src/game/drawEverything.test.ts`
- `src/game/drawEverything.ts`
- `src/index.css`
- `src/map/DrawDistance.tsx`
- `src/map/SilverBlock.tsx`
- `src/scene/Atmosphere.tsx`
- `src/scene/ContextNotice.tsx`
- `src/scene/StaticShadows.tsx`
- `src/scene/atmosphereConfig.ts`
- `src/scene/gpuProbe.test.ts`
- `src/ui/DeployScreen.tsx`
- `src/ui/Loader.tsx`
- `src/ui/Lobby.tsx`
- `src/ui/SettingsMenu.tsx`
- `src/ui/WinterFilm.tsx`
- `src/ui/settings.test.ts`
- `src/ui/settings.ts`

### Release checks

All 345 Vitest cases across 79 files passed. The normal production build passed without the development probe. Vite flagged chunks larger than 500 kB. Lint reported one existing unused parameter in contracts/scripts/limits.ts, outside the frontend scope.

Six alternating preview switches per map held at one video element and 231 renderer textures. No WebGL error was observed at lobby arrival. The first optimization trial had worse average lobby frame rates on both maps (1.05 and 1.46 FPS). The after columns reflect the rerun with metadata preloading and the smaller hidden upload viewport. Neither trial establishes a causal or device-wide performance gain.
