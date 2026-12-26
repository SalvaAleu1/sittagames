"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Loading, Problem, useAction, useMe } from "@/components/Shell";
import type { Game } from "@/lib/rules";
import { Seats } from "@/components/Seats";
import { call, modeOf, money, num, startsIn } from "@/lib/client";
import type { RoomCard } from "@/lib/server/rooms";

type Card = RoomCard & { status?: string };
const stakeText = (r: Card) => (r.stake ? money(r.stake, r.currency) : "Friendly");
const about = (r: Card) => `${r.host}, rated ${r.rating}. ${modeOf(r.game, r.mode).name} game${r.round ? `, ${r.round} ${r.round === 1 ? "round" : "rounds"} played` : ""}`;

/** Every open game with a free seat, soonest first. */
export function GameHub({ game }: { game: Game }) {
  const { me, refresh } = useMe(), router = useRouter(), daily = useAction(), join = useAction();
  const [seats, setSeats] = useState(""), [kind, setKind] = useState(""), [max, setMax] = useState(""), [list, setList] = useState<Card[] | null>(null), [mine, setMine] = useState<Card[]>([]), [next, setNext] = useState<string | null>(null), [error, setError] = useState(""), [more, setMore] = useState(false), [older, setOlder] = useState<Card[]>([]);
  const q = `rooms?game=${game}&seats=${seats}&money=${kind}&max=${max === "mine" ? me?.user?.balance ?? "" : max}`;
  const load = useCallback(async () => { try { const r = await call(q); setList(r.rooms); setMine(r.mine.filter((x: Card) => x.game === game)); setNext((n) => n ?? r.next); setError(""); } catch (e: any) { setError(e.message); } }, [q]);
  useEffect(() => { setOlder([]); setNext(null); load(); const t = setInterval(() => { if (!document.hidden) load(); }, 5000); return () => clearInterval(t); }, [load]);
  const practice = game === "ludo" ? "/practice" : "/dominoes/practice", shown = [...(list ?? []), ...older.filter((o) => !list?.some((r) => r.id === o.id))], user = me?.user;
  const take = (id: string) => join.run(async () => { if (user) await call(`rooms/${id}`, "POST", { action: "join" }); router.push(`/room/${id}`); });
  return (
    <>
      <div className="head"><h1>{game === "ludo" ? "Ludo" : "Dominoes"}</h1><Link className="btn red" href={`/new?game=${game}`}>Schedule a game</Link></div>
      {user?.daily && <section className="panel pale"><div className="split"><div><h2>Today&apos;s coins</h2><p>{me!.dailyPoints} coins, once a day.</p></div><button className="btn small" disabled={daily.busy} onClick={() => daily.run(async () => { await call("daily", "POST"); await refresh(); })}>Collect</button></div><Problem text={daily.error} /></section>}
      {mine.length > 0 && <><h2>Your games</h2>{mine.map((r) => <Link key={r.id} href={`/room/${r.id}`} className="game-card mine"><span className="stake">{stakeText(r)}</span><span className="time">{r.status === "playing" ? `Round ${r.round} on` : startsIn(r.starts_at)}</span><small>{modeOf(r.game, r.mode).name} game{r.host === user?.username ? ", hosted by you" : `, hosted by ${r.host}`}</small><Seats taken={r.players} of={r.seats} /></Link>)}</>}
      <div className="head"><h2>Open to join</h2></div>
      {me?.cash?.open && <div className="choices">{[["", "All games"], ["cash", "Cash"], ["points", "Coins"]].map(([v, t]) => <button key={v} aria-pressed={kind === v} onClick={() => setKind(v)}><b>{t}</b></button>)}</div>}
      <div className="filters"><select aria-label="Number of players" value={seats} onChange={(e) => setSeats(e.target.value)}><option value="">Any players</option>{[2, 3, 4].map((n) => <option key={n} value={n}>{n} players</option>)}</select>
        <select aria-label="Highest stake" value={max} onChange={(e) => setMax(e.target.value)}><option value="">Any stake</option>{user && kind !== "cash" && <option value="mine">Up to my coins</option>}<option value="0">Friendly only</option>{[100, 500, 1000].map((n) => <option key={n} value={n}>Up to {num(n)}</option>)}</select></div>
      <Problem text={error || join.error} />
      {!list ? !error && <Loading /> : !shown.length ? <section className="panel"><h2>No open games{seats || max ? " match that" : " right now"}</h2><p>Schedule one and send the link to your friends. Anyone online will see it here too.</p><div className="row"><Link className="btn" href={`/new?game=${game}`}>Schedule a game</Link><Link className="btn line" href={practice}>Practise</Link></div></section>
        : shown.map((r) => (
          <article key={r.id} className="game-card"><span className="stake">{stakeText(r)}</span><span className="time">{startsIn(r.starts_at)}</span><small>{about(r)}</small><Seats taken={r.players} of={r.seats} />
            <Link href={`/room/${r.id}`} style={{ fontSize: ".9rem" }}>Details</Link><button className="btn small act" disabled={join.busy} onClick={() => take(r.id)}>Join</button></article>))}
      {next && <button className="btn line" disabled={more} onClick={async () => { setMore(true); try { const r = await call(`${q}&after=${encodeURIComponent(next)}`); setOlder((o) => [...o, ...r.rooms]); setNext(r.next ?? ""); } catch (e: any) { setError(e.message); } setMore(false); }}>Show more games</button>}
      <section className="panel"><div className="split"><div><h2>Practice</h2><p className="soft">Play the computer. Just for fun.</p></div><Link className="btn line small" href={practice}>Practise</Link></div></section>
      <nav className="more" aria-label="More">{game === "ludo" && <Link href="/tournaments">Cups</Link>}<Link href={`/leaderboard?game=${game}`}>Leaders</Link><Link href={game === "ludo" ? "/rules" : "/dominoes/rules"}>Rules</Link></nav>
    </>
  );
}
