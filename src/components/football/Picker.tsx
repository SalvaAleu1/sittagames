"use client";
import { useEffect, useState } from "react";
import { call } from "@/lib/client";
import { pickEleven, SHAPE, shapeOf, type Player } from "@/lib/football/squad";
import { COMPETITIONS, team, TEAM_GROUPS } from "@/lib/football/teams";
export const Shirt = ({ id, size = 30 }: { id: string; size?: number }) => { const c = team(id)!.colours; return <svg viewBox="0 0 32 30" width={size} height={size * 0.94} aria-hidden="true"><path d="M10 2 2 7l3 7 4-2v16h14V12l4 2 3-7-8-5c-1 3-11 3-12 0Z" fill={c[0]} stroke="#16142b" strokeWidth="1.4" strokeLinejoin="round" /><path d="M10 2c1 3 11 3 12 0" fill="none" stroke={c[1]} strokeWidth="2.6" /><path d="M9 25h14v3H9Z" fill={c[1]} /></svg>; };
/** Choose a team: from one competition, or from every group. */
export function TeamPicker({ value, onPick, only, taken = [] }: { value: string; onPick: (id: string) => void; only?: string; taken?: string[] }) {
  const [g, setG] = useState(0), groups = only ? [{ name: "", teams: [...COMPETITIONS.find((c) => c.id === only)!.teams] }] : TEAM_GROUPS, teams = [...(groups[g] ?? groups[0]).teams].sort((a, b) => team(a)!.name.localeCompare(team(b)!.name));
  return <>{!only && <div className="choices wrap">{groups.map((x, i) => <button type="button" key={x.name} aria-pressed={i === g} onClick={() => setG(i)}><b>{x.name}</b></button>)}</div>}
    <div className="teams">{teams.map((t) => <button type="button" key={t} aria-pressed={t === value} disabled={taken.includes(t)} onClick={() => onPick(t)}><Shirt id={t} /><span>{team(t)!.name}</span></button>)}</div></>;
}
export interface Lineup { form: string; line: Player[] }
export const ago = (d: string) => { const h = Math.floor((Date.now() - +new Date(d)) / 3600000); return h < 1 ? "less than an hour ago" : h < 24 ? `${h} ${h === 1 ? "hour" : "hours"} ago` : `${Math.floor(h / 24)} ${h < 48 ? "day" : "days"} ago`; };
export const savedForm = (id: string): { form?: string; line?: string[] } => { try { return JSON.parse(localStorage.getItem(`sitta-xi-${id}`) ?? "{}"); } catch { return {}; } };
/** Formation and eleven for a team, from the squad on the server. */
export function LineupPicker({ id, onChange }: { id: string; onChange: (l: Lineup | null) => void }) {
  const [squad, setSquad] = useState<{ players: Player[]; updatedAt: string; page: string } | null>(null), [error, setError] = useState(""), [form, setForm] = useState("4-3-3"), [line, setLine] = useState<Player[]>([]), [swap, setSwap] = useState<number | null>(null);
  useEffect(() => {
    let on = true; setSquad(null); setError(""); setSwap(null); onChange(null);
    call(`football/squad/${id}`).then((s) => { if (!on) return; const old = savedForm(id), f = old.form && SHAPE[old.form] ? old.form : "4-3-3", kept = (old.line ?? []).map((n) => s.players.find((p: Player) => p.name === n)).filter(Boolean); setSquad(s); setForm(f); setLine(kept.length === 11 && kept[0].pos === "GK" ? kept : pickEleven(s.players, f)); }, (e) => on && setError(e.message));
    return () => { on = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (line.length !== 11) return; onChange({ form, line }); try { localStorage.setItem(`sitta-xi-${id}`, JSON.stringify({ form, line: line.map((p) => p.name) })); } catch { /* not saved on this phone */ } }, [form, line]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <p className="problem" role="alert">{error}</p>;
  if (!squad) return <p className="soft">Loading the squad.</p>;
  const bench = squad.players.filter((p) => !line.some((l) => l.name === p.name)), shape = shapeOf(form);
  const change = (f: string) => { setForm(f); setLine(pickEleven(squad.players, f)); setSwap(null); };
  const tap = (i: number) => { if (swap === null) setSwap(i); else if (swap === i) setSwap(null); else { if ((i === 0) === (swap === 0)) setLine(line.map((p, k) => (k === i ? line[swap] : k === swap ? line[i] : p))); setSwap(null); } };
  return <div className="lineup"><div className="choices">{Object.keys(SHAPE).map((f) => <button type="button" key={f} aria-pressed={f === form} onClick={() => change(f)}><b>{f}</b></button>)}</div>
    <p className="soft">{swap === null ? "Tap a player to swap him." : `Swap ${line[swap].name} with:`}</p>
    <ul className="xi">{line.map((p, i) => <li key={p.name}><button type="button" aria-pressed={swap === i} onClick={() => tap(i)}><small>{shape[i]}</small><b>{p.n ?? ""}</b><span>{p.name}</span></button></li>)}</ul>
    {swap !== null && <ul className="xi bench">{bench.filter((p) => (p.pos === "GK") === (swap === 0)).map((p) => <li key={p.name}><button type="button" onClick={() => { setLine(line.map((x, k) => (k === swap ? p : x))); setSwap(null); }}><small>{p.pos}</small><b>{p.n ?? ""}</b><span>{p.name}</span></button></li>)}</ul>}
    <p className="soft small-print">Squad checked {ago(squad.updatedAt)}. From <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(squad.page.replace(/ /g, "_"))}`} rel="noreferrer" target="_blank">Wikipedia</a>, CC BY-SA.</p></div>;
}
export const LEVELS = ["Easy", "Normal", "Hard"] as const;
export const Choice = <V extends string | number | boolean>({ label, value, options, onPick }: { label: string; value: V; options: readonly (readonly [V, string])[]; onPick: (v: V) => void }) => <fieldset><legend>{label}</legend><div className="choices">{options.map(([v, t]) => <button type="button" key={String(v)} aria-pressed={v === value} onClick={() => onPick(v)}><b>{t}</b></button>)}</div></fieldset>;
export const HALVES = [[2, "4 min"], [3, "6 min"], [5, "10 min"]] as const;
