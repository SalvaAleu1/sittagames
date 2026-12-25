# API

JSON over HTTPS, signed in with an HTTP-only cookie. Changes must come from the same origin. Errors look like `{ "error": "message for the player", "code": "optional" }`.

| Method and path | Access | Purpose |
| --- | --- | --- |
| POST /api/auth/signup, login, logout, recover | anyone | Account access |
| POST /api/auth/password | player | Change password, returns a new recovery code |
| GET /api/me | anyone | Player, balance, current match, next tournament |
| POST /api/daily | player | Collect daily points |
| POST, DELETE /api/queue | player | Search (repeat every 2.5 s to stay in the queue), stop |
| POST /api/matches/friend, /api/matches/join | player | Create or join by code |
| GET /api/matches/:id?since=seq | player | State plus events after `seq` |
| POST /api/matches/:id/act | player | `{type: "roll"}` or `{type: "move", token}`, with `seq` |
| POST /api/matches/:id/resign | player | Resign, or close an unused invitation |
| GET /api/tournaments, /api/tournaments/:id | anyone | List, detail and bracket |
| POST, DELETE /api/tournaments/:id | player | Enter, leave |
| GET /api/leaderboard?board=week or rating | anyone | Top 100 |
| GET /api/profile | player | Recent matches and points |
| GET, POST /api/admin/* | admin | Overview, users, flags, matches, tournaments, first-admin setup |
| GET /api/health | anyone | 200 when the database is reachable and migrated |
| GET /api/cron | CRON_SECRET | Upkeep |

`act` with an old `seq` changes nothing and returns the current state, so retries are safe.
