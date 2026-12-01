[![Launch Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/mumarkq/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/mumarkq/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Launch Radar

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It reads a sealed snapshot of every protocol DefiLlama tracks, finds the protocols that still record no token and are not a wrapped, staked or bridged product of one that trades, ranks them by what their launch would be worth, and hands in a static dashboard with the board, a detail view for every protocol, and a farm plan on each row.

## How the ranking is built

The implied value follows only from the snapshot's own figures — no protocol name is ever special-cased, and the same function scores every row:

```
implied = TVL × category multiple
        × (1 + clamp(change_7d, -60, 120) / 100 × 0.5)
        × (0.6 + min(age, 1095) / 1095 × 0.4)
        × (1 + 0.03 × min(chains − 1, 5))
```

- **Category multiple** — the median market-cap-to-TVL ratio of the snapshot's tokenized protocols in that category, shrunk toward the global median with a prior weight of 4 and clamped to [0.05, 3.0]. A category with no tokenized protocol takes the global median. This is the market's own multiple for the category, fitted from the snapshot, not a flat constant.
- **Growth** — the protocol's 7-day TVL change, clamped, worth half its weight.
- **Maturity** — how long the protocol has run with no token (days since it was first listed; unknown counts as 365), from 0.6 for a new protocol to 1.0 at three years.
- **Chains** — 3% per extra chain, up to five.

The board carries the whole watchlist (40 protocols at or above the $50M TVL floor) plus the 160 pre-token protocols below the floor with the most TVL — the early radar. Live-token protocols are kept apart in their own view, shown with the market's own market cap, never mixed into the ranked board.

Each row also carries a six-step farm plan, derived from the protocol's own record (category, chains, TVL, age): a core action, a weekly action, a hold period, a points check and a log — each step stating what it costs and how long it takes.

## Run it

Node 22 or later, no install, no network:

```sh
node main.ts --input kit/input/snapshot.json --output out
```

With no flags it reads `/input/snapshot.json` and writes `/output`, the paths the harness gives it. It writes `board.json`, `dashboard/` (the page, with `data.js` built from the same board), `screenshots/` and `dossier.json`, every file mode 0644, and two runs on the same snapshot produce identical bytes.

## Layout

- `main.ts` — the runner: read the snapshot, score it, write the whole output directory.
- `lib/model.ts` — the model: the fitted multiples, the implied value, the board, the farm plans, the snapshot parsing and the board checks.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js` and `farm.js`. It renders with no network. `data.js` is written by `main.ts`.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied byte-identical from the kit.
- `screenshots/` — the board, a protocol's detail view and a filtered view.

## Snapshot

The sealed snapshot is DefiLlama's protocol list as fetched 2026-11-14, `as_of` 2026-11-14, with a $50,000,000 watchlist floor. The kit's copy is in `kit/input/snapshot.json`; the entry ships only the board it produces, not the snapshot.

## License

MIT — see `LICENSE`.
