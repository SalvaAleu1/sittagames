# API

Board games: `POST /api/rooms` takes `game` (`ludo` or `dominoes`), and `POST /api/matches/:id/act` takes `roll`, `move`, `play` (with `tile` and `end`) or `draw`.

Football, under `/api/football`: `GET /` lists games, cups and saved competitions; `GET squad/:team`; `POST games`, `GET games/:id`, `POST games/:id` with `join`, `line`, `leave`, `claim` or `report`; `POST cups`, `GET cups/:id`, `POST cups/:id` with `join` or `leave`; `POST campaigns`, `GET`, `POST` and `DELETE campaigns/:id`; `GET relay` is the WebSocket.

JSON over HTTPS, signed in with an HTTP-only cookie. Changes must come from the same origin. Errors look like `{ "error": "message for the player", "code": "optional" }`.

| Method and path | Access | Purpose |
| --- | --- | --- |
| POST /api/auth/signup, login, logout, recover | anyone | Account access |
| POST /api/auth/password | player | Change password, returns a new recovery code |
| GET /api/me | anyone | Player, balance, current match, next tournament |
| POST /api/daily | player | Collect daily points |
| GET /api/rooms?seats=&max=&after= | anyone | Open games, 30 a page, plus your own |
| POST /api/rooms | player | Schedule a game: `mode, seats, min, stake, startsAt, private` |
| GET /api/rooms/:id | anyone | Waiting room. Polling it keeps a player present and starts a due round |
| POST /api/rooms/:id | player | `{action}`: join, leave, ready, unready, start |
| GET /api/matches/:id?since=seq | player | State plus events after `seq` |
| POST /api/matches/:id/act | player | `{type: "roll"}` or `{type: "move", token}`, with `seq` |
| POST /api/matches/:id/resign | player | Resign; the others play on |
| GET /api/tournaments, /api/tournaments/:id | anyone | List, detail and bracket |
| POST, DELETE /api/tournaments/:id | player | Enter, leave |
| GET /api/leaderboard?board=week or rating | anyone | Top 100 |
| GET /api/profile | player | Recent matches and points |
| GET, POST /api/admin/* | admin | Overview, users, flags, matches, tournaments, first-admin setup |
| GET, POST /api/cash/wallet | player | Balance, codes and history; `action`: open, deposit, withdraw, cancel, limit, break |
| GET, POST /api/cash/agent | agent | Counter; `action`: look, settle, handover, count, move |
| GET, POST /api/cash/office | admin | Dashboard; `action`: add-agent, agent, float, collect, move, reverse, entry, count-seen, settings, go-live |
| POST /api/cash/report | agent, admin | Report for a period. Agents get only their own counter |
| GET /api/health | anyone | 200 when the database is reachable and migrated |
| GET /api/cron | CRON_SECRET | Upkeep |

`act` with an old `seq` changes nothing and returns the current state, so retries are safe.
