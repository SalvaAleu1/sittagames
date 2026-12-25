# Requirements

Scope: stages 1 to 3, points only. There is no real money anywhere in the system.

| Area | Requirement | Accepted when |
| --- | --- | --- |
| Accounts | Sign up with username and password; recover with a one-time code | Duplicate names are refused in any letter case; recovery replaces the code and ends all sessions |
| Game | 1v1 ludo, Quick (2 tokens, one started) and Classic (4 tokens) | Every rule on `/rules` is enforced by the server |
| Dice | Decided by the server, checkable afterwards | A replay recalculates every roll from the published seed |
| Matchmaking | Same length and table, similar rating, wider the longer you wait | 20 simultaneous searchers each get exactly one match |
| Clock | 20 seconds per action, then the turn is played automatically | Three misses in a row lose the match; if both leave, entries are returned |
| Reconnection | Closing the app or losing network does not lose the match | Reopening shows the current board |
| Points | 1,000 on joining, 200 a day, tables of 50, 200 and 1,000, 10% table fee | The ledger always sums to zero and balances never go below zero |
| Friends | Private game by code or WhatsApp link | No effect on points or rating |
| Leaderboards | Wins this week (Monday, Juba time) and rating after 5 ranked games | Friendly games are not counted |
| Tournaments | Knockout for 4 to 128 players; Saturday Cup created every week for 19:00 Juba | Prizes paid equal entries plus bonus; too few players means full refunds |
| Anti-cheat | Flags same device, same network, one-sided pairs, repeated early losses, robotic timing | Flags go to a person; nothing is punished automatically |
| Admin | Players, flags, matches, tournaments, ledger check, action log | Every admin change is logged |
