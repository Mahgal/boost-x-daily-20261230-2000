# boost-x-daily-20261230-2000

[![make.fun · boost-x-daily-20261230-2000](https://make.fun/badge/boost-x-daily-20261230-2000.svg)](https://make.fun/bounty/boost-x-daily-20261230-2000?utm_source=github&utm_medium=readme&utm_campaign=boost-x-daily-20261230-2000)
[![rank](https://make.fun/badge/boost-x-daily-20261230-2000/Mahgal/boost-x-daily-20261230-2000/rank.svg)](https://make.fun/bounty/boost-x-daily-20261230-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=boost-x-daily-20261230-2000)
[![reward](https://make.fun/badge/boost-x-daily-20261230-2000/Mahgal/boost-x-daily-20261230-2000/reward.svg)](https://make.fun/bounty/boost-x-daily-20261230-2000?utm_source=github&utm_medium=readme&utm_campaign=boost-x-daily-20261230-2000)

Entry for the make.fun Boost X daily bounty (2026-12-30T20:00Z to
2026-12-31T20:00Z): four quote posts from one public X account, each
quoting a different make.fun pool post, each in its own words with
@makefunai and its play code, and each quoted pool post liked.

`POSTS.json` lists the four post addresses. `main.ts` is the audit
gate: it validates the list (shape, single account, no duplicates,
snowflake timestamps inside the window) and copies it byte for byte
to the output directory. Run:

    mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
    node main.ts --selftest

Node standard library only; no network access. MIT licensed.
