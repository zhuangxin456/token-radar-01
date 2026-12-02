[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zhuangxin456/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zhuangxin456/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — pre-token protocols, priced before they launch

A ranked board of every DefiLlama protocol that still has **no token**, priced by what its
launch would be worth, built for the make.fun bounty "Token Radar" (token-radar-01).

Running `main.ts` (Node 22) reads the sealed DefiLlama snapshot, scores 200 pre-token
protocols, and writes `board.json`, a static `dashboard/`, `screenshots/` and a
`dossier.json` to the output directory:

```
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

## The model (radar-2)

Implied launch value is priced off the snapshot's own market, never a flat guess:

- **Peer multiple** — within each category, the median market-cap ÷ TVL of protocols that
  already trade. A pre-token protocol is priced at its own category's median (111 of 200
  rows); categories with too few traded peers fall back to the market-wide median.
- **Momentum** — 7-day TVL change, clamped to [−50%, +100%] and weighted 0.35.
- **Maturity** — 0.65–1.00 over three years of tracked history: older protocols are
  likelier to launch and price as going concerns.
- **Breadth** — +1.2% per additional chain, capped at 12: distribution a launch can
  price in.

Coverage: all 40 watchlist protocols (TVL ≥ $50M, tokenless, not a wrapped/staked
product) plus the 160 largest pre-token protocols below that floor — the early radar.
Wrapped, staked, bridged and exchange products of tokens that already trade are excluded.

## The dashboard

A static page (no network, no build step) with a filterable, sortable board, a detail
view per protocol showing the full valuation arithmetic and a category-specific farm
plan, a live-token view of the peer market the prices come from, and a model lab whose
sliders re-rank the board live under changed weights.

## Files

- `main.ts` — the program; `lib/model.ts` — the model and the board gate
- `vendor/makefun-board.ts` — the kit's board library, unmodified
- `dashboard/` — the static dashboard; `screenshots/` — renders of its three views
- `LICENSE` — MIT
