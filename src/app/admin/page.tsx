"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Loading, Members, Problem, useAction, useMe } from "@/components/Shell";
import { call, money, num, when } from "@/lib/client";
const TABS = ["Overview", "Flags", "Players", "Matches", "Tournaments"] as const;
export default () => <Members why="Log in to continue"><Gate /></Members>;
function Gate() {
  const { me, refresh } = useMe(), a = useAction(), [open, setOpen] = useState<boolean | null>(null), [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const admin = me!.user!.role === "admin";
  useEffect(() => { if (!admin) call("admin/setup").then((r) => setOpen(r.open), () => setOpen(false)); }, [admin]);
  if (!admin) return open === null ? <Loading /> : !open ? <div className="panel narrow"><h1>Nothing here</h1><Link className="btn" href="/">Back to games</Link></div> :
    <div className="panel narrow"><h1>Claim the admin account</h1><p>This makes {me!.user!.username} the admin. It works once.</p><form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const key = new FormData(e.currentTarget).get("key"); a.run(async () => { await call("admin/setup", "POST", { key }); await refresh(); }); }}><label className="field">Setup key<input name="key" type="password" autoComplete="off" /><small>The value of ADMIN_SETUP_KEY in your hosting settings.</small></label><Problem text={a.error} /><button className="btn red" disabled={a.busy}>Claim admin</button></form></div>;
  const View = { Overview, Flags, Players, Matches, Tournaments }[tab];
  return <><div className="head"><h1>Admin</h1><Link className="btn small red" href="/office">Money and agents</Link></div><div className="row">{TABS.map((t) => <button key={t} className={`btn small ${t === tab ? "" : "line"}`} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div><View /></>;
}
function useLoad<T = any>(path: string) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState("");
  const load = useCallback(() => call(path).then((r) => { setData(r); setError(""); }, (e) => setError(e.message)), [path]);
  useEffect(() => { setData(null); load(); }, [load]);
  return { data, error, load };
}
const Filter = ({ all, value, set }: { all: string[]; value: string; set: (v: string) => void }) => <label className="field">Show<select value={value} onChange={(e) => set(e.target.value)}>{all.map((s) => <option key={s}>{s}</option>)}</select></label>;
function Overview() {
  const { data: d, error } = useLoad("admin/overview");
  if (!d) return error ? <Problem text={error} /> : <Loading />;
  const s = d.stats, l = d.ledger;
  return <><section className="panel"><dl className="facts">{[["Players", s.users], ["Active today", s.active_day], ["Returning this week", s.returning_week], ["Live matches", s.live], ["Finished today", s.finished_day], ["Open games", s.open_games], ["Open flags", s.flags]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{num(v)}</dd></div>)}</dl></section>
    <section className="panel"><h2>Coin ledger (not money)</h2>{l.ok ? <p className="up">Balanced. Every account matches its entries.</p> : <p className="problem">Out of balance: {l.mismatched} accounts do not match, total {l.total}. Stop and investigate.</p>}<p className="soft">{num(l.issued)} coins issued, {num(l.fees)} collected in table fees.</p></section>
    <section className="panel"><h2>Admin actions</h2>{d.trail.length ? <ul className="list">{d.trail.map((t: any) => <li key={t.id}><span>{t.action} {t.target}<small>{t.detail}</small></span><small>{t.admin}<br />{when(t.at)}</small></li>)}</ul> : <p>None yet.</p>}</section></>;
}
const KINDS: Record<string, string> = { "same-device": "Same device", "same-network": "Same network", "one-sided-pair": "One-sided pair", "early-losses": "Repeated early losses", "robotic-timing": "Robotic timing" };
function Flags() {
  const [st, setSt] = useState("open"), { data, error, load } = useLoad(`admin/flags?status=${st}`), a = useAction();
  return <><Filter all={["open", "confirmed", "dismissed"]} value={st} set={setSt} /><Problem text={error || a.error} />{!data ? !error && <Loading /> : !data.flags.length ? <section className="panel"><p>No {st} flags.</p></section> : data.flags.map((f: any) => <section className="panel" key={f.id}><div className="split"><h2>{KINDS[f.kind] ?? f.kind}</h2><span>{["", "Low", "Medium", "High"][f.severity]}</span></div><p><b>{f.username}</b>{f.other && <> and <b>{f.other}</b></>}. {f.detail}</p><p className="soft">{when(f.created_at)}{f.reviewer && `, reviewed by ${f.reviewer}`}</p>
    <div className="row">{f.match_id && <Link className="btn line small" href={`/replay/${f.match_id}`}>Watch match</Link>}{st === "open" && <><button className="btn small red" disabled={a.busy} onClick={() => a.run(async () => { await call("admin/flags", "POST", { id: f.id, status: "confirmed" }); await load(); })}>Confirm</button><button className="btn small line" disabled={a.busy} onClick={() => a.run(async () => { await call("admin/flags", "POST", { id: f.id, status: "dismissed" }); await load(); })}>Dismiss</button></>}</div></section>)}</>;
}
function Players() {
  const [q, setQ] = useState(""), { data, error, load } = useLoad(`admin/users?q=${encodeURIComponent(q)}`), [open, setOpen] = useState("");
  return <><form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get("q"))); }} className="row" style={{ flexWrap: "nowrap" }}><input name="q" aria-label="Username" placeholder="Username" /><button className="btn">Search</button></form><Problem text={error} />
    {!data ? !error && <Loading /> : <section className="panel"><ul className="list">{data.users.map((u: any) => <li key={u.id} style={{ flexWrap: "wrap" }}><span><b>{u.username}</b>{u.role === "admin" && " (admin)"}{u.status === "suspended" && <span className="down"> suspended</span>}<small>Rating {u.rating}, won {u.wins}, lost {u.losses}, {num(u.balance)} coins{u.flags > 0 && `, ${u.flags} flags`}</small><small>Last seen {when(u.last_seen_at)}</small></span><button className="btn small line" onClick={() => setOpen(open === u.id ? "" : u.id)}>{open === u.id ? "Close" : "Manage"}</button>{open === u.id && <Manage u={u} done={load} />}</li>)}</ul>{!data.users.length && <p>No player matches that name.</p>}</section>}</>;
}
function Manage({ u, done }: { u: any; done: () => Promise<void> }) {
  const a = useAction(), [msg, setMsg] = useState(""), [reason, setReason] = useState(""), [amount, setAmount] = useState(""), [key, setKey] = useState(() => crypto.randomUUID());
  const go = (body: object, ok: string) => a.run(async () => { const r = await call(`admin/users/${u.id}`, "POST", body); setMsg(r.recovery ? `New recovery code: ${r.recovery}. Give it to the player only after you are sure who they are.` : ok); setKey(crypto.randomUUID()); await done(); });
  return <div style={{ width: "100%", display: "grid", gap: ".75rem" }}><label className="field">Reason<input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></label>
    <div className="row">{u.status === "active" ? <button className="btn small red" disabled={a.busy} onClick={() => go({ action: "suspend", reason }, "Suspended")}>Suspend</button> : <button className="btn small" disabled={a.busy} onClick={() => go({ action: "restore" }, "Restored")}>Restore</button>}<button className="btn small line" disabled={a.busy} onClick={() => go({ action: "recovery" }, "")}>Issue recovery code</button><button className="btn small line" disabled={a.busy} onClick={() => go({ action: "two-step", reason }, "Two-step login reset. They must set it up again.")}>Reset two-step login</button></div>
    <div className="row" style={{ flexWrap: "nowrap" }}><input aria-label="Coins to add or remove" placeholder="Coins, for example -200" inputMode="text" value={amount} onChange={(e) => setAmount(e.target.value)} /><button className="btn small" disabled={a.busy} onClick={() => go({ action: "points", reason, amount: Number(amount), key }, "Coins adjusted")}>Adjust</button></div><Problem text={a.error} />{msg && <p role="status"><b>{msg}</b></p>}</div>;
}
function Matches() {
  const [st, setSt] = useState("active"), { data, error, load } = useLoad(`admin/matches?status=${st}`), a = useAction(), [reason, setReason] = useState("");
  const go = (id: string, action: string, seat?: number) => a.run(async () => { await call("admin/matches", "POST", { id, action, seat, reason }); setReason(""); await load(); });
  return <><LiveFootball /><Filter all={["active", "finished", "cancelled"]} value={st} set={setSt} />{st === "active" && <label className="field">Reason for stepping in<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></label>}<Problem text={error || a.error} />
    {!data ? !error && <Loading /> : !data.matches.length ? <section className="panel"><p>No {st} matches.</p></section> : <section className="panel"><ul className="list">{data.matches.map((m: any) => <li key={m.id} style={{ flexWrap: "wrap" }}><span>{m.players.map((p: any) => p.name).join(", ")}<small>{m.game}, {m.mode}, {money(m.stake, m.currency)} stake, {when(m.created_at)}{m.end_reason && `, ended: ${m.end_reason}`}</small></span><span className="row"><Link className="btn small line" href={`/replay/${m.id}`}>Watch</Link>{st === "active" && (m.kind === "tournament" ? m.players.map((p: any) => <button key={p.seat} className="btn small" disabled={a.busy} onClick={() => go(m.id, "award", p.seat)}>Award to {p.name}</button>) : <button className="btn small red" disabled={a.busy} onClick={() => go(m.id, "cancel")}>Cancel and refund</button>)}</span></li>)}</ul></section>}</>;
}
function LiveFootball() {
  const { data, load } = useLoad("football/admin"), a = useAction(), [why, setWhy] = useState("");
  if (!data?.games.length) return null;
  return <section className="panel"><h2>Football being played</h2><label className="field">Reason for stopping a game<input value={why} maxLength={200} onChange={(e) => setWhy(e.target.value)} /></label><Problem text={a.error} /><ul className="list">{data.games.map((g: any) => <li key={g.id}><span>{g.home} v {g.away}<small>{g.stake ? `${money(g.stake, g.currency)} stake, ` : ""}{when(g.started_at)}{g.cup_id && ", cup game"}</small></span>{!g.cup_id && <button className="btn small red" disabled={a.busy} onClick={() => a.run(async () => { await call("football/admin", "POST", { id: g.id, reason: why }); await load(); })}>Stop{g.stake ? " and refund" : ""}</button>}</li>)}</ul></section>;
}
function Tournaments() {
  const { data, error, load } = useLoad("tournaments"), a = useAction(), [msg, setMsg] = useState("");
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, f = new FormData(form), at = new Date(String(f.get("at"))); setMsg("");
    a.run(async () => { await call("admin/tournaments", "POST", { name: f.get("name"), mode: f.get("mode"), entry: Number(f.get("entry")), bonus: Number(f.get("bonus")), max: Number(f.get("max")), startsAt: isNaN(+at) ? "" : at.toISOString() }); form.reset(); setMsg("Tournament created."); await load(); }); };
  return <div className="cols" style={{ display: "grid", gap: "1rem" }}><section className="panel"><h2>Create a tournament</h2><form onSubmit={submit}><label className="field">Name<input name="name" maxLength={40} /></label><label className="field">Starts<input name="at" type="datetime-local" /><small>In your phone's time zone.</small></label><label className="field">Game length<select name="mode"><option value="quick">Quick</option><option value="classic">Classic</option></select></label><label className="field">Entry coins<input name="entry" type="number" min={0} defaultValue={100} /></label><label className="field">Bonus coins added to the pool<input name="bonus" type="number" min={0} defaultValue={1000} /></label><label className="field">Most players<input name="max" type="number" min={4} max={128} defaultValue={32} /></label><Problem text={a.error} />{msg && <p className="up" role="status">{msg}</p>}<button className="btn red" disabled={a.busy}>Create tournament</button></form></section>
    <section className="panel"><h2>Open and running</h2><Problem text={error} />{!data ? !error && <Loading /> : <ul className="list">{data.tournaments.filter((t: any) => ["open", "running"].includes(t.status)).map((t: any) => <li key={t.id}><span><Link href={`/tournaments/${t.id}`}>{t.name}</Link><small>{when(t.starts_at)}, {t.players} players</small></span>{t.status === "open" ? <button className="btn small line" disabled={a.busy} onClick={() => a.run(async () => { await call("admin/tournaments", "DELETE", { id: t.id }); await load(); })}>Call off</button> : <span>Running</span>}</li>)}</ul>}</section></div>;
}
