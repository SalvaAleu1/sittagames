# Architecture

Next.js (App Router, TypeScript) on Vercel, with Postgres on Neon. One codebase, one database, no other services.

```
Browser ── /api/* ── src/lib/server/* ── Postgres
   └── src/lib/engine.ts (same rules file on both sides)
```

- `src/lib/engine.ts`: the ludo rules as pure functions. The server runs them for real matches. The browser uses them only to show legal moves, practise and replay.
- `src/lib/server/matches.ts`: match life cycle. Every change locks the match row, so double taps and races cannot apply twice.
- `src/lib/server/rooms.ts`: scheduled games, waiting rooms and rounds. Kickoff locks the room, then the players, then their accounts, so many phones asking at once start exactly one round.
- `src/lib/server/tournaments.ts`: a step function that is safe to call at any time and by anyone.
- `src/lib/server/ledger.ts`: the only code that changes points.
- `src/lib/server/cash.ts`: wallets, codes, agents, head office and reports.
- `src/lib/server/anticheat.ts`: runs after each ranked match.

## Decisions

**Polling, not sockets.** Phones ask for changes every 1.3 seconds while the other player moves, and every 4 seconds otherwise. Turn-based play does not need more, a dropped request simply repeats, and it works on ordinary serverless hosting. The server only sends events after the last one seen.

**No background worker.** Turn clocks are settled whenever anyone looks at the match. Abandoned matches and tournaments are settled by normal traffic (at most every 8 seconds per server instance) plus a daily cron. If nobody is online, nothing needs to move.

**Fair dice.** A random seed per match, its SHA-256 stored at the start, each roll an HMAC of the seed and roll number, the seed published at the end.

**Many scheduled games.** Nothing central starts games. Each round is kicked off by the phones in that waiting room, so a hundred games at the same minute are a hundred independent short transactions. The list is read by index in pages of 30; a page takes about 2 ms with 20,000 open games.

## Capacity

Each phone makes roughly 40 requests a minute while playing. A full four-player game averages about 550 rolls to the last place, so expect 30 to 45 minutes; a quick two-player game about 5. Free plans are enough for testing and a small community, not for a busy launch. Watch function invocations on Vercel and compute hours on Neon. If polling becomes the main cost, replace the polling loop in `match/[id]/page.tsx` with a socket service; the match logic does not change.
