"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DieFace } from "@/components/Brand";
import { Members, Problem, useAction, useMe } from "@/components/Shell";
import { ApiError, call, MODES, num } from "@/lib/client";
import type { Mode } from "@/lib/engine";
import { feeFor, STAKES } from "@/lib/rules";

const ModePick = ({ mode, set }: { mode: Mode; set: (m: Mode) => void }) => (
  <fieldset className="choices"><legend>Game length</legend>{(Object.keys(MODES) as Mode[]).map((m) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => set(m)}><b>{MODES[m].name}</b><span>{MODES[m].about}</span></button>)}</fieldset>
);
export default () => <Members why="Log in to play ranked games"><Lobby /></Members>;
function Lobby() {
  const { me, refresh } = useMe(), user = me!.user!, router = useRouter();
  const [mode, setMode] = useState<Mode>("quick"), [stake, setStake] = useState<number>(STAKES[0]), [searching, setSearching] = useState(false);
  const daily = useAction(), friend = useAction(), join = useAction(), [error, setError] = useState("");
  const live = me!.match?.status === "active" ? me!.match : null, short = user.balance < stake;
  if (searching) return <Searching mode={mode} stake={stake} onStop={(e) => { setSearching(false); setError(e ?? ""); refresh(); }} />;
  return (
    <div className="cols" style={{ display: "grid", gap: "1rem" }}>
      <section className="panel">
        <h1>Find an opponent</h1>
        <ModePick mode={mode} set={setMode} />
        <fieldset className="choices"><legend>Table</legend>{STAKES.map((s) => <button type="button" key={s} aria-pressed={stake === s} onClick={() => setStake(s)}><b>{num(s)}</b><span>points in</span></button>)}</fieldset>
        <p className="soft">The winner gets {num(stake * 2 - feeFor(stake))} points. The other {num(feeFor(stake))} is the table fee.</p>
        <Problem text={error} />
        {live ? <Link className="btn red big" href={`/match/${live.id}`}>Return to your match</Link>
          : <button className="btn red big" disabled={short} onClick={() => { setError(""); setSearching(true); }}>{short ? `You need ${num(stake)} points` : "Find opponent"}</button>}
      </section>
      <div style={{ display: "grid", gap: "1rem" }}>
        {user.daily && <section className="panel pale"><div className="split"><div><h2>Today's points</h2><p>{me!.dailyPoints} points, once a day.</p></div><button className="btn small" disabled={daily.busy} onClick={() => daily.run(async () => { await call("daily", "POST"); await refresh(); })}>Collect</button></div><Problem text={daily.error} /></section>}
        <section className="panel">
          <h2>Play a friend</h2>
          <p className="soft">No points or rating at stake.</p>
          <button className="btn" disabled={friend.busy || !!live} onClick={() => friend.run(async () => router.push(`/match/${(await call("matches/friend", "POST", { mode })).id}`))}>Create a {MODES[mode].name.toLowerCase()} game</button>
          <Problem text={friend.error} />
          <form className="row" style={{ flexWrap: "nowrap" }} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const code = new FormData(e.currentTarget).get("code"); join.run(async () => router.push(`/match/${(await call("matches/join", "POST", { code })).id}`)); }}>
            <input name="code" aria-label="Game code" placeholder="Game code" maxLength={5} autoCapitalize="characters" autoComplete="off" /><button className="btn line" disabled={join.busy}>Join</button>
          </form>
          <Problem text={join.error} />
        </section>
        <section className="panel"><div className="split"><div><h2>Practice</h2><p className="soft">Play the computer. No points.</p></div><Link className="btn line small" href="/practice">Practise</Link></div></section>
      </div>
    </div>
  );
}
function Searching({ mode, stake, onStop }: { mode: Mode; stake: number; onStop: (error?: string) => void }) {
  const router = useRouter(), [secs, setSecs] = useState(0), [others, setOthers] = useState(0), [offline, setOffline] = useState(false);
  const stop = useRef(onStop); stop.current = onStop;
  useEffect(() => {
    let on = true, found = false, t: ReturnType<typeof setTimeout>;
    const began = Date.now(), clock = setInterval(() => setSecs(Math.floor((Date.now() - began) / 1000)), 500);
    const ask = async () => {
      if (!document.hidden) try {
        const r = await call("queue", "POST", { mode, stake });
        if (r.matchId) { found = true; if (on) router.push(`/match/${r.matchId}`); return; }
        if (!on) return void call("queue", "DELETE").catch(() => {});
        setOthers(r.online); setOffline(false);
      } catch (e) {
        if (!on) return;
        if (e instanceof ApiError && e.status >= 400 && e.status < 500) return stop.current(e.message);
        setOffline(true);
      }
      if (on) t = setTimeout(ask, 2500);
    };
    ask();
    return () => { on = false; clearTimeout(t); clearInterval(clock); if (!found) call("queue", "DELETE").catch(() => {}); };
  }, [mode, stake, router]);
  const n = (secs % 6) + 1;
  return (
    <section className="panel narrow search">
      <div className="die seat0"><DieFace value={n} /></div>
      <h1>Looking for an opponent</h1>
      <p role="status">{offline ? "No connection. Trying again." : `${MODES[mode].name} game at the ${num(stake)} table. ${secs} ${secs === 1 ? "second" : "seconds"}.`}</p>
      <p className="soft">{others ? `${others} other ${others === 1 ? "player is" : "players are"} searching now.` : "Nobody else is searching right now."}</p>
      {secs >= 30 && <p>It is quiet at the moment. Stop searching to invite a friend, or keep this screen open.</p>}
      <button className="btn line" onClick={() => onStop()}>Stop searching</button>
    </section>
  );
}
