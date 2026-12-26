# Football

## How it works

- `src/lib/football/engine.ts` is the match: 30 steps a second, all state in one array of numbers, only basic arithmetic, and chance from a seed. The same inputs always give the same match on every phone and on the server.
- `net.ts` runs online play. Each phone plays at once and guesses the other's input. When the real input arrives and differs, it goes back and replays. Inputs carry a delay of 2 steps, and a phone waits if it gets 18 steps ahead.
- `transport.ts` sends inputs through `/api/football/relay` (a Vercel WebSocket) and moves to a direct connection between the phones when the network allows. Server instances share messages with Postgres NOTIFY.
- `bot.ts` is the computer player. It presses the same buttons as a person.
- `scene.ts` draws with three.js and lowers its resolution on slow phones.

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
