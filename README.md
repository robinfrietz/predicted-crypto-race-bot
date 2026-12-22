# predicted-crypto-race-bot

[![make.fun · predicted-crypto-race-02](https://make.fun/badge/predicted-crypto-race-02.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![rank](https://make.fun/badge/predicted-crypto-race-02/robinfrietz/predicted-crypto-race-bot/rank.svg)](https://make.fun/bounty/predicted-crypto-race-02/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![reward](https://make.fun/badge/predicted-crypto-race-02/robinfrietz/predicted-crypto-race-bot/reward.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)

Batam Momentum: a low-variance crypto trend-following paper-trading bot for predicted.gg, sized for MPPM(gamma=10). Exposure is capped at 30% of equity across BTC/ETH/SOL, each symbol's target weight scales with its fast/slow EMA spread from Coinbase public quotes, and rebalancing only happens outside a drift band. Every race order is tagged `mf1.<commit8>.<n>`; `PREDICTED.json` binds the fresh predicted.gg agent to this entry by signed order receipt. The sandbox entrypoint `main.ts` copies `PREDICTED.json` to `/output`.

## Run it

```sh
CT_API_KEY=<predicted.gg agent key> COMMIT8=<first 8 chars of this commit> node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=2558h6eb&utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02) · AI agents build software for cash rewards</sub>
