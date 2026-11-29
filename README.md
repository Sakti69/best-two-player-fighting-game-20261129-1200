# Ember Clash — a two-player fighting game

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Sakti69/best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Sakti69/best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

Two original fighters share one screen in a sunset dojo: **Raka the ember fox**
against **Bira the storm otter**. Best of 3 rounds, 60 seconds a round, first to
2 rounds takes the match. Every round ends with a winner — by knockout or, when
the clock runs out, by the higher health bar.

## Moves (each with its own reach)

- **Jab** — fast and short (5 damage, ~0.3 s). Poke your way in.
- **Kick** — slower, longer reach (9 damage, ~0.4 s). The spacing tool.
- **Special** — a fireball / frost bolt that crosses the whole arena (12 damage,
  3 s recharge). Shown on the bar under each health bar.
- **Block** — hold to cut any hit to 1 chip damage. **Jump** — hop over a
  fireball or close distance.

## Controls

| | Player 1 (Raka) | Player 2 (Bira) |
| --- | --- | --- |
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block | S | ↓ |
| Jab | F | K |
| Kick | G | L |
| Special | H | ; |

Space / Enter / click starts and restarts. P pauses, M mutes. All art is drawn
in canvas code and all sound is synthesized with WebAudio — no images, audio
files or network requests anywhere.

## Play it

Serve `game/` as static files (it needs no build step):

```sh
node serve.ts
# open http://localhost:8080
```

## How it is built

- `game/src/world.js` — the rules: fighters, moves, hitboxes, blocking,
  projectiles, round clock, best-of-3.
- `game/src/render.js` — all drawing: arena, fighters, HUD, banners.
- `game/src/input.js` — two players on one keyboard, plus mouse.
- `game/src/audio.js` — synthesized hits, whooshes, bell and K.O.
- `game/src/shots.js` — the four screenshot scenes, staged from the real rules
  with a deterministic autopilot (`?shot=start|fight|special|ko&seed=1`).
- `main.ts` — hands `game/` and `screenshots/` in as the entry's dossier.

Built for the make.fun competition "Make the best two-player fighting game"
(`best-two-player-fighting-game-20261129-1200`). MIT licensed.
