"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Standings, Table } from "@/components/Board";
import { Loading, Members } from "@/components/Shell";
import { call } from "@/lib/client";
import { pointsFor, startTokens } from "@/lib/engine";
import type { MatchView } from "@/lib/server/matches";

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function checkDice(v: MatchView) {
  const enc = new TextEncoder(), seed = v.seed!;
  if (hex(await crypto.subtle.digest("SHA-256", enc.encode(seed))) !== v.seedHash) return "The seed does not match the fingerprint shown at the start.";
  const key = await crypto.subtle.importKey("raw", enc.encode(seed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const rolls = v.events.filter((e) => e.t === "roll") as { die: number }[];
  for (let n = 0; n < rolls.length; n++) {
    let d = 0;
    for (let round = 0; !d; round++) for (const b of new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`roll:${n}:${round}`)))) if (b < 252) { d = (b % 6) + 1; break; }
    if (d !== rolls[n].die) return `Roll ${n + 1} does not match the seed.`;
  }
  return "";
}
export default () => <Members why="Log in to watch this replay"><Replay /></Members>;
function Replay() {
  const { id } = useParams<{ id: string }>();
  const [v, setV] = useState<MatchView | null>(null), [error, setError] = useState(""), [at, setAt] = useState(0), [on, setOn] = useState(false), [check, setCheck] = useState<string | null>(null);
  useEffect(() => { call(`matches/${id}?since=0`).then(setV, (e) => setError(e.message)); }, [id]);
  const frames = useMemo(() => {
    if (!v?.state) return [];
    let tokens: number[][] = startTokens(v.mode, v.players.length), dice = [6, 6, 6, 6], out = v.players.map(() => false), scores = v.players.map(() => 0);
    const list = [{ tokens, dice, out, scores, turn: null as number | null, text: "Start" }];
    for (const e of v.events) {
      const name = v.players[e.seat].username;
      let text = "";
      if (e.t === "roll") { dice = dice.map((d, i) => (i === e.seat ? e.die : d)); text = `${name} rolled ${e.die}`; }
      else if (e.t === "move") { scores = scores.map((n, i) => (i === e.seat ? n + pointsFor(e) : n)); tokens = tokens.map((r, s) => r.map((p, i) => (s === e.seat && i === e.token ? e.to : e.captured.some(([a, b]) => a === s && b === i) ? -1 : p))); text = e.captured.length ? `${name} sent a token back` : e.to === 56 ? `${name} brought a token home` : `${name} moved`; }
      else if (e.t === "out") { out = out.map((o, i) => o || i === e.seat); text = `${name} ${e.why === "left" ? "left the game" : "resigned"}`; }
      else text = e.why === "no-move" ? `${name} had no move` : `${name} rolled a third six`;
      list.push({ tokens, dice, out, scores, turn: e.seat, text: e.auto && e.t === "roll" ? `${text} (played automatically)` : text });
    }
    return list;
  }, [v]);
  useEffect(() => { if (!on) return; if (at >= frames.length - 1) { setOn(false); return; } const t = setTimeout(() => setAt(at + 1), 420); return () => clearTimeout(t); }, [on, at, frames.length]);
  if (error) return <div className="panel narrow"><h1>{error}</h1><Link className="btn" href="/me">Back</Link></div>;
  if (!v) return <Loading />;
  if (!frames.length) return <div className="panel narrow"><h1>This game never started</h1><Link className="btn" href="/me">Back</Link></div>;
  const f = frames[Math.min(at, frames.length - 1)], over = !!v.seed;
  return (
    <div className="cols">
      <div style={{ display: "grid", gap: ".75rem" }}>
        <Table tokens={f.tokens} corners={v.state!.corners} view={v.seat ?? 0} dice={f.dice} rolling={null} turn={f.turn} players={v.players.map((p, i) => ({ name: p.username, out: f.out[i], score: f.scores[i] }))} />
        <p className="status" style={{ minHeight: 0 }}>{f.text}</p>
        <input type="range" min={0} max={frames.length - 1} value={at} onChange={(e) => { setOn(false); setAt(Number(e.target.value)); }} aria-label="Position in the match" />
        <div className="row" style={{ justifyContent: "center" }}><button className="btn line small" disabled={at === 0} onClick={() => { setOn(false); setAt(at - 1); }}>Back</button><button className="btn small" onClick={() => { if (at >= frames.length - 1) setAt(0); setOn(!on); }}>{on ? "Pause" : "Play"}</button><button className="btn line small" disabled={at >= frames.length - 1} onClick={() => { setOn(false); setAt(at + 1); }}>Next</button></div>
      </div>
      <section className="panel" style={{ marginTop: "1rem" }}>
        <h1>{v.players.map((p) => p.username).join(", ")}</h1>
        <p>{v.status === "cancelled" ? "This game was cancelled." : v.winner === null ? "This game is still being played." : `${v.players[v.winner]?.username} won.`}</p>
        {over && v.status === "finished" && v.state!.places.length > 0 && <Standings state={v.state!} names={v.players.map((p) => p.username)} />}
        <h2>Check the dice</h2>
        <p>This recalculates every roll on your own phone from the match seed and compares it with what was played.</p>
        <button className="btn" disabled={!over} onClick={async () => { try { setCheck(await checkDice(v)); } catch { setCheck("This browser cannot run the check."); } }}>{over ? "Check every roll" : "Available after the match"}</button>
        {check !== null && (check === "" ? <p className="up" role="status" style={{ whiteSpace: "normal" }}>All {v.events.filter((e) => e.t === "roll").length} rolls match the seed.</p> : <p className="problem" role="alert">{check}</p>)}
        <details><summary>Fingerprint and seed</summary><p style={{ overflowWrap: "anywhere", fontSize: ".85rem", marginTop: ".5rem" }}>Fingerprint: {v.seedHash}<br />Seed: {v.seed ?? "hidden until the match ends"}</p></details>
      </section>
    </div>
  );
}
