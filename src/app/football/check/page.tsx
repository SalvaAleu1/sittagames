"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
/** Sends messages from this phone to itself through the live line and times them. */
export default function Check() {
  const [r, setR] = useState<{ ms: number; got: number } | null>(null), [fail, setFail] = useState(false), [n, setN] = useState(0);
  useEffect(() => {
    setR(null); setFail(false); const id = `test-${crypto.randomUUID()}`, base = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/football/relay`, w = [0, 1].map((s) => new WebSocket(`${base}?game=${id}&seat=${s}`)), times: number[] = []; let ready = 0, done = false;
    const end = (ok: boolean) => { if (done) return; done = true; w.forEach((x) => x.close()); if (ok) setR({ ms: Math.round(times.sort((a, b) => a - b)[times.length >> 1]), got: times.length }); else setFail(true); };
    const go = () => { for (let i = 0; i < 20; i++) setTimeout(() => { if (w[0].readyState === 1) w[0].send(`p|${performance.now()}`); }, i * 100); setTimeout(() => end(times.length > 3), 4000); };
    w.forEach((x, i) => { x.onmessage = (e) => { const t = String(e.data); if (t === "w") { if (++ready === 2) go(); } else if (i === 1) times.push(performance.now() - Number(t.slice(2))); }; x.onerror = () => end(false); });
    const t = setTimeout(() => { if (ready < 2) end(false); }, 9000); return () => { clearTimeout(t); done = true; w.forEach((x) => x.close()); };
  }, [n]);
  return <section className="panel stack"><h1>Connection test</h1>
    {fail ? <p>The live line did not open. Check your network and try again.</p> : !r ? <p>Testing. This takes about 5 seconds.</p> : <><p className="lead">{r.ms} ms</p><p>{r.ms < 160 ? "Good for online football." : r.ms < 300 ? "Playable. You may see small jumps." : "Slow. Expect jumps. Try another network or move closer to the signal."}</p><p className="soft">{r.got} of 20 messages arrived. Two players near each other can be faster than this, because their phones connect directly when the network allows.</p></>}
    <div className="row"><button className="btn" onClick={() => setN(n + 1)}>Test again</button><Link className="btn line" href="/football">Football</Link></div></section>;
}
