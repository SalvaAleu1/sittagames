"use client";
import { useMe } from "./Shell";
import { money, num } from "@/lib/client";
import { FEE_PERCENT, prizeFor, STAKE_IDEAS, STAKE_MIN } from "@/lib/rules";
export interface StakeValue { currency: string; stake: number; ok: boolean }
/** Free, coins, or cash when it is open. The choice is the same for every football game and cup. */
export function StakePicker({ players, currency, stake, set }: { players: number; currency: string; stake: string; set: (v: { currency: string; stake: string }) => void }) {
  const { me } = useMe(), cash = me?.cash, canCash = !!cash?.open && !!cash.football && !cash.agent && me?.user?.role !== "admin", real = currency !== "points" && currency !== "free", have = real ? cash!.balance : me?.user?.balance ?? 0, n = Number(stake);
  const options = [["free", "Free", "Just play"], ["points", "Coins", `You have ${num(me?.user?.balance ?? 0)}`], ...(canCash ? [[cash!.stage, cash!.stage === "SSP" ? "Cash" : "Training money", cash!.wallet ? money(cash!.balance, cash!.stage) : "Open a wallet first"]] : [])];
  return <><fieldset><legend>Play for</legend><div className="choices">{options.map(([v, t, s]) => <button type="button" key={v} aria-pressed={currency === v} onClick={() => set({ currency: v, stake: v === "free" ? "0" : v === "points" ? "50" : String(cash!.limits?.[0] ?? 500) })}><b>{t}</b><span>{s}</span></button>)}</div></fieldset>
    {currency !== "free" && <><label className="field">Stake for each player<input inputMode="numeric" value={stake} onChange={(e) => set({ currency, stake: e.target.value.replace(/\D/g, "").slice(0, 9) })} />{n > have ? <small className="down">You have {money(have, real ? currency : "points")}.</small> : <small>{n >= STAKE_MIN ? `The winner gets ${money(prizeFor(n, players), currency)}. We keep ${FEE_PERCENT}%.` : `From ${num(real ? cash!.limits?.[0] ?? 500 : STAKE_MIN)}.`}</small>}</label>
      <div className="row">{(real ? [500, 1000, 2000, 5000] : STAKE_IDEAS).filter((x) => x <= have).map((x) => <button key={x} type="button" className="btn small line" onClick={() => set({ currency, stake: String(x) })}>{num(x)}</button>)}</div></>}</>;
}
export const stakeOf = (v: { currency: string; stake: string }) => (v.currency === "free" ? { stake: 0, currency: "points" } : { stake: Number(v.stake), currency: v.currency });
