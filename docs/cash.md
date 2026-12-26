# Cash through agents

Players deposit and withdraw at counters. The owner sees every movement and what is owed at any moment.

## Stages

| Stage | What happens |
| --- | --- |
| TEST, closed | The default. Nobody but the owner sees cash |
| TEST, open | Everything works with test money, marked on every screen, receipt and report |
| SSP | Real pounds. Needs a licence number, issuer and end date, the owner's password and a typed confirmation. One way only. Starts from zero |

Closing cash stops deposits and cash games. Withdrawals always work. In SSP, cash closes by itself after the licence date.

**Do not switch to SSP without a licence.** Section 340 of the Penal Code Act 2008 makes it an offence to keep, or help run, a public gaming house without a licence or permission. That reaches agents as well.

## Turning it on

Money, Settings shows a checklist. The button works only when every needed item is done: two-step login for the owner, an active agent, a support phone number, paid hosting, a backup from the last 7 days and balanced books. Then enter the licence and confirm. Cash opens at once. TEST is now called training and is only for practising with agents.

Football stakes in cash have their own switch, off by default. See [football.md](football.md).

## Flow

1. Deposit: the player makes an 8-digit code (48 hours). The agent enters it, checks ID on the first visit, counts the cash and confirms. The wallet changes and a receipt number is issued.
2. Game: every player stakes the same. The winner gets the pot less 10%.
3. Withdrawal: the player confirms with their password and gets a 10-digit code (7 days). The amount is set aside at once. The agent checks ID, pays the amount less 10% and confirms.
4. Handover: the agent records cash given to head office. It stays on the agent's record until the owner confirms. Cash sent to an agent works the same way in reverse.
5. Count: each day the agent enters the cash counted. Any difference needs a reason and goes to the owner.

## The books

Cash the business holds is negative in the ledger, what it owes is positive, and the total is always zero. So:

cash at head office + cash at counters = owed to players + net margin still held + owner's capital

| Account | Meaning |
| --- | --- |
| `cash:<cur>:<user>` | A player's wallet |
| `escrow:match:<id>`, `escrow:withdrawal:<id>` | Stakes in play, withdrawals waiting |
| `agent:<cur>:<user>` | Cash an agent holds |
| `hq:<cur>` | Cash at head office |
| `fees:<cur>:game`, `fees:<cur>:withdraw` | The two 10% fees |
| `spent:<cur>`, `drawn:<cur>`, `capital:<cur>` | Taxes, commission and costs; profit taken; owner's money |

Net margin = fees less taxes, commission and costs recorded. Points, TEST and SSP are separate currencies and cannot meet in one transaction.

## Controls

- A code works once, even if two agents enter it together.
- Agents cannot serve themselves, and staff accounts cannot hold or play for cash.
- Deposits stop when a counter reaches its cash limit. Payments stop when it has no cash.
- Suspending an agent works on their next tap. An agent holding real cash cannot be removed.
- Finished deposits, withdrawals and handovers cannot be edited or deleted, by database trigger. A wrong deposit is reversed, once, with a reason, and both entries stay.
- Head office cannot record spending or profit that would touch players' money.
- Reports take totals from the ledger and check them against every receipt.
- Players can set a daily deposit limit and take a break.

## What software cannot do

- It cannot see cash given to an agent without a code. Tell players: no receipt in your wallet means no deposit.
- It cannot tell whether an ID is genuine.
- It cannot stop an agent from running off with cash. Keep limits low, collect often, and hold a signed agreement and a deposit from each agent.

## Before real money

- Licence, and written confirmation of the tax base and rates. Press reports of the Financial Act 2024/2025 give a 24% gross gaming tax, a 10% excise and a 20% royalty on platform vendors. The 34% guide in Settings is a placeholder.
- Legal review of the terms, privacy page and agent agreement.
- Paid hosting: Vercel's free plan is for non-commercial use, and Neon's free plan keeps only a short restore window. Add daily backups kept elsewhere.
- An outside security review. (Two-step login is built. The owner cannot go live without it and agents cannot serve real money without it.)
- A support phone line. Enter it under Money, Settings. It appears on the Help page.
