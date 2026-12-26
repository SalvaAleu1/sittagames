# Security

- Passwords and recovery codes: scrypt with a random salt. Session tokens: 256 random bits, stored only as a hash.
- Cookies are HTTP-only, Secure and SameSite=Lax. Every change also checks the request origin.
- Sign-up, login, recovery, code entry and admin setup are rate limited.
- The browser never decides dice, moves, results or points. It sends "roll" or "move token n".
- Seeds of live matches are never sent to anyone, including admins.
- Admin pages answer "Not found" to other players. Admin changes are logged in a table that cannot be edited.
- Headers: content security policy, no framing, no content sniffing, HSTS.
- No email, phone number or real name is collected. Network addresses are stored only as keyed hashes.

## Football

- Each phone sends both players' inputs at the end. The server plays the match again from them, so a score cannot be typed in. If the two reports differ, a friendly is cancelled and a cup game is played again.
- A changed app could still press buttons faster or more accurately than a person. That is one reason football has no stakes.
- The relay accepts only the two players of a live game, from this site, at up to 90 messages a second.

## Known limits

- Anyone with direct database access could read a live match's seed. Limit who has it.
- Device checks use a cookie, so clearing it or using a second phone gets past them. That is why rating limits per pair and result patterns are checked too.
- A careful bot that imitates human timing will not be flagged by timing alone.
- The content policy allows inline scripts, which Next.js needs for static pages.
- There is no two-step login for admins. Use a long, unique password.
- Real money has its own checklist in [cash.md](cash.md).
