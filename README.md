# Emberglow Terrace — a rooftop gardening game

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/ghalydongdong/best-gardening-game-emberglow-terrace/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/ghalydongdong/best-gardening-game-emberglow-terrace/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

An original gardening game for the make.fun **"Make the best gardening game"** bounty.
Ten late-summer days on a rooftop terrace above the city: sow strawberry, sunflower,
chili and moonflower in twelve terracotta planters, keep them watered from the rain
barrel, chase the snails, let the bees pollinate your sunflowers — and sell the whole
basket to the dusk cart when the sun goes down. Earn **250 coins** before the season
ends and the terrace names you its **Keeper**.

The game is plain static files — no build step, no libraries, no network requests.
It plays offline in a desktop browser from its own files.

## Play it

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or simply open game/index.html in a desktop browser
```

## How to play

| Input | Action |
| --- | --- |
| **W A S D** / arrow keys | Walk the terrace |
| **Mouse** | Click a planter (or the barrel, or the cart) — you walk over and work it |
| **1** / **2** / **3** / **4** | Seeds · watering can · hand · trowel |
| **Q** | Change the seed in hand |
| **F** | Refill the watering can at the rain barrel |
| **B** | Buy the seed in hand at the dusk cart |
| **Space** | Use the tool in hand on the nearest planter |

- **Four crops, four tempers.** Strawberries are quick and sweet; sunflowers take
  longer and pay better; chilies are a slow burn; moonflowers only grow at dusk —
  and are worth the most.
- **Water is growth.** A crop only grows in moist soil — watch for the little blue
  droplet over a thirsty bed. Leave a bed bone-dry too long and it wilts; clear it
  with the trowel and it becomes compost.
- **Bees do the pollinating.** A sunflower in bloom calls the bees; a pollinated
  bloom pays 3 extra coins at harvest.
- **Snails move in** on growing crops. Swat them with your hand before they nibble
  the growth away.
- **Weather runs the season.** The calendar up top shows all ten days: sunny days
  dry the beds fastest, and a rainy day waters every bed for free.
- **Dusk settles up.** Whatever is in your harvest basket sells when the day ends.
  Seeds cost coins at the cart, so spend like a gardener, not a gambler.

## Layout

- `main.ts` — the hand-in program (Node 22): copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — make.fun's game library, copied from the kit unchanged.
- `game/` — the playable game: `index.html` plus ES modules under `game/src/`
  (`main.js` the engine and art, `world.js` the season and garden data,
  `audio.js` synthesized sounds — no audio files, `shots.js` deterministic
  screenshot scenes).
- `screenshots/` — real renders of this game's own code, taken in a headless
  desktop browser (see `shots.json` for the scene each one shows).
- `serve.ts` — a tiny local static server for play-testing.

## License

MIT — see `LICENSE`.
