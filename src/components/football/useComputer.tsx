"use client";
import { useEffect, useRef, useState } from "react";
import { call } from "@/lib/client";
import { botInput, botSub, type Level } from "@/lib/football/bot";
import { newMatch, step, type Config } from "@/lib/football/engine";
import { matchday, pickEleven, type Player } from "@/lib/football/squad";
import { savedForm } from "./Picker";
import { Controls, Stage, Summary, type Driver } from "./Stage";
/** A match against the computer, played entirely on this phone. */
export function ComputerMatch({ teams, seat, half, level, knockout, onEnd, after }: { teams: [string, string]; seat: 0 | 1; half: number; level: Level; knockout: boolean; onEnd?: (s: Float64Array) => void; after: (s: Float64Array, again: () => void) => React.ReactNode }) {
  const driver = useRef<Driver | null>(null), [lines, setLines] = useState<[Player[], Player[]] | null>(null), [cfg, setCfg] = useState<Config | null>(null), [error, setError] = useState(""), [paused, setPaused] = useState(true), [begun, setBegun] = useState(false), [over, setOver] = useState<Float64Array | null>(null), [n, setN] = useState(0);
  useEffect(() => {
    let on = true;
    Promise.all(teams.map((t) => call(`football/squad/${t}`))).then((sq) => { if (!on) return; const forms: [string, string] = ["4-3-3", "4-4-2"], ls = sq.map((s, i) => { const old = i === seat ? savedForm(teams[i]) : {}; if (old.form) forms[i] = old.form; const kept = (old.line ?? []).map((x) => s.players.find((p: Player) => p.name === x)).filter(Boolean) as Player[]; return matchday(s.players, kept.length === 11 && kept[0].pos === "GK" ? kept : pickEleven(s.players, forms[i])); }) as [Player[], Player[]]; setCfg({ half: half * 1800, knockout, forms, bench: [ls[0].length - 11, ls[1].length - 11] }); setLines(ls); }, (e) => on && setError(e.message));
    return () => { on = false; };
  }, [teams[0], teams[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (cfg && lines && !driver.current) { const state = newMatch(crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, cfg), before = state.slice(); driver.current = { state, before, play(input) { const other = (1 - seat) as 0 | 1, bot = botSub(state, other, lines![other], cfg.half) || botInput(state, other, level); before.set(state); if (seat === 0) step(state, cfg, input, bot); else step(state, cfg, bot, input); return true; } }; }
  if (error) return <div className="panel narrow"><h1>{error}</h1><a className="btn" href="/football">Back to football</a></div>;
  if (!lines || !cfg) return <p className="status">Loading the squads.</p>;
  const begin = () => { setBegun(true); setPaused(false); goFull(); }, again = () => { driver.current = null; setOver(null); setBegun(false); setPaused(true); setN(n + 1); };
  return <Stage key={n} driver={driver} cfg={cfg} seat={seat} teams={teams} lines={lines} paused={paused} canPause={begun && !over} setPaused={setPaused} onFull={() => { const s = driver.current!.state.slice(); setOver(s); onEnd?.(s); }}>
    {over ? <><Summary s={over} teams={teams} lines={lines} />{after(over, again)}</> : paused ? <><h1>{begun ? "Paused" : "Ready"}</h1><div className="row"><button className="btn red" onClick={begin}>{begun ? "Carry on" : "Kick off"}</button><a className="btn line" href="/football">Leave</a></div>{begun && <Summary s={driver.current!.state} teams={teams} lines={lines} />}<Controls /></> : null}
  </Stage>;
}
/** Fills the screen and turns it sideways where the phone allows. */
export function goFull() { const d = document.documentElement as any; if (matchMedia("(pointer: coarse)").matches) Promise.resolve(d.requestFullscreen?.()).then(() => (screen.orientation as any)?.lock?.("landscape")).catch(() => {}); }
