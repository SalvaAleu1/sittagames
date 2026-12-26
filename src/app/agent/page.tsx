"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Amount, Sums, TestNote } from "@/components/Money";
import { Report } from "@/components/Report";
import { Loading, Members, Problem, useAction } from "@/components/Shell";
import { call, money, when } from "@/lib/client";
import { ID_TYPES } from "@/lib/rules";
const TABS = ["Serve", "My cash", "Reports"] as const;
export default () => <Members why="Log in to open your counter"><Counter /></Members>;
function Counter() {
  const [v, setV] = useState<any>(null), [error, setError] = useState(""), [tab, setTab] = useState<(typeof TABS)[number]>("Serve");
  const load = useCallback(() => call("cash/agent").then((r) => { setV(r); setError(""); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 10000); return () => clearInterval(t); }, [load]);
  if (!v) return error ? <section className="panel narrow"><h1>{error}</h1><Link className="btn" href="/play">Back to games</Link></section> : <Loading />;
  const waiting = v.moves.filter((m: any) => m.status === "waiting" && m.kind === "float").length;
  return (
    <>
      <div className="head no-print"><h1>{v.agent.counter}, {v.agent.town}</h1><span>{v.agent.name}</span></div>
      <div className="no-print"><TestNote stage={v.stage} /></div>
      {v.agent.status !== "active" && <p className="problem">Your counter is suspended{v.agent.reason && `: ${v.agent.reason}`}. You can see your records but cannot serve players. Contact head office.</p>}
      <section className="panel no-print"><div className="split"><span>Cash you must be holding</span><span className="big-money">{money(v.cash, v.stage)}</span></div><p className="soft">Today: {v.today.deposit_n} {v.today.deposit_n === 1 ? "deposit" : "deposits"}, {money(v.today.deposits, v.stage)}. {v.today.paid_n} {v.today.paid_n === 1 ? "withdrawal" : "withdrawals"}, {money(v.today.paid, v.stage)}. Your limit is {money(v.agent.limit, v.stage)}.</p></section>
      <div className="row no-print">{TABS.map((t) => <button key={t} className={`btn small ${t === tab ? "" : "line"}`} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}{t === "My cash" && waiting > 0 && ` (${waiting} to confirm)`}</button>)}</div>
      {tab === "Serve" ? v.agent.status === "active" && <Serve done={load} stage={v.stage} /> : tab === "My cash" ? <Cash v={v} load={load} /> : <Report />}
    </>
  );
}
function Serve({ done, stage }: { done: () => void; stage: string }) {
  const [code, setCode] = useState(""), [f, setF] = useState<any>(null), [slip, setSlip] = useState<any>(null), [sure, setSure] = useState(false), a = useAction(), m = (n: number) => money(n, stage);
  const clear = () => { setCode(""); setF(null); setSlip(null); setSure(false); a.setError(""); };
  if (slip) return <section className="panel narrow"><h1>{slip.type === "deposit" ? "Deposit done" : "Withdrawal paid"}</h1><div className="slip"><p>Receipt number</p><div className="code">{slip.receipt}</div><Sums rows={[["Player", slip.username], ["Name", slip.name], [slip.type === "deposit" ? "Cash received" : "Taken from wallet", m(slip.amount)], ...(slip.type === "withdrawal" ? [["Withdrawal fee", m(slip.fee)], ["Cash paid out", m(slip.cash)]] as [string, string][] : [])]} /><p className="soft">{slip.counter}, agent {slip.agent}, {when(slip.at)}</p></div><p>Read the receipt number to the player. It also shows in their wallet now.</p><button className="btn red big" onClick={clear}>Next player</button></section>;
  if (!f) return <form className="panel narrow" onSubmit={(e) => { e.preventDefault(); a.run(async () => setF(await call("cash/agent", "POST", { action: "look", code }))); }}><h2>Player&apos;s code</h2><input className="code-in" aria-label="Player's code" inputMode="numeric" autoComplete="off" autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, "").slice(0, 14))} /><p className="soft">Deposit codes have 8 digits. Withdrawal codes have 10.</p><Problem text={a.error} /><button className="btn red big" disabled={a.busy || !code}>Find</button></form>;
  const dep = f.type === "deposit", needId = !dep || !f.checked;
  return <form className="panel narrow" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); a.run(async () => { setSlip(await call("cash/agent", "POST", { action: "settle", type: f.type, code, ...(needId ? { idType: d.get("idType"), idLast4: d.get("idLast4") } : {}) })); done(); }); }}>
    <h1>{dep ? "Take a deposit" : "Pay a withdrawal"}</h1>
    <div className="slip"><p>{dep ? "Take this cash from the player" : "Pay this cash to the player"}</p><p className="big-money">{m(f.take)}</p>{!dep && <p className="soft">{m(f.amount)} less the {m(f.fee)} fee</p>}</div>
    <Sums rows={[["Player", f.username], ["Name", f.name], ["Phone", f.phone]]} />
    {needId && <><p><b>{f.checked ? "Check the player's ID again before you pay." : "First visit. Check that the name matches the ID and that the player is 18 or over."}</b></p><div className="filters"><label className="field">ID shown<select name="idType" defaultValue={f.idType ?? ID_TYPES[0]}>{ID_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label><label className="field">Last 4 characters<input name="idLast4" maxLength={4} autoCapitalize="characters" autoComplete="off" /></label></div></>}
    <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />{dep ? `I have counted ${m(f.take)} from the player` : `I have counted ${m(f.take)} and am handing it over`}{needId && ", and the ID matches"}</label>
    <Problem text={a.error} /><button className="btn red big" disabled={!sure || a.busy}>{dep ? "Confirm deposit" : "Confirm payment"}</button><button type="button" className="link" onClick={clear}>Stop, do not {dep ? "take" : "pay"} it</button></form>;
}
function Cash({ v, load }: { v: any; load: () => Promise<void> }) {
  const h = useAction(), c = useAction(), k = useAction(), [out, setOut] = useState(""), [n, setN] = useState(""), [note, setNote] = useState(""), [ok, setOk] = useState("");
  const m = (x: number) => money(x, v.stage), diff = n === "" ? 0 : Number(n) - v.cash, active = v.agent.status === "active";
  return <div className="cols" style={{ display: "grid", gap: "1rem" }}>
    <section className="panel"><h2>Cash to and from head office</h2>{v.moves.length ? <ul className="list">{v.moves.map((x: any) => <li key={x.id} style={{ flexWrap: "wrap" }}><span>{x.kind === "float" ? "From head office" : "To head office"}<small>{when(x.created_at)}{x.receipt && `, receipt ${x.receipt}`}{x.note && `. ${x.note}`}</small></span><span>{m(x.amount)}<small>{{ waiting: x.kind === "float" ? "Waiting for you" : "Waiting for head office", confirmed: "Confirmed", refused: "Refused", cancelled: "Cancelled" }[x.status as string]}</small></span>
      {x.status === "waiting" && active && <span className="row">{x.kind === "float" ? <><button className="btn small red" disabled={k.busy} onClick={() => k.run(async () => { await call("cash/agent", "POST", { action: "move", id: x.id, answer: "confirmed" }); await load(); })}>I received it</button><button className="btn small line" disabled={k.busy} onClick={() => k.run(async () => { await call("cash/agent", "POST", { action: "move", id: x.id, answer: "refused" }); await load(); })}>Not received</button></> : <button className="btn small line" disabled={k.busy} onClick={() => k.run(async () => { await call("cash/agent", "POST", { action: "move", id: x.id, answer: "cancelled" }); await load(); })}>Cancel</button>}</span>}</li>)}</ul> : <p>None yet.</p>}<Problem text={k.error} />
      {active && <form onSubmit={(e) => { e.preventDefault(); h.run(async () => { await call("cash/agent", "POST", { action: "handover", amount: Number(out) }); setOut(""); await load(); }); }}><Amount label="Hand cash to head office" value={out} set={setOut} hint="It stays on your record until head office confirms." /><Problem text={h.error} /><button className="btn" disabled={h.busy || !out}>Record handover</button></form>}</section>
    <section className="panel"><h2>Count your cash</h2><p>Do this at the end of every day.</p>{active && <form onSubmit={(e) => { e.preventDefault(); c.run(async () => { await call("cash/agent", "POST", { action: "count", counted: Number(n), ...(note ? { note } : {}) }); setOk(diff ? "Difference recorded. Head office will see it." : "Count recorded. Everything matches."); setN(""); setNote(""); await load(); }); }}><Amount label="Cash you counted" value={n} set={(x) => { setN(x); setOk(""); }} />{diff !== 0 && <><p className="problem">{m(Math.abs(diff))} {diff < 0 ? "short" : "too much"}. Count again. If it is still different, explain why.</p><label className="field">What happened<input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label></>}<Problem text={c.error} />{ok && <p className="up" role="status">{ok}</p>}<button className="btn" disabled={c.busy || n === ""}>Record count</button></form>}
      {v.counts.length > 0 && <ul className="list">{v.counts.map((x: any) => <li key={x.id}><span>{when(x.at)}<small>{x.note}</small></span><span className={x.counted === x.expected ? "up" : "down"}>{x.counted === x.expected ? "Matched" : m(x.counted - x.expected)}</span></li>)}</ul>}</section></div>;
}
