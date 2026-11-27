# uzura-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/udura8259/uzura-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/udura8259/uzura-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks 200 pre-token protocols by implied value, read from a sealed DefiLlama snapshot (758 protocols, 2026-11-14). The radar-2 value model derives each category's mcap/TVL multiple from the issued protocols in the snapshot itself and applies it to the unissued candidates, adjusted by seven-day growth and by how long a protocol has run with no token. Every row carries a concrete six-step farm plan with costs and times, and the dashboard lets you search, filter by category, sort, and open any protocol's model breakdown. No network, no framework: `main.ts` (Node 22, standard library only) reads `/input/snapshot.json` and writes `board.json`, `data.js`, the dashboard, the screenshots and `dossier.json` — deterministically, twice over.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
# then open out/dashboard/index.html
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=s1t1x3st&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
