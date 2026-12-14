# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/nullnoel13-lab/mountain-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/nullnoel13-lab/mountain-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)


[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/nullnoel13-lab/mountain-roguelike/blob/main/LICENSE)
[![Play in browser](https://img.shields.io/badge/play-browser%20%2F%20offline-7ee787.svg)](https://github.com/nullnoel13-lab/mountain-roguelike)
[![No dependencies](https://img.shields.io/badge/dependencies-none-blue.svg)](https://github.com/nullnoel13-lab/mountain-roguelike)

An original desktop-browser ASCII roguelike. One `@` adventurer crosses a
seeded mountain pass of **nine connected regions** (1 Trailhead → 9 The
Calling Peak), one keyboard turn at a time. Each seed sets exactly one quest —
**recover the relic, break the curse, or drive out the beast** — a carved clue
that is always true points the way, the gear you find gates the danger, and
the pass is changed when you turn back through it. Death ends the run.

Built for the make.fun bounty
[When the Mountain Calls: The ASCII Roguelike](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).

![Cover](screenshots/1-cover.png)

## The tactical choice (every ordinary encounter)

Every monster **telegraphs its intent in red tiles** before it acts, so an
ordinary encounter is a real decision, priced in plain numbers on the panel:

- `w` wolf **LUNGE** — two tiles in a line · `s` slinger **SHOOT** — a clear
  line; a `T` tree is cover · `g` goat **CHARGE** — knockback ·
  `b` bear **SMASH** — every adjacent tile · `W` wraith **DRAIN** — a ring,
  and it hates lantern light.
- Your answers: strike (bump), step to `^` high ground (+1 damage) or cover,
  **brace** `B` (half damage + counter), **flash** `1` (blind), **salt** `2`,
  **rope-pull** `3` (yank a foe onto bad footing), **stone** `F` (interrupt
  an intent). Foes standing on `: scree` or `= ice` take +1.

## Gear gates the way

| Gear | Found | Gates |
| --- | --- | --- |
| Lantern `(` | 2 Pine Shelf | lights the Dark Gallery (7); flash blinds |
| Crampons `]` | 3 Scree Field | the Icefall (4) stops sliding you into crevasses |
| Rope `R` | 5 Old Shrine | crosses the chasm in 6 Chasm Bridge |
| Salt `S` | 5 Old Shrine | wraiths, and the Curse Idol itself |

Finish the quest and **the pass changes**: night falls, an avalanche `%`
seals the old 4–5 door, ice melts to water `~`, cracks open a shorter way
down (8→5→2), and fresh hunters take the trail. Reach `<` to win.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Move/strike: `WASD` or arrows (diagonals `Q E Z C`) · Brace: `B` · Wait: `.` ·
Gear: `1–3` · Stone: `F` · Help: `?` · Restart seed: `R` · New seed: `N`.
Seed via URL: `?seed=4178`. Screenshot scenes: `?shot=cover|encounter|return|end`.

## Test & hand in

```sh
node tests/game.test.mjs                       # 16 checks, 300-seed generation sweep
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

## Structure

- `game/src/world.js` — seeded nine-region generation, quest, true clue, gear
  placement, the changed return pass
- `game/src/rules.js` — turn engine: telegraphed intents, combat, gear, the
  encounter-choice panel in numbers
- `game/src/render.js` — ASCII map + decision panel on one canvas
- `game/src/input.js`, `game/src/shots.js`, `game/src/main.js` — keys,
  screenshot scenes, boot
- `main.ts` / `vendor/makefun-game.ts` — make.fun hand-in (library unchanged)

Art: original ASCII drawn in code by nullnoel13-lab; no external asset pack used.
Original work — not a fork or port of any existing roguelike. MIT licensed.
