"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Loading, Problem } from "@/components/Shell";
import { call, num } from "@/lib/client";
import { MIN_GAMES_FOR_BOARD } from "@/lib/rules";
const GAMES = [["ludo", "Ludo"], ["football", "Football"], ["dominoes", "Dominoes"]] as const;
export default () => <Suspense><Leaders /></Suspense>;
function Leaders() {
  const q = useSearchParams().get("game"), [game, setGame] = useState<string>(GAMES.some(([g]) => g === q) ? q! : "ludo");
  const [board, setBoard] = useState<"week" | "rating">("week"), [list, setList] = useState<any[] | null>(null), [error, setError] = useState("");
  useEffect(() => { let on = true; setList(null); call(`leaderboard?game=${game}&board=${game === "ludo" ? board : "week"}`).then((r) => { if (on) { setList(r.players); setError(""); } }, (e) => on && setError(e.message)); return () => { on = false; }; }, [board, game]);
  return (
    <section className="panel" style={{ maxWidth: "42rem", width: "100%", marginInline: "auto" }}><h1>Leaders</h1>
      <div className="choices">{GAMES.map(([g, t]) => <button key={g} aria-pressed={game === g} onClick={() => setGame(g)}><b>{t}</b></button>)}</div>
      {game === "ludo" && <div className="choices">{([["week", "This week", "Points since Monday"], ["rating", "Rating", `After ${MIN_GAMES_FOR_BOARD} ranked games`]] as const).map(([k, t, d]) => <button key={k} aria-pressed={board === k} onClick={() => setBoard(k)}><b>{t}</b><span>{d}</span></button>)}</div>}
      <Problem text={error} />
      {!list ? !error && <Loading /> : !list.length ? <p>{(board === "week" || game !== "ludo") ? "No points yet this week. Play a game to take the top spot." : `Nobody has played ${MIN_GAMES_FOR_BOARD} ranked games yet.`}</p>
        : <table className="leaders"><thead><tr><th className="l">Place</th><th className="l">Player</th><th>{(board === "week" || game !== "ludo") ? "Points" : "Rating"}</th><th className="extra">Won</th><th>Played</th></tr></thead><tbody>{list.map((p) => <tr key={p.username} className={p.me ? "me" : ""}><td className="l">{p.place}</td><td className="l">{p.username}</td><td>{num((board === "week" || game !== "ludo") ? p.score : p.rating)}</td><td className="extra">{p.wins}</td><td>{p.played}</td></tr>)}</tbody></table>}
    </section>
  );
}
