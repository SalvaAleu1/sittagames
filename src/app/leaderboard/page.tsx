"use client";
import { useEffect, useState } from "react";
import { Loading, Problem } from "@/components/Shell";
import { call } from "@/lib/client";
import { MIN_GAMES_FOR_BOARD } from "@/lib/rules";
export default function Leaders() {
  const [board, setBoard] = useState<"week" | "rating">("week"), [list, setList] = useState<any[] | null>(null), [error, setError] = useState("");
  useEffect(() => { let on = true; setList(null); call(`leaderboard?board=${board}`).then((r) => { if (on) { setList(r.players); setError(""); } }, (e) => on && setError(e.message)); return () => { on = false; }; }, [board]);
  return (
    <section className="panel" style={{ maxWidth: "42rem", width: "100%", marginInline: "auto" }}><h1>Leaders</h1>
      <div className="choices">{([["week", "This week", "Most wins since Monday"], ["rating", "Rating", `After ${MIN_GAMES_FOR_BOARD} ranked games`]] as const).map(([k, t, d]) => <button key={k} aria-pressed={board === k} onClick={() => setBoard(k)}><b>{t}</b><span>{d}</span></button>)}</div>
      <Problem text={error} />
      {!list ? !error && <Loading /> : !list.length ? <p>{board === "week" ? "No wins yet this week. The first one takes the top spot." : `Nobody has played ${MIN_GAMES_FOR_BOARD} ranked games yet.`}</p>
        : <table><thead><tr><th className="l">Place</th><th className="l">Player</th><th>{board === "week" ? "Wins" : "Rating"}</th><th>Played</th></tr></thead><tbody>{list.map((p) => <tr key={p.username} className={p.me ? "me" : ""}><td className="l">{p.place}</td><td className="l">{p.username}</td><td>{board === "week" ? p.wins : p.rating}</td><td>{p.played}</td></tr>)}</tbody></table>}
    </section>
  );
}
