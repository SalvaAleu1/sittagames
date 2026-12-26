# Football

## How it works

- `src/lib/football/engine.ts` is the match: 30 steps a second, all state in one array of numbers, only basic arithmetic, and chance from a seed. The same inputs always give the same match on every phone and on the server.
- `net.ts` runs online play. Each phone plays at once and guesses the other's input. When the real input arrives and differs, it goes back and replays. Inputs carry a delay of 2 steps, and a phone waits if it gets 18 steps ahead.
- `transport.ts` sends inputs through `/api/football/relay` (a Vercel WebSocket) and moves to a direct connection between the phones when the network allows. Server instances share messages with Postgres NOTIFY.
- `bot.ts` is the computer player. It presses the same buttons as a person.
- `scene.ts` draws with three.js and lowers its resolution on slow phones.

## Feel

`tests/feel.test.ts` measures what a beginner gets: about 80% of tapped passes reach a team-mate, a shot from the penalty spot scores about 4 times in 10, and holding Tackle wins the ball in under 2 seconds. Change speeds and chances in `engine.ts` only with that test open.

Players are drawn as one mesh (`body.ts`) bent on the graphics chip for all 22 at once, with their shadows. Each phone reports its frame rate and how often it waited in `football_reports.speed`:

    SELECT speed, created_at FROM football_reports ORDER BY created_at DESC LIMIT 20;

## Laws

Follows the 2026/27 Laws where they fit: 8 seconds for a keeper then a corner, 5-second countdowns for throw-ins and goal kicks, 5 substitutes in 3 stoppages plus one more in extra time, stoppage time, extra time and penalties with no golden goal, back-passes, offside, advantage, second yellow, red for denying a clear chance, and defeat below seven players. Left out: handball, injuries, video review and the 10-second limit for leaving the pitch.

## Stakes

Games and cups can be free, for coins, or for cash when that is allowed. Both stakes are held at kick-off (a cup collects entries when it fills). Staked games are `strict`: they always need a winner, messages go only through our server, and it writes down each player's inputs in `football_inputs`. The result is worked out from that record. If play stops, the player whose inputs stopped first loses. If both stopped together, stakes go back.

What this cannot stop: a changed app that presses buttons better than a person, or two people agreeing a result. Watch the same signs as in ludo.

## Squads

`src/lib/server/squads.ts` reads each team's article on English Wikipedia. Every squad is refreshed by the daily job, and again when someone opens a team not checked for 20 hours. If an article cannot be read, the last good squad stays and `squads.problem` says why. Loaned-out, youth and former players are left out. The text is CC BY-SA, so the credit under each squad must stay.

Teams and competitions for 2026-27 are in `teams.ts`. Update them each summer for promotion, relegation and European places.

    SELECT team, problem, updated_at FROM squads WHERE problem IS NOT NULL;

## Simplified on purpose

- Champions Cup: 8 league games, then the top 16 go straight to knockouts. The real one has a play-off round first.
- World Cup: the real 48 teams in their 2026 groups, then the last 32, but the knockout draw is by ranking.
- All teams are equally strong.

## Before football earns money

Real player names, club names and competition names normally need licences for commercial use (player unions such as FIFPRO, clubs and leagues). Take legal advice, get licences, or switch to invented names by editing `teams.ts` and turning off the squad reader. Do not add badges, logos, kits or photos.
