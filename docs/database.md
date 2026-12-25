# Database

Migrations are plain SQL in `db/migrations`, applied once each by `npm run migrate`, and automatically in production builds.

| Table | Purpose |
| --- | --- |
| users, sessions, user_devices | Accounts, hashed session tokens, devices used |
| accounts, ledger_tx, ledger_entries | Points |
| matches, match_events | Match state and the full move log |
| queue | Players searching now |
| tournaments, tournament_players | Knockout events |
| flags, audit_log | Anti-cheat findings and admin actions |
| rate_limits | Counters for sign-in and similar actions |

## Points ledger

Double entry. Every transaction has two or more entries that sum to zero, checked by a database trigger at commit. Entries cannot be edited or deleted, also by trigger. A unique `ref` stops the same event being posted twice.

- `user:<id>`: a player's balance
- `escrow:match:<id>` and `escrow:tournament:<id>`: entries held until the result
- `sys:issue`: where points come from; its balance is minus the total issued
- `sys:fees`: table fees

`accounts.balance` is a cached total. The admin overview compares it with the entries on every load.
