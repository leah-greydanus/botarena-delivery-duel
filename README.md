# BotArena — Delivery Duel

<!-- 提交前：按 kit readme_template 补三枚 make.fun badge（owner=leah-greydanus, repo=botarena-delivery-duel） -->

A replayable duel arena for autonomous bots. First discipline: sealed-bid
delivery orders. 30 orders (size 1–5 capacity units, price ceiling 8–28
points), each bot starts with 24 capacity, cost is 3 points per unit.
Lowest valid bid wins, ties go to seat A. The same sequence is played
twice with seats swapped. Same seed + same bots = identical duel log,
with a short log hash shown on the arena and replay screens.

## How to open

Serve this folder with any static HTTP server and open `game/index.html`,
for example: `python3 -m http.server` then visit
`http://localhost:8000/game/index.html`. No build step, no network calls.

Screens: Arena (live duel, play/pause/step), Replay (step through a
finished duel by seed, with win/lose reasons), Leaderboard (round robin,
both seat orders, 3/1/0 league points), Version comparison (Sprint v1 vs
v2 against the same opponents and seeds), Developer (bot interface plus
JSON export/import of a full duel log with hash verification).

## Bot interface

A bot is a JavaScript function receiving the visible state and returning
an integer bid, or `null` to pass:

```js
decide(state) {
  // state = { order: {index, size, ceiling}, capacityLeft,
  //           ordersLeft, seat, score, opponentScore }
  const cost = 3 * state.order.size;
  if (state.capacityLeft < state.order.size) return null;
  const bid = cost + 2;
  return bid <= state.order.ceiling ? bid : null;
}
```

Valid bid: above cost, at most the ceiling, enough capacity left.

## How to add a bot

Add an entry `{ id, name, blurb, decide }` to `REFERENCE_BOTS` in
`game/src/engine.js`. It immediately joins the arena selectors and the
leaderboard. Built-in bots: Sprint v1, Sprint v2, Marge, Taktik,
Zufall-fix — all deterministic.

![competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/competition/badge.svg)
![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leah-greydanus/botarena-delivery-duel/rank.svg)
![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)

[make.fun bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
![badge](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)
![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leah-greydanus/botarena-delivery-duel/reward.svg)
