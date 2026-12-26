"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Amount, Sums, TestNote } from "@/components/Money";
import { Report } from "@/components/Report";
import { Loading, Members, Problem, useAction } from "@/components/Shell";
import { call, money, num, when } from "@/lib/client";
const TABS = ["Overview", "Agents", "Reports", "Office cash", "Settings"] as const;
type Send = (body: object) => Promise<void>;
export default () => <Members why="Log in to continue"><Office /></Members>;
function Office() {
  const [d, setD] = useState<any>(null), [error, setError] = useState(""), [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const load = useCallback(() => call("cash/office").then((r) => { setD(r); setError(""); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 5000); return () => clearInterval(t); }, [load]);
  if (!d) return error ? <section className="panel narrow"><h1>{error}</h1><Link className="btn" href="/play">Back to games</Link></section> : <Loading />;
  const send: Send = async (body) => setD(await call("cash/office", "POST", body)), P = { d, send };
  return <>
    <div className="head no-print"><h1>Money and agents</h1><span>{d.settings.open ? "Cash is open" : "Cash is closed"}{error && ". No connection"}</span></div>
    <div className="no-print"><TestNote stage={d.settings.stage} /></div>
    <div className="row no-print">{TABS.map((t) => <button key={t} className={`btn small ${t === tab ? "" : "line"}`} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === "Overview" ? <Overview {...P} /> : tab === "Agents" ? <Agents {...P} /> : tab === "Reports" ? <Report agents={d.agents} /> : tab === "Office cash" ? <Cash {...P} /> : <Settings {...P} />}
  </>;
}
function Overview({ d, send }: { d: any; send: Send }) {
  const p = d.position, m = (n: number) => money(n, d.settings.stage), a = useAction();
  return <>
    {(!p.covered || p.gap !== 0 || !d.check.ok) && <p className="problem">{p.covered ? "The books do not balance." : `Cash is ${m(p.owed - p.cash)} short of what you owe players.`} Close cash and investigate now.</p>}
    <div className="cols" style={{ display: "grid", gap: "1rem" }}>
      <section className="panel"><p>Owed to players</p><p className="big-money">{m(p.owed)}</p><Sums rows={[["In wallets", m(p.wallets)], ["Staked in games now", m(p.games)], ["Waiting to be withdrawn", m(p.withdrawals)]]} /><p className={p.covered ? "up" : "down"}>{p.covered ? `Covered: you hold ${m(p.cash)}.` : "Not covered."}</p></section>
      <section className="panel"><p>Net margin</p><p className="big-money">{m(p.margin)}</p><Sums rows={[["10% from winners", m(p.game_fees)], ["10% withdrawal fees", m(p.withdraw_fees)], ["Taxes, commission and costs paid", m(-p.spent)], ["Profit already taken", m(-p.drawn)]]} total={["Margin you can take", m(p.available)]} /><p className="soft">Before any tax still due. At {d.settings.tax_percent}% of fees, tax so far would be about {m(d.taxGuide)}. Confirm the rate with the Revenue Authority.</p></section></div>
    <section className="panel"><h2>Where the cash is</h2><Sums rows={[["Head office", m(p.hq)], ...d.agents.map((x: any) => [`${x.counter}, ${x.town}`, m(x.cash)] as [string, string])]} total={["All cash", m(p.cash)]} />{p.capital > 0 && <p className="soft">This includes {m(p.capital)} of your own capital.</p>}</section>
    {d.moves.length > 0 && <section className="panel"><h2>Waiting to be confirmed</h2><ul className="list">{d.moves.map((x: any) => <li key={x.id} style={{ flexWrap: "wrap" }}><span>{x.kind === "float" ? "Sent to" : "Handed over by"} {x.counter}, {x.town}<small>{x.full_name}, {when(x.created_at)}{x.note && `. ${x.note}`}</small></span><b>{m(x.amount)}</b><span className="row">{x.kind === "handover" ? <><button className="btn small red" disabled={a.busy} onClick={() => a.run(() => send({ action: "move", id: x.id, answer: "confirmed" }))}>I counted and received it</button><button className="btn small line" disabled={a.busy} onClick={() => a.run(() => send({ action: "move", id: x.id, answer: "refused" }))}>Not received</button></> : <button className="btn small line" disabled={a.busy} onClick={() => a.run(() => send({ action: "move", id: x.id, answer: "cancelled" }))}>Cancel</button>}</span></li>)}</ul><Problem text={a.error} /></section>}
    {d.counts.length > 0 && <section className="panel"><h2>Cash differences to look into</h2><ul className="list">{d.counts.map((c: any) => <li key={c.id} style={{ flexWrap: "wrap" }}><span>{c.counter}, {c.town}<small>{c.full_name}, {when(c.at)}. Expected {num(c.expected)}, counted {num(c.counted)}. {c.note}</small></span><b className="down">{m(c.counted - c.expected)}</b><Ask label="Mark as reviewed" ask="What did you find?" go={(reason) => send({ action: "count-seen", id: c.id, reason })} /></li>)}</ul></section>}
    <section className="panel"><h2>Live activity</h2>{d.feed.length ? <ul className="list">{d.feed.map((l: any, i: number) => <li key={i}><span>{l.player ? <><b>{l.player}</b> {l.type === "Deposit" ? "deposited" : l.type === "Withdrawal" ? "withdrew" : "had a deposit reversed"}</> : l.type}<small>{l.counter}, {l.town}, agent {l.agent}</small><small>{when(l.at)}, {l.receipt}{l.reversed && ", later reversed"}</small></span><span className={l.cash_in > 0 ? "up" : "down"}>{l.cash_out ? m(-l.cash_out) : m(l.cash_in)}{l.fee > 0 && <small>fee {num(l.fee)}</small>}</span></li>)}</ul> : <p>Nothing yet. Deposits and withdrawals appear here within seconds.</p>}</section>
  </>;
}
/** A button that asks for a reason first, so nothing goes on record without one. */
function Ask({ label, ask, go, amount, red }: { label: string; ask: string; go: (reason: string, amount: number) => Promise<void>; amount?: string; red?: boolean }) {
  const [open, setOpen] = useState(false), [r, setR] = useState(""), [n, setN] = useState(""), a = useAction();
  if (!open) return <button className={`btn small ${red ? "red" : "line"}`} onClick={() => setOpen(true)}>{label}</button>;
  return <form className="slip" style={{ width: "100%" }} onSubmit={(e) => { e.preventDefault(); a.run(async () => { await go(r, Number(n)); setOpen(false); setR(""); setN(""); }); }}>{amount && <Amount label={amount} value={n} set={setN} />}<label className="field">{ask}<input value={r} maxLength={200} onChange={(e) => setR(e.target.value)} /></label><Problem text={a.error} /><div className="row"><button className={`btn small ${red ? "red" : ""}`} disabled={a.busy}>{label}</button><button type="button" className="btn small line" onClick={() => setOpen(false)}>Back</button></div></form>;
}
function Agents({ d, send }: { d: any; send: Send }) {
  const a = useAction(), [limit, setLimit] = useState("500000"), [open, setOpen] = useState(""), [ok, setOk] = useState(""), m = (n: number) => money(n, d.settings.stage);
  const field = (n: string, label: string, hint?: string): ReactNode => <label className="field" key={n}>{label}<input name={n} autoComplete="off" />{hint && <small>{hint}</small>}</label>;
  return <>
    {d.agents.map((x: any) => <section className="panel" key={x.id}><div className="split"><h2>{x.counter}, {x.town}</h2><span className={x.status === "active" ? "up" : "down"}>{x.status === "active" ? "Active" : "Suspended"}</span></div>
      <p>{x.full_name}, {x.phone}<br /><span className="soft">Username {x.username}. {x.address}.{x.status_reason && ` ${x.status_reason}.`}</span></p>
      <Sums rows={[[`Deposits today, ${x.deposit_n}`, m(x.deposits)], [`Paid out today, ${x.paid_n}`, m(x.paid)], ["Last count", x.last_count ? (x.last_count.expected === x.last_count.counted ? `Matched, ${when(x.last_count.at)}` : `${m(x.last_count.counted - x.last_count.expected)}, ${when(x.last_count.at)}`) : "None yet"], ["Cash limit", m(x.cash_limit)]]} total={["Cash they hold for you", m(x.cash)]} />
      <button className="btn small line" onClick={() => setOpen(open === x.id ? "" : x.id)}>{open === x.id ? "Close" : "Manage"}</button>
      {open === x.id && <div className="row">{x.status === "active" ? <><Ask label="Send cash" ask="Note" amount="Amount" go={(r, n) => send({ action: "float", id: x.id, amount: n, note: r })} /><Ask label="Change cash limit" ask="Reason" amount="New limit" go={(r, n) => send({ action: "agent", id: x.id, change: "limit", limit: n, reason: r })} /><Ask red label="Suspend" ask="Reason, which the agent will see" go={(r) => send({ action: "agent", id: x.id, change: "suspend", reason: r })} /></>
        : <><button className="btn small" disabled={a.busy} onClick={() => a.run(() => send({ action: "agent", id: x.id, change: "restore" }))}>Restore</button>{x.cash > 0 && <Ask label="Record cash collected" ask="How and where it was collected" amount="Amount collected" go={(r, n) => send({ action: "collect", id: x.id, amount: n, reason: r })} />}</>}<Ask red label="Remove agent" ask="Reason" go={(r) => send({ action: "agent", id: x.id, change: "remove", reason: r })} /></div>}</section>)}
    <form className="panel" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, f = Object.fromEntries(new FormData(form)); setOk(""); a.run(async () => { await send({ action: "add-agent", ...f, limit: Number(limit) }); form.reset(); setOk("Agent added. They will see Counter in their menu."); }); }}>
      <h2>Add an agent</h2><p className="soft">The agent first creates a normal account on this site. Then add them here by username.</p>
      {field("username", "Username")}{field("name", "Full name, as on their ID")}{field("phone", "Phone number", "Players see this.")}<div className="filters">{field("counter", "Counter name")}{field("town", "Town")}</div>{field("address", "Address")}
      <Amount label="Most cash they may hold" value={limit} set={setLimit} hint="Deposits stop at this amount until they hand cash over." /><Problem text={a.error} />{ok && <p className="up" role="status">{ok}</p>}<button className="btn red" disabled={a.busy}>Add agent</button></form>
    <section className="panel"><h2>Reverse a wrong deposit</h2><p className="soft">Only works while the player still has the money. It stays on record.</p><Reverse send={send} /></section>
  </>;
}
function Reverse({ send }: { send: Send }) {
  const a = useAction(), [ok, setOk] = useState("");
  return <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, f = Object.fromEntries(new FormData(form)); setOk(""); a.run(async () => { await send({ action: "reverse", ...f }); form.reset(); setOk("Deposit reversed."); }); }}><div className="filters"><label className="field">Receipt number<input name="receipt" autoComplete="off" autoCapitalize="characters" /></label><label className="field">Reason<input name="reason" maxLength={200} /></label></div><Problem text={a.error} />{ok && <p className="up" role="status">{ok}</p>}<button className="btn" disabled={a.busy}>Reverse deposit</button></form>;
}
const KINDS = { "capital-in": "Put my own money in", "capital-out": "Take my own money back", tax: "Tax paid", commission: "Agent commission paid", expense: "Other cost paid", profit: "Take profit" } as const;
function Cash({ d, send }: { d: any; send: Send }) {
  const a = useAction(), [n, setN] = useState(""), [ok, setOk] = useState(""), m = (x: number) => money(x, d.settings.stage);
  return <div className="cols" style={{ display: "grid", gap: "1rem" }}><form className="panel" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, f = Object.fromEntries(new FormData(form)); setOk(""); a.run(async () => { await send({ action: "entry", ...f, amount: Number(n) }); form.reset(); setN(""); setOk("Recorded."); }); }}>
    <div className="split"><h2>Head office cash</h2><b>{m(d.position.hq)}</b></div><p className="soft">You can never record spending that would leave players&apos; money uncovered.</p>
    <label className="field">What happened<select name="kind">{Object.entries(KINDS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label><Amount label="Amount" value={n} set={setN} /><label className="field">Note<input name="note" maxLength={200} /></label><label className="field">Your password<input name="password" type="password" autoComplete="current-password" /></label><Problem text={a.error} />{ok && <p className="up" role="status">{ok}</p>}<button className="btn red" disabled={a.busy}>Record</button></form>
    <section className="panel"><h2>Records</h2>{d.office.length ? <ul className="list">{d.office.map((e: any) => <li key={e.id}><span>{KINDS[e.kind as keyof typeof KINDS]}<small>{when(e.at)}. {e.note}</small></span><b>{m(e.amount)}</b></li>)}</ul> : <p>None yet.</p>}</section></div>;
}
function Settings({ d, send }: { d: any; send: Send }) {
  const s = d.settings, a = useAction(), b = useAction(), c = useAction(), test = s.stage === "TEST", [ok, setOk] = useState("");
  const F = [["min_deposit", "Smallest deposit"], ["max_deposit", "Largest deposit"], ["min_withdraw", "Smallest withdrawal"], ["min_stake", "Smallest cash stake"], ["max_stake", "Largest cash stake"], ["tax_percent", "Tax guide, % of fees"]];
  return <div className="cols" style={{ display: "grid", gap: "1rem" }}>
    <div style={{ display: "grid", gap: "1rem" }}><section className="panel"><h2>{s.open ? "Cash is open" : "Cash is closed"}</h2><p>{s.open ? "Players can deposit and join cash games. Closing stops both at once. Withdrawals always keep working." : test ? "Open it to practise with agents. Everything works, with test money that is clearly marked." : "Players can only withdraw."}</p><Problem text={a.error} /><button className={`btn ${s.open ? "" : "red"}`} disabled={a.busy} onClick={() => a.run(() => send({ action: "settings", open: !s.open }))}>{s.open ? "Close cash" : test ? "Open with test money" : "Open cash"}</button></section>
      <form className="panel" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); setOk(""); b.run(async () => { await send({ action: "settings", ...Object.fromEntries(F.map(([k]) => [k, Number(f.get(k))])) }); setOk("Saved."); }); }}><h2>Limits</h2><div className="filters">{F.map(([k, t]) => <label className="field" key={k}>{t}<input name={k} type="number" min={0} defaultValue={s[k]} /></label>)}</div><Problem text={b.error} />{ok && <p className="up" role="status">{ok}</p>}<button className="btn" disabled={b.busy}>Save limits</button></form></div>
    <form className="panel" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget; c.run(async () => { await send({ action: "go-live", ...Object.fromEntries(new FormData(form)) }); form.reset(); }); }}>
      <h2>{test ? "Switch to real money" : "Licence"}</h2>
      {test ? <><p><b>Do this only when you hold a licence.</b> Running a public gaming house without one is a crime under section 340 of the Penal Code Act 2008. It applies to anyone who helps run it, so it covers your agents too.</p><p>This cannot be undone. Test balances stay behind and everyone starts from zero.</p></> : <p>Real money since {when(s.live_at)}. Licence {s.licence_no} from {s.licence_by}, valid until {String(s.licence_until).slice(0, 10)}. Cash closes by itself after that date. Record a renewal here.</p>}
      <label className="field">Licence number<input name="licenceNo" autoComplete="off" /></label><label className="field">Issued by<input name="licenceBy" autoComplete="off" /></label><label className="field">Valid until<input name="licenceUntil" type="date" /></label><label className="field">Your password<input name="password" type="password" autoComplete="current-password" /></label><label className="field">Type REAL MONEY to confirm<input name="sure" autoComplete="off" autoCapitalize="characters" /></label>
      <Problem text={c.error} /><button className="btn red" disabled={c.busy}>{test ? "Switch to real money" : "Update licence"}</button></form></div>;
}
