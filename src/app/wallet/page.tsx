"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Amount, spaced, Sums, TestNote } from "@/components/Money";
import { Loading, Members, Problem, useAction, useMe } from "@/components/Shell";
import { call, money, signed, when } from "@/lib/client";
import { DEPOSIT_CODE_HOURS, WITHDRAW_CODE_DAYS, WITHDRAW_FEE_PERCENT, withdrawFee } from "@/lib/rules";

export default () => <Members why="Log in to open your wallet"><Wallet /></Members>;
function Wallet() {
  const { refresh } = useMe(), [w, setW] = useState<any>(null), [error, setError] = useState(""), [tab, setTab] = useState<"in" | "out">("in"), [amount, setAmount] = useState(""), a = useAction(), b = useAction();
  useEffect(() => { let on = true; const load = () => call("cash/wallet").then((r) => on && (setW(r), setError("")), (e) => on && setError(e.message)); load(); const t = setInterval(() => { if (!document.hidden) load(); }, 6000); return () => { on = false; clearInterval(t); }; }, []);
  if (!w) return error ? <Problem text={error} /> : <Loading />;
  const send = async (body: object) => { setW(await call("cash/wallet", "POST", body)); await refresh(); }, cur = w.stage, n = Number(amount), fee = withdrawFee(n);
  if (w.staff) return <section className="panel narrow"><h1>No cash wallet for staff</h1><p>Agent and admin accounts cannot hold or play for cash. Use a separate personal account.</p></section>;
  if (!w.profile) return !w.open ? <section className="panel narrow"><h1>Cash games are closed</h1><p>Points games are open.</p><Link className="btn red" href="/play">Find a game</Link></section> : (
    <form className="panel narrow" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); a.run(() => send({ action: "open", name: f.get("name"), phone: f.get("phone"), adult: f.get("adult") === "on" })); }}>
      <h1>Open your cash wallet</h1><TestNote stage={cur} />
      <p>Bring your ID the first time you visit a counter. The agent checks that your name matches and that you are 18 or over.</p>
      <label className="field">Full name, as on your ID<input name="name" autoComplete="name" maxLength={80} /></label>
      <label className="field">Phone number<input name="phone" type="tel" autoComplete="tel" placeholder="0912 345 678" maxLength={20} /></label>
      <label className="check"><input type="checkbox" name="adult" /><span>I am 18 or over and accept the <Link href="/terms">terms</Link>. I can lose the money I stake.</span></label>
      <Problem text={a.error} /><button className="btn red big" disabled={a.busy}>Open wallet</button></form>);
  const brk = w.profile.breakUntil;
  return (
    <>
      <TestNote stage={cur} />
      <div className="cols" style={{ display: "grid", gap: "1rem" }}>
        <section className="panel"><p>Your balance</p><p className="big-money">{money(w.balance, cur)}</p>
          {w.codes.map((c: any) => <div className="slip" key={c.id}><div className="split"><b>{c.type === "deposit" ? "Deposit code" : "Withdrawal code"}</b><span>{money(c.type === "deposit" ? c.amount : c.amount - c.fee, cur)}</span></div><div className="code">{spaced(c.code)}</div>
            <p className="soft">{c.type === "deposit" ? "Give this code and the cash to an agent." : `Show this code and your ID to an agent. You receive ${money(c.amount - c.fee, cur)}. Tell nobody else this code.`} Works until {when(c.expires_at)}.</p>
            <button className="link" disabled={a.busy} onClick={() => a.run(() => send({ action: "cancel", id: c.id }))}>Cancel this code</button></div>)}
          <div className="choices">{([["in", "Deposit"], ["out", "Withdraw"]] as const).map(([k, t]) => <button key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setAmount(""); a.setError(""); }}><b>{t}</b></button>)}</div>
          {tab === "in" ? (!w.open || brk ? <p>{brk ? `You are taking a break from cash until ${when(brk)}.` : "Deposits are closed at the moment. You can still withdraw."}</p> :
            <form onSubmit={(e) => { e.preventDefault(); a.run(async () => { await send({ action: "deposit", amount: n }); setAmount(""); }); }}>
              <Amount label="How much will you deposit?" value={amount} set={setAmount} hint={`From ${money(w.limits.minDeposit, "SSP")} to ${money(w.limits.maxDeposit, "SSP")}. No fee.`} />
              <Problem text={a.error} /><button className="btn red big" disabled={a.busy || !n}>Get deposit code</button><p className="soft">Take the code and the cash to any <Link href="/counters">counter</Link> within {DEPOSIT_CODE_HOURS} hours. Your balance changes when the agent confirms.</p></form>)
          : <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, password = new FormData(form).get("password"); a.run(async () => { await send({ action: "withdraw", amount: n, password }); setAmount(""); form.reset(); }); }}>
              <Amount label="How much will you withdraw?" value={amount} set={setAmount} hint={`From ${money(w.limits.minWithdraw, "SSP")}. The fee is ${WITHDRAW_FEE_PERCENT}%.`} />
              {n > 0 && <Sums rows={[["From your wallet", money(n, cur)], [`Withdrawal fee, ${WITHDRAW_FEE_PERCENT}%`, money(-fee, cur)]]} total={["Cash you receive", money(n - fee, cur)]} />}
              <label className="field">Your password<input type="password" name="password" autoComplete="current-password" /></label>
              <Problem text={a.error} /><button className="btn red big" disabled={a.busy || !n || n > w.balance}>{n > w.balance ? "Not enough money" : "Get withdrawal code"}</button><p className="soft">The money is set aside until an agent pays you. An unused code ends after {WITHDRAW_CODE_DAYS} days and the money returns to your wallet.</p></form>}
        </section>
        <section className="panel"><h2>Everything in and out</h2>{w.activity.length ? <ul className="list">{w.activity.map((e: any) => <li key={e.id}><span>{e.memo}<small>{when(e.created_at)}{e.counter && `, ${e.counter}`}{e.receipt && `, receipt ${e.receipt}`}</small><small>Balance after: {money(e.balance_after, cur)}</small></span><span className={e.amount > 0 ? "up" : "down"}>{signed(e.amount)}</span></li>)}</ul> : <p>Nothing yet. Make a deposit code to begin.</p>}</section>
      </div>
      <section className="panel"><h2>Stay in control</h2>
        <p>{w.profile.dayLimit ? `You can deposit up to ${money(w.profile.dayLimit, cur)} a day.` : "You have not set a daily deposit limit."}{w.profile.nextLimit && ` From ${when(w.profile.nextLimit.from)}: ${w.profile.nextLimit.max ? money(w.profile.nextLimit.max, cur) : "no limit"}.`}</p>
        <form className="row" style={{ flexWrap: "nowrap" }} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("max")).replace(/\D/g, ""); b.run(() => send({ action: "limit", max: v ? Number(v) : null })); }}><input name="max" inputMode="numeric" aria-label="Daily deposit limit" placeholder="Daily limit in SSP, empty for none" /><button className="btn" disabled={b.busy}>Set</button></form>
        <p className="soft">A lower limit starts now. A higher one starts after 24 hours.</p>
        <h3>Take a break from cash</h3><p className="soft">You cannot deposit or join cash games during a break, and it cannot be shortened. Withdrawals still work.</p>
        <div className="row">{[[1, "1 day"], [7, "7 days"], [30, "30 days"], [180, "6 months"]].map(([d, t]) => <button key={d} className="btn small line" disabled={b.busy} onClick={() => { if (window.confirm(`Take a break from cash for ${t}? You cannot undo this.`)) b.run(() => send({ action: "break", days: d })); }}>{t}</button>)}</div><Problem text={b.error} /></section>
    </>
  );
}
