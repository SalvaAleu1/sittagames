"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Recovery } from "@/components/AuthForm";
import { TwoStep } from "@/components/TwoStep";
import { team } from "@/lib/football/teams";
import { Loading, Members, Problem, useAction, useMe } from "@/components/Shell";
import { PLACE } from "@/components/Board";
import { call, money, num, signed, when } from "@/lib/client";
export default () => <Members why="Log in to see your games"><You /></Members>;
function You() {
  const { me, refresh } = useMe(), u = me!.user!, router = useRouter(), pw = useAction(), out = useAction(), [d, setD] = useState<any>(null), [error, setError] = useState(""), [code, setCode] = useState("");
  useEffect(() => { call("profile").then(setD, (e) => setError(e.message)); }, []);
  if (code) return <Recovery code={code} onDone={() => setCode("")} />;
  return (
    <>
      <section className="panel"><h1>{u.username}</h1><dl className="facts"><div><dt>Ludo points</dt><dd>{num(u.score)}</dd></div><div><dt>Rating</dt><dd>{u.rating}</dd></div><div><dt>Coins</dt><dd>{num(u.balance)}</dd></div><div><dt>Won</dt><dd>{u.wins}</dd></div><div><dt>Lost</dt><dd>{u.losses}</dd></div></dl></section>
      <Problem text={error} />
      {!d ? !error && <Loading /> : <div className="cols" style={{ display: "grid", gap: "1rem" }}>
        <section className="panel"><h2>Recent games</h2>{d.history.length ? <div className="list">{d.history.map((m: any) => <Link key={m.id} href={m.game === "ludo" ? `/replay/${m.id}` : `/match/${m.id}`}><span>{m.status === "cancelled" ? "Cancelled" : PLACE[m.place] ?? (m.won ? "Won" : "Lost")} against {m.opponents}<small>{m.game === "ludo" ? "Ludo" : "Dominoes"}, {m.kind === "tournament" ? "tournament" : m.stake ? `${money(m.stake, m.currency)} stake` : "friendly"}, {when(m.finished_at)}</small></span>{m.status !== "cancelled" && <span className="up">{num(m.score)} points{m.delta !== null && <small>Rating {signed(m.delta)}</small>}</span>}</Link>)}</div> : <p>No games yet. <Link href="/">Find a game</Link></p>}</section>
        {d.football.length > 0 && <section className="panel"><h2>Football</h2><ul className="list">{d.football.map((g: any) => <li key={g.id}><span>{g.won === null ? "Drew with" : g.won ? "Beat" : "Lost to"} {g.other}<small>{team(g.home_team)?.name} {g.home_goals} - {g.away_goals} {team(g.away_team)?.name}{g.pens ? `, penalties ${g.pens[0]} - ${g.pens[1]}` : ""}</small><small>{g.stake ? `${money(g.stake, g.currency)} stake, ` : ""}{when(g.finished_at)}</small></span></li>)}</ul></section>}
        <section className="panel"><h2>Coins</h2><ul className="list">{d.points.map((e: any) => <li key={e.id}><span>{e.memo ?? e.kind}<small>{when(e.created_at)}</small></span><span className={e.amount > 0 ? "up" : "down"}>{signed(e.amount)}</span></li>)}</ul></section></div>}
      <TwoStep needed={u.role === "admin" || !!me!.cash?.agent} />
      <section className="panel"><h2>Change password</h2><p className="soft">You will get a new recovery code and other devices will be logged out.</p>
        <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, f = new FormData(form); pw.run(async () => { const r = await call("auth/password", "POST", { current: f.get("current"), password: f.get("password") }); form.reset(); setCode(r.recovery); }); }}>
          <input type="text" autoComplete="username" value={u.username} readOnly hidden />
          <label className="field">Current password<input type="password" name="current" autoComplete="current-password" /></label><label className="field">New password<input type="password" name="password" autoComplete="new-password" /></label><Problem text={pw.error} /><button className="btn" disabled={pw.busy}>Change password</button></form></section>
      <section><Problem text={out.error} /><button className="btn line" disabled={out.busy} onClick={() => out.run(async () => { await call("auth/logout", "POST"); await refresh(); router.push("/"); })}>Log out</button></section>
    </>
  );
}
