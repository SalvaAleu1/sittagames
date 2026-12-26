# Requirements

Points games are open. Cash through agents is built and closed by default: see [cash.md](cash.md).

| Area | Requirement | Accepted when |
| --- | --- | --- |
| Accounts | Sign up with username and password; recover with a one-time code | Duplicate names are refused in any letter case; recovery replaces the code and ends all sessions |
| Game | Classic four-colour ludo for 2, 3 or 4 players: Full (4 tokens) or Quick (2 tokens, one started) | Every rule on `/rules` is enforced by the server |
| Points | 1 a step, 20 for sending a token back, 50 for each token home, shown beside each player | Points are never taken away; they add up in the profile and decide the weekly table |
| Places | The first player home wins and is paid at once; the others play on for 2nd and 3rd | Finished players are free to leave; leavers take the last free place |
| Dice | Decided by the server, checkable afterwards | A replay recalculates every roll from the published seed |
| Scheduled games | A player sets the time (now to 14 days ahead), any whole stake, 2 to 4 seats and the minimum to start | Public games with a free seat appear in the list for everyone, soonest first, filtered by players and stake |
| Waiting room | Opens at the start time. Ready players can start a 10-second countdown once the minimum is reached; full and ready starts by itself | Late players can take a seat until kickoff and never after it |
| Rounds | Unlimited rounds in one room, with a new stake from each player every round | Stakes are taken only at kickoff; players who cannot pay, are busy or are absent are left out; newcomers can join between rounds |
| Clock | 20 seconds per action, then the turn is played automatically | Three misses in a row put a player out; the others play on; the last one left wins; if everyone leaves, stakes are returned |
| Reconnection | Closing the app or losing network does not lose the match | Reopening shows the current board |
| Coins | Free stakes: 1,000 on joining, 200 a day, stakes of 0 or 10 to 100,000, 10% table fee, winner takes the rest | The ledger always sums to zero and balances never go below zero |
| Friends | Any game can be shared by link; private games are only reachable that way | Stake 0 games earn points but do not touch coins or rating |
| Leaderboards | Points earned this week (from Monday, Juba time) and rating after 5 ranked games | Rounds after the first 5 a day between the same two players |
| Tournaments | Knockout for 4 to 128 players; Saturday Cup created every week for 19:00 Juba | Prizes paid equal entries plus bonus; too few players means full refunds |
| Anti-cheat | Flags same device, same network, one-sided pairs, repeated early losses, robotic timing | Flags go to a person; nothing is punished automatically |
| Admin | Players, flags, matches, tournaments, ledger check, action log | Every admin change is logged |
