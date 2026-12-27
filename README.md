# BotArena: 5 bots, 60 sealed bids, every duel replayable from its seed

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/1asaaa/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/1asaaa/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**Two autonomous bots. One seed. Sixty sealed bids — and the loser can replay
every single one to find out exactly why it lost.** BotArena is a complete,
offline browser arena where bot strategies fight sealed-bid delivery duels:
30 orders, then the same 30 again with seats swapped, so luck and seat
advantage cancel out and only the bidding logic is left standing.

- **5 deterministic bots** — volume sprinter, margin keeper, capacity pacer,
  opponent-modelling v2, seeded random. Same seed, same duel, bit for bit.
- **60 orders per duel** (2 legs × 30, seats swapped), 24 capacity per leg,
  lowest valid bid above cost wins, ties by fixed seat priority.
- **5 screens** — live duel, step-through replay with a plain-language verdict
  on every order, a **100-duel round-robin league**, version comparison that
  lists every order whose outcome changed, and a developer page.
- **Verifiable** — every duel shows its seed and a 12-hex log hash; exported
  JSON logs are re-validated against the rules on import and altered logs are
  rejected. Add your own bot as a plain JavaScript function, in the app or in
  code, and it immediately joins every screen.

![Live duel: Taktik v2 vs Marge v1, leg 2, equal bids decided by seat priority](screenshots/1-duel.jpg)
![Replay: step to any of the 60 orders and read why it was won or lost](screenshots/2-replay.jpg)
![Leaderboard: 100-duel round-robin league, Taktik v2 unbeaten](screenshots/3-leaderboard.jpg)
![Version comparison: Taktik v2 vs v1 on identical seeds, every changed order listed](screenshots/4-compare.jpg)

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Then open `game/index.html` in a desktop browser.

## How to open

Open `game/index.html` in a desktop browser (Chrome recommended). That is
all — the whole app is one self-contained HTML file with inline CSS/JS.
It makes no network requests, loads no CDN, fonts or images, and works
directly from the filesystem, offline.

Deep links jump straight to a state, e.g.
`game/index.html#replay?seed=arena-42&a=sprint&b=taktik-v2&step=23`
(screens: `#duel`, `#replay`, `#leaderboard`, `#compare`, `#dev`).

## The rules

A **duel** consists of **two legs of exactly 30 orders**. The same order
sequence is played twice, with seats swapped for leg 2, so neither bot
keeps the seat advantage.

- Each order needs **1–5 capacity** and has a **price ceiling of 8–28 points**.
- Each bot starts a leg with **24 capacity** (capacity resets for leg 2).
- Fulfilling an order costs **3 points per capacity unit**.
- For every order both bots see the order size, the ceiling and their
  **own** remaining capacity, then submit one hidden integer bid, or pass.
- A bid is valid only if it is **strictly above cost**, **at or below the
  ceiling**, and the bot still has enough capacity. Invalid bids count as
  a pass and are flagged with the reason in the log.
- The **lowest valid bid wins**. Equal bids are decided by fixed seat
  priority (seat 1 wins ties — each bot holds seat 1 for exactly one leg).
- The winner spends the capacity and earns **bid − cost** points.
- Higher total over both legs wins the duel; equal totals are a draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play/pause/step forwards and
   backwards through all 60 orders. Both bids, the winner, capacity bars
   and the running score are visible; click any order in the strip to jump.
2. **Replay** — open a finished duel from its seed (or an imported log),
   step through every order with a plain-language explanation of why it
   was won or lost, and inspect the full 60-order log table.
3. **Leaderboard** — round-robin league of all bots (each pair over several
   seeds; every duel already covers both seat orders). W/D/L, league points
   (3/1/0), score for/against and average score per duel.
4. **Version comparison** — bot version X vs Y (default Taktik v1 vs v2)
   against the same 3 opponents on the same seeds: score difference, wins,
   and the list of individual orders whose outcome changed.
5. **Developer** — the bot interface, add-your-own-bot form, JSON
   export/import of the full duel log (validated against the rules on
   import), and a built-in engine self-check.

## Built-in bots

| Bot | Strategy |
| --- | --- |
| **Sprint v1** | Bids cost + 1 on everything it can fulfil. Volume over margin; burns capacity early. |
| **Marge v1** | Only takes orders with ≥ 5 points of headroom, bids well above cost. Few, fat wins. |
| **Taktik v1** | Paces capacity against orders left: cheap when plentiful, picky when scarce, spends leftovers at the end. |
| **Taktik v2** | v1 pacing + opponent modelling: prices at the rival's typical margin, and refuses thin orders against a cost+1 sprinter, saving capacity for after it burns out. |
| **Zufall-fix v1** | Seeded pseudo-random: passes ~22% of orders, else bids uniformly in (cost, ceiling]. Same seed, same "randomness". |

All bots are deterministic. Even Zufall-fix draws from a random stream
seeded by duel seed + leg + bot id.

## Bot interface — add your own bot

A bot is a plain JavaScript function. It receives only what a bidder may
see and returns an integer bid or `null` to pass:

```js
function bid(state) {
  // state = {
  //   orderIndex,  // 0..29 within the leg
  //   ordersLeft,  // including the current order
  //   size,        // capacity this order needs (1-5)
  //   ceiling,     // price ceiling in points (8-28)
  //   cost,        // size * 3
  //   capacity,    // YOUR remaining capacity (opponent's is hidden)
  //   seat,        // 0 or 1 (seat 0 wins ties)
  //   leg,         // 1 or 2
  //   history,     // revealed entries of earlier orders in this leg
  //   rng          // deterministic () => [0, 1) stream
  // }
  if (state.capacity < state.size) return null;
  const headroom = state.ceiling - state.cost;
  if (headroom <= 2) return null;
  return state.cost + 2;
}
```

Two ways to add one:

- **In the app:** Developer page → paste the function body, name it, press
  "Add bot to arena". It is test-run immediately and then appears in every
  bot selector (arena, replay, leaderboard, comparison).
- **In code:** add an entry `{ id, name, version, desc, bid }` to the
  `BOTS` array in the engine script block of `game/index.html`.

## Duel log format

Export produces JSON: `{ format: "botarena-duel/v1", seed, bots, orders,
legs, totals, winner, hash }`, where each leg records seats, per-order
bids/status/reasons/winner/profit, and capacity/score after every order.
Import re-validates everything against the rules — order sequence, bid
validity, winners, capacity and score bookkeeping, totals, and the log
hash — and rejects altered logs.

## Determinism

Order sequences come from a mulberry32 PRNG seeded by a string hash of the
duel seed. The log hash is a cyrb53 hash of the canonical log JSON,
shown as 12 hex characters. The Developer page's self-check (also runnable
headlessly, see below) proves same-seed reproducibility.

## Development / validation

```sh
node tools/test.mjs        # extract engine from index.html, run all checks
node tools/screenshots.mjs # regenerate screenshots/ headlessly (needs Chromium)
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts   # build dossier.json + copy game/screenshots
```

`main.ts` (Node 22+) copies `game/` and `screenshots/` to `/output`
(or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the vendored
make.fun library in `vendor/`.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
