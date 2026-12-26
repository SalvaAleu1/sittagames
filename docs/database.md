# Database

`rooms.game` and `matches.game` say which board game a row is for (`ludo` or `dominoes`). Football has its own tables: `squads`, `football_games`, `football_reports`, `football_cups`, `football_cup_players`, `football_campaigns` (migration 006).

Migrations are plain SQL in `db/migrations`, applied once each by `npm run migrate`, and automatically in production builds.

`users.score` and `match_players.score` are points earned by playing. The currency `points` in `accounts`, `rooms` and `matches` is what players see as coins.

| Table | Purpose |
| --- | --- |
| users, sessions, user_devices | Accounts, hashed session tokens, devices used |
| accounts, ledger_tx, ledger_entries | Points |
| rooms, room_members | Scheduled games and who holds a seat |
| matches, match_players, match_events | Match state, its 2 to 4 players and the full move log |
| queue | No longer used. Drop it in a later migration, with matches.p0, p1, seen0, seen1, rating0, rating1, delta0, delta1 and code |
| tournaments, tournament_players | Knockout events |
| cash_settings, cash_profiles, agents | Cash stage and limits, wallet holders, counters |
| deposits, withdrawals, cash_moves, cash_counts, office_entries | Every cash record. Finished ones are locked |
| flags, audit_log | Anti-cheat findings and admin actions |
| rate_limits | Counters for sign-in and similar actions |

## Points ledger

Double entry. Every transaction has two or more entries that sum to zero, checked by a database trigger at commit. Entries cannot be edited or deleted, also by trigger. A unique `ref` stops the same event being posted twice.

- `user:<id>`: a player's balance
- `escrow:match:<id>` and `escrow:tournament:<id>`: entries held until the result
- `sys:issue`: where points come from; its balance is minus the total issued
- `sys:fees`: table fees

`accounts.balance` is a cached total. The admin overview compares it with the entries on every load.
