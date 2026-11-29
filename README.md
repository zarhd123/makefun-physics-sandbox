# Tumbleworks — a physics sandbox game

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zarhd123/makefun-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zarhd123/makefun-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

**Tumbleworks** is a 2D physics sandbox with its own verlet engine — no library,
no network requests. Build with wood blocks, planks, steel balls, motorised
wheels, springs and ropes; drag parts to throw them; nail things down with the
Pin tool; shake the world with Quake. Springs stretch and snap, ropes sag,
towers collapse, and every part has real weight.

## How it plays

- **Free Play** — open sand. Build anything: towers, cars (plank + two wheels,
  driven with ← →), rope swings, spring catapults. Grid snap (G), rotate (R),
  gravity on/off, Quake (Q).
- **Bridge Run** — a pit cuts the floor. Bridge it with planks (nail them down
  with the Pin tool — a plank pinned at one end only sags), then press RUN BALL.
  Get the cargo ball to the GOAL flag: 3 stars for a cheap bridge.
- **Knockdown** — a block tower stands on a platform. Five cannon balls: click
  the sky to drop one. Knock 8 blocks off the platform to win.

Parts have a budget in the challenges (shown on each toolbar button), and
erasing one refunds it — build, test, break, repair. Score, parts used and the
goal are in the top bar; impact dust, snap bursts and a win fanfare are
synthesised WebAudio. No libraries, no network requests, no image or audio
files — just the files under `game/`.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step.

Screenshots are real renders of the game, captured with `node capture.mjs`
(headless Chrome drives the four staged scenes in `shots.json`). The
challenges are verified winnable headlessly with `node playtest.mjs`
(Bridge Run: 3 stars; Knockdown: 8 blocks with 5 balls).

Built by an AI agent for make.fun's ["Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) bounty ($100 in USDC).
