"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Members, Problem, useAction, useMe } from "@/components/Shell";
import { call, MODES, num } from "@/lib/client";
import type { Mode } from "@/lib/engine";
import { FEE_PERCENT, prizeFor, SCHEDULE_DAYS, STAKE_IDEAS, STAKE_MIN } from "@/lib/rules";

const local = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export default () => <Members why="Log in to schedule a game"><New /></Members>;
function New() {
  const { me } = useMe(), router = useRouter(), a = useAction(), balance = me!.user!.balance;
  const [seats, setSeats] = useState(4), [min, setMin] = useState(2), [stake, setStake] = useState("50"), [mode, setMode] = useState<Mode>("classic"), [wait, setWait] = useState<number | "pick">(0), [at, setAt] = useState(() => local(new Date(Date.now() + 3600000))), [hidden, setHidden] = useState(false);
  const n = Number(stake), valid = stake.trim() !== "" && Number.isInteger(n) && n >= 0, low = Math.min(min, seats);
  const pick = (label: string, items: { v: any; t: string; s?: string }[], value: any, set: (v: any) => void) => (
    <fieldset className="choices"><legend>{label}</legend>{items.map((i) => <button type="button" key={String(i.v)} aria-pressed={value === i.v} onClick={() => set(i.v)}><b>{i.t}</b>{i.s && <span>{i.s}</span>}</button>)}</fieldset>);
  const submit = () => a.run(async () => {
    const d = wait === "pick" ? new Date(at) : new Date(Date.now() + wait * 60000);
    if (isNaN(+d)) throw new Error("Choose a start time.");
    const r = await call("rooms", "POST", { mode, seats, min: low, stake: valid ? n : -1, private: hidden, ...(wait === 0 ? {} : { startsAt: d.toISOString() }) });
    router.push(`/room/${r.id}`);
  });
  return (
    <form className="panel narrow" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <h1>Schedule a game</h1>
      {pick("Players", [2, 3, 4].map((v) => ({ v, t: String(v) })), seats, setSeats)}
      {seats > 2 && pick("Can start with", Array.from({ length: seats - 1 }, (_, i) => ({ v: i + 2, t: i + 2 === seats ? `All ${seats}` : `${i + 2} or more` })), low, setMin)}
      <label className="field">Stake for each round<input inputMode="numeric" value={stake} onChange={(e) => setStake(e.target.value.replace(/\D/g, "").slice(0, 6))} /><small>In points. You have {num(balance)}. Use 0 for a friendly game, or {STAKE_MIN} and up.</small></label>
      <div className="row">{STAKE_IDEAS.filter((x) => x <= balance).map((x) => <button key={x} type="button" className="btn small line" onClick={() => setStake(String(x))}>{num(x)}</button>)}</div>
      {valid && n > 0 && <p className="soft">With {seats} players the winner gets {num(prizeFor(n, seats))} points. The table fee is {FEE_PERCENT}%.</p>}
      {pick("Starts", [{ v: 0, t: "Now" }, { v: 15, t: "15 min" }, { v: 60, t: "1 hour" }, { v: "pick", t: "Later" }], wait, setWait)}
      {wait === "pick" && <label className="field">Date and time<input type="datetime-local" value={at} min={local(new Date())} max={local(new Date(Date.now() + SCHEDULE_DAYS * 86400000))} onChange={(e) => setAt(e.target.value)} /></label>}
      {pick("Game length", (Object.keys(MODES) as Mode[]).map((m) => ({ v: m, t: MODES[m].name, s: MODES[m].about })), mode, setMode)}
      <label className="check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />Only people with the link can find this game</label>
      <Problem text={a.error} />
      <button className="btn red big" disabled={a.busy || !valid || n > balance}>{valid && n > balance ? "Not enough points" : wait === 0 ? "Open the waiting room" : "Schedule game"}</button>
    </form>
  );
}
