# Testing

Football: `tests/football.test.ts` plays 120 full matches and checks goals, shots and that replays are identical. `tests/net.test.ts` plays two phones over simulated delay (up to 250 ms), 15% loss and a reload. `tests/dominoes.test.ts` plays 1,500 games. The server test covers squads, friendlies, claims, cups, saved competitions and the relay between two server instances.

```
npm run typecheck
TEST_DATABASE_URL=postgres://user@localhost/empty_db npm test
```

The database tests **erase the database they are given**. Never point them at production. Without `TEST_DATABASE_URL` only the rules and dice tests run.

Covered: the rules, 2,400 random full games for 2, 3 and 4 players, dice evenness, accounts, ranked settlement, dice verification, double taps, outsiders, missing players, refunds, scheduled games, late joining, repeat rounds, overfilling, 20,000 open games, pair and device limits, ledger protections, tournaments of 3, 4, 5, 7 and 8 players, and admin actions. Cash: codes used once under double scans, ID checks, fees, expiry, handovers, limits, suspension, reversal, owner limits, reports against the ledger, locked records and the switch to real money.

Before a release, also play one full match between two real phones on mobile data, switch one to airplane mode for 15 seconds during it, and check the replay.
