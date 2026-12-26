"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Members, Problem, useAction, useMe } from "@/components/Shell";
import { call, modeOf, modesOf, money, num } from "@/lib/client";
import type { Mode } from "@/lib/engine";
import { FEE_PERCENT, prizeFor, SCHEDULE_DAYS, STAKE_IDEAS, STAKE_MIN } from "@/lib/rules";

const local = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export default () => <Members why="Log in to schedule a game"><Suspense><New /></Suspense></Members>;
function New() {
  const game = useSearchParams().get("game") === "dominoes" ? "dominoes" : "ludo", { me } = useMe(), router = useRouter(), a = useAction(), cash = me!.cash!, canCash = cash.open && cash.wallet && !cash.agent;
  const [cur, setCur] = useState<string>("points"), real = cur !== "points", balance = real ? cash.balance : me!.user!.balance;
  const [seats, setSeats] = useState(4), [min, setMin] = useState(2), [stake, setStake] = useState("50"), [mode, setMode] = useState<Mode>("classic"), [wait, setWait] = useState<number | "pick">(0), [at, setAt] = useState(() => local(new Date(Date.now() + 3600000))), [hidden, setHidden] = useState(false);
  const n = Number(stake), valid = stake.trim() !== "" && Number.isInteger(n) && n >= 0, low = Math.min(min, seats);
  const pick = (label: string, items: { v: any; t: string; s?: string }[], value: any, set: (v: any) => void) => (
    <fieldset className="choices"><legend>{label}</legend>{items.map((i) => <button type="button" key={String(i.v)} aria-pressed={value === i.v} onClick={() => set(i.v)}><b>{i.t}</b>{i.s && <span>{i.s}</span>}</button>)}</fieldset>);
  const submit = () => a.run(async () => {
    const d = wait === "pick" ? new Date(at) : new Date(Date.now() + wait * 60000);
    if (isNaN(+d)) throw new Error("Choose a start time.");
    const r = await call("rooms", "POST", { game, mode, seats, min: low, currency: cur, stake: valid ? n : -1, private: hidden, ...(wait === 0 ? {} : { startsAt: d.toISOString() }) });
    router.push(`/room/${r.id}`);
  });
  return (
    <form className="panel narrow" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <h1>Schedule {game === "ludo" ? "ludo" : "dominoes"}</h1>
      {canCash && pick("Play for", [{ v: "points", t: "Coins", s: "Free" }, { v: cash.stage, t: cash.stage === "SSP" ? "Cash" : "Training money", s: cash.stage === "SSP" ? "From your wallet" : "Not real" }], cur, (v) => { setCur(v); setStake(v === "points" ? "50" : "1000"); })}
      {pick("Players", [2, 3, 4].map((v) => ({ v, t: String(v) })), seats, setSeats)}
      {seats > 2 && pick("Can start with", Array.from({ length: seats - 1 }, (_, i) => ({ v: i + 2, t: i + 2 === seats ? `All ${seats}` : `${i + 2} or more` })), low, setMin)}
      <label className="field">Stake for each round<input inputMode="numeric" value={stake} onChange={(e) => setStake(e.target.value.replace(/\D/g, "").slice(0, 9))} /><small>{real ? `You have ${money(balance, cur)}.` : `In coins. You have ${num(balance)}. Use 0 for a friendly game, or ${STAKE_MIN} and up.`}</small></label>
      <div className="row">{(real ? [500, 1000, 2000, 5000] : STAKE_IDEAS).filter((x) => x <= balance).map((x) => <button key={x} type="button" className="btn small line" onClick={() => setStake(String(x))}>{num(x)}</button>)}</div>
      {valid && n > 0 && <p className="soft">With {seats} players the winner gets {money(prizeFor(n, seats), cur)}. We keep {FEE_PERCENT}% of the pot, {money(n * seats - prizeFor(n, seats), cur)}.</p>}
      {pick("Starts", [{ v: 0, t: "Now" }, { v: 15, t: "15 min" }, { v: 60, t: "1 hour" }, { v: "pick", t: "Later" }], wait, setWait)}
      {wait === "pick" && <label className="field">Date and time<input type="datetime-local" value={at} min={local(new Date())} max={local(new Date(Date.now() + SCHEDULE_DAYS * 86400000))} onChange={(e) => setAt(e.target.value)} /></label>}
      {pick("Game length", (Object.keys(modesOf(game)) as Mode[]).map((m) => ({ v: m, t: modeOf(game, m).name, s: modeOf(game, m).about })), mode, setMode)}
      <label className="check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />Only people with the link can find this game</label>
      <Problem text={a.error} />
      <button className="btn red big" disabled={a.busy || !valid || n > balance}>{valid && n > balance ? real ? "Not enough money" : "Not enough coins" : wait === 0 ? "Open the waiting room" : "Schedule game"}</button>
    </form>
  );
}
