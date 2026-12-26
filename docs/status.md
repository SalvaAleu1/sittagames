# Status

## Finished (25 December 2026)

- Stage 1: accounts, ludo, matchmaking, turn clock, reconnection, points ledger, friend games, practice
- Stage 2: leaderboards, tournaments, weekly Saturday Cup
- Stage 3: anti-cheat flags, replays, dice check, admin panel, action log
- Brand, icons and installable web app
- 26 December 2026: classic four-colour board with pawns; games for 2, 3 or 4 players; scheduled games with waiting rooms, free stakes and unlimited rounds
- 26 December 2026: offline-style points, places and current ranking, blue game table with white dice

- 26 December 2026: front page is a plain list of games, with one page per game
- 26 December 2026: ludo points of 2 a hit and 10 a token home, plus place points; two tokens of one colour cannot share an open square
- 26 December 2026: dominoes, online for 2 to 4 players and against the computer
- 26 December 2026: football, online and against the computer, with leagues, Champions Cup, World Cup, cups for 4 or 8 friends and squads that refresh from Wikipedia. See [football.md](football.md)

- 26 December 2026: football rebuilt for feel after the owner's first match (faster play, reliable shots and passes, hold-to-tackle, simple buttons with hints, new player models, replays, substitutions, 2026/27 laws)
- 26 December 2026: football stakes, two-step login, backups, Help page, go-live checklist

## Outstanding

- Licences for club, competition and player names before football earns money. See [football.md](football.md)
- Football between two real phones on Juba networks has not been measured. Use /football/check and a real match
- The exact place bonus in the offline ludo app the owner plays is unknown. Sitta uses 4, 3, 2, 1

- Buy sittagames.com and connect it
- Support phone number to enter under Money, Settings
- Legal review of the terms and privacy pages
- Trademark check: "Sitta" is also a Gulf card game and appears in other apps, so always use "Sitta Ludo" for the game
- Arabic and Juba Arabic translations
- Notifications when a scheduled game or tournament match starts
- Load testing before a public launch

## Built and closed

Cash through agents, in test money. Real pounds need a licence: see [cash.md](cash.md) for the full list.

## Decisions

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-12-26 | Football can have stakes, settled only from inputs the server records | The owner expects football to earn most. A player must not be able to fake a score or escape a loss by quitting |
| 2026-12-26 | Cash football has its own switch, off by default | Player and club names need licences first |
| 2026-12-26 | One go-live button behind a checklist | Opening before agents, support, backups or two-step login are ready would put players' money at risk |
| 2026-12-26 | Ludo: 2 a hit, 10 a token home, then 4-3-2-1 for places (3-2-1 and 2-1 with fewer players) | First two set by the owner. Place points follow ludoonline.cc and similar scoring guides |
| 2026-12-26 | Dominoes: draw game, double six, first to 100 or 50 | The common offline rules |
| 2026-12-26 | Football runs on both phones and goes back when a guess was wrong | Waiting for a server in Frankfurt on each step would feel slow in Juba |
| 2026-12-26 | All football teams are equally strong | Fair online, and no invented ratings of real people |
| 2026-12-26 | Plain team colours, neutral competition names, no badges, logos or photos | Those belong to clubs and leagues |
| 2026-12-25 | Player against player with a table fee, not house betting | No betting risk for the company |
| 2026-12-25 | Points only through stage 3 | Test demand before legal and financial risk |
| 2026-12-25 | Keep the brand separate from Sawa Group | Gambling links could affect payment partners later |
| 2026-12-25 | Vercel, Neon and polling | One free deployment, tolerant of weak networks |
| 2026-12-25 | Neon rather than Supabase | The Supabase account is at its limit of 2 free projects, and Neon keeps Sitta separate |
| 2026-12-26 | Points work as in offline ludo apps; the free stake currency is now called coins | "Points" meant two things. The database still calls the free currency `points` |
| 2026-12-26 | Play on for places after the first player is home, replacing the early end | That is how people play offline |
| 2026-12-26 | Cash goes through agents at counters, with 10% from each pot and 10% on withdrawals | Same way players already use betting shops in South Sudan |
| 2026-12-26 | Real money locked behind a licence; test money for training | Running unlicensed gaming is an offence for the owner and the agents |
| 2026-12-26 | Scheduled games replace the "Find opponent" queue and friend codes | One list keeps a small community together instead of splitting it three ways |
| 2026-12-26 | Winner takes the pot | Clear for stakes |
| 2026-12-26 | Only the first 5 rounds a day between a pair are rated | Unlimited rounds would otherwise let friends farm the leaderboard |
| 2026-12-25 | No house bots in ranked play | Trust. The practice computer is clearly labelled |
