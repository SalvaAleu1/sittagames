"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GameEvent, Seat } from "@/lib/engine";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Animates game events one after another. `busy` is true while anything is still moving. */
export function usePlayback(start: number[][]) {
  const [tokens, setTokens] = useState(start);
  const [dice, setDice] = useState<number[]>([6, 6, 6, 6]);
  const [rolling, setRolling] = useState<Seat | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(0);
  const chain = useRef(Promise.resolve()), epoch = useRef(0), alive = useRef(true), speed = useRef(1), waiting = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const reset = useCallback((t: number[][], d?: number[]) => { epoch.current++; setTokens(t.map((r) => [...r])); if (d) setDice(d); setRolling(null); setNote(""); }, []);
  const play = useCallback((events: GameEvent[]) => {
    const mine = epoch.current;
    setPending((n) => n + 1); waiting.current++;
    const run = async () => {
      for (const e of events) {
        if (!alive.current || mine !== epoch.current) break;
        const fast = document.hidden || waiting.current > 3 || events.length > 12 ? 0 : 1 / speed.current;
        const set = (seat: Seat, i: number, p: number) => setTokens((t) => t.map((r, s) => (s === seat ? r.map((v, k) => (k === i ? p : v)) : r)));
        if (e.t === "roll") {
          setNote(""); setRolling(e.seat); await wait(380 * fast);
          setDice((d) => d.map((v, i) => (i === e.seat ? e.die : v))); setRolling(null); await wait(260 * fast);
        } else if (e.t === "move") {
          if (e.from === -1) { set(e.seat, e.token, e.to); await wait(200 * fast); }
          else if (!fast) set(e.seat, e.token, e.to);
          else for (let p = e.from + 1; p <= e.to; p++) { set(e.seat, e.token, p); await wait(115 * fast); if (mine !== epoch.current) break; }
          if (mine !== epoch.current) break;
          if (e.captured.length) { setTokens((t) => t.map((r, s) => r.map((v, k) => (e.captured.some(([a, b]) => a === s && b === k) ? -1 : v)))); setNote("Sent back to base"); await wait(500 * fast); }
        } else if (e.t === "out") { setTokens((t) => t.map((r, s) => (s === e.seat ? r.map(() => -1) : r))); setNote(e.why === "left" ? "A player left" : "A player resigned"); await wait(700 * fast); }
        else { setNote(e.why === "no-move" ? "No move" : "Third six, turn over"); await wait(600 * fast); }
      }
      waiting.current--;
      if (alive.current) setPending((n) => n - 1);
    };
    chain.current = chain.current.then(run, run);
    return chain.current;
  }, []);
  return { tokens, dice, rolling, setRolling, note, setNote, busy: pending > 0, play, reset, speed };
}
