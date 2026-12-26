"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { B, dirTo, EV, goalsOf, minute, P, PHASE, PL, T, type Config } from "@/lib/football/engine";
import { statsOf } from "@/lib/football/log";
import { short, type Player } from "@/lib/football/squad";
import { kits, team } from "@/lib/football/teams";
import { Scene } from "./scene";
import { Sound } from "./sound";

export interface Driver { state: Float64Array; before: Float64Array; /** Advances one step. False means it is waiting. */ play(input: number): boolean }
export const code = (id: string) => { const w = team(id)!.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").toUpperCase().split(" ").filter((x) => !/^(FC|SV|1|DE|OF|AND)$/.test(x)); return w.length > 1 && w[0].length > 2 ? w[0][0] + w[w.length - 1].slice(0, 2) : w.length > 1 ? (w[0] + w[1]).slice(0, 3) : w[0].slice(0, 3); };
const ATTACK = { pass: "Pass", through: "Through", lob: "Long pass", shot: "Shot", long: "Long shot" }, DEFEND = { pass: "Switch", through: "Press", lob: "Slide", shot: "Tackle", long: "" };
type Btn = keyof typeof ATTACK;
const KEYS: Record<string, number> = { KeyK: B.pass, KeyJ: B.through, KeyI: B.lob, KeyL: B.shot, KeyO: B.long, ShiftLeft: B.sprint, ShiftRight: B.sprint, Space: B.sprint };
export function Stage({ driver, cfg, seat, teams, lines, names, children, onFull, paused, canPause, setPaused, hold }: {
  driver: React.RefObject<Driver | null>; cfg: Config; seat: 0 | 1; teams: [string, string]; lines: [Player[], Player[]]; names?: [string, string]; children?: ReactNode; onFull: () => void; paused: boolean; canPause: boolean; setPaused: (p: boolean) => void; hold?: string;
}) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), radar = useRef<HTMLCanvasElement>(null), stick = useRef<HTMLDivElement>(null), nub = useRef<HTMLDivElement>(null), meter = useRef<HTMLElement>(null), clock = useRef<HTMLSpanElement>(null);
  const down = useRef(0), move = useRef(0), stop = useRef(paused), full = useRef(onFull); stop.current = paused; full.current = onFull;
  const [ui, setUi] = useState({ a: 0, b: 0, phase: 1 as number, side: 0, defend: false, me: 0, you: 0, half: 0, pens: [0, 0, 0, 0] }), [banner, setBanner] = useState<{ big: string; small?: string } | null>(null), [sound] = useState(() => new Sound()), [muted, setMuted] = useState(false), [failed, setFailed] = useState(false);
  const kit = kits(teams[0], teams[1]), who = (i: number) => lines[i < 11 ? 0 : 1][i % 11]?.name ?? "";
  useEffect(() => {
    let scene: Scene; try { scene = new Scene(cv.current!, { kits: kit, seat, numbers: [lines[0].map((p, i) => p.n ?? i + 1), lines[1].map((p, i) => p.n ?? i + 1)] }); } catch { setFailed(true); return; }
    const el = box.current!; let turned = false;
    const fit = () => { const w = innerWidth, h = innerHeight; turned = h > w * 1.05; el.classList.toggle("turned", turned); const [x, y] = turned ? [h, w] : [w, h]; el.classList.toggle("tight", x < 720); el.style.width = `${x}px`; el.style.height = `${y}px`; scene.size(x, y); }; fit(); addEventListener("resize", fit);
    /* Touch: the left side is the stick, wherever the thumb lands. */
    const touches = new Map<number, { x: number; y: number }>(), local = (e: PointerEvent) => (turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
    let thumb = -1;
    const start = (e: PointerEvent) => { if ((e.target as Element).closest("button,a,.over")) return; const p = local(e); if (p.x > el.clientWidth * 0.5 || thumb >= 0) return; thumb = e.pointerId; touches.set(thumb, p); const s = stick.current!; s.style.left = `${p.x}px`; s.style.top = `${p.y}px`; s.style.right = s.style.bottom = "auto"; s.classList.add("on"); drag(e); };
    const drag = (e: PointerEvent) => { if (e.pointerId !== thumb) return; const o = touches.get(thumb)!, p = local(e), dx = p.x - o.x, dy = p.y - o.y, l = Math.sqrt(dx * dx + dy * dy), k = l > 46 ? 46 / l : 1; move.current = l < 11 ? 0 : dirTo(dx, dy); nub.current!.style.transform = `translate(${dx * k}px,${dy * k}px)`; };
    const lift = (e: PointerEvent) => { if (e.pointerId !== thumb) return; thumb = -1; move.current = 0; const s = stick.current!; s.classList.remove("on"); s.removeAttribute("style"); nub.current!.style.transform = ""; };
    const wake = () => { sound.start(); }; el.addEventListener("pointerdown", start); addEventListener("pointermove", drag); addEventListener("pointerup", lift); addEventListener("pointercancel", lift); addEventListener("pointerdown", wake); addEventListener("keydown", wake);
    const keys = new Set<string>(), kd = (e: KeyboardEvent) => { if (KEYS[e.code] || e.code.startsWith("Arrow")) e.preventDefault(); if (e.code === "Escape" && canPause) setPaused(!stop.current); keys.add(e.code); }, ku = (e: KeyboardEvent) => keys.delete(e.code), blur = () => keys.clear(); addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("blur", blur);
    const input = () => {
      let i = down.current, x = 0, y = 0; for (const k in KEYS) if (keys.has(k)) i |= KEYS[k];
      if (keys.has("ArrowLeft") || keys.has("KeyA")) x--; if (keys.has("ArrowRight") || keys.has("KeyD")) x++; if (keys.has("ArrowUp") || keys.has("KeyW")) y--; if (keys.has("ArrowDown") || keys.has("KeyS")) y++;
      let d = x || y ? dirTo(x, y) : move.current;
      const pad = navigator.getGamepads?.()[0]; if (pad) { const [gx, gy] = pad.axes, on = (n: number) => pad.buttons[n]?.pressed; if (gx * gx + gy * gy > 0.12) d = dirTo(gx, gy); if (on(12)) d = 13; if (on(13)) d = 5; if (on(14)) d = 9; if (on(15)) d = 1; i |= (on(0) ? B.pass : 0) | (on(1) ? B.lob : 0) | (on(2) ? B.shot : 0) | (on(3) ? B.through : 0) | (on(7) ? B.long : 0) | (on(5) ? B.sprint : 0); }
      // The shoot-out is seen from behind the taker, so left and right on the stick are the sides of the goal.
      if (d && driver.current?.state[T.phase] === PHASE.shootout) d = ((d + 3) % 16) + 1;
      return i | d;
    };
    let raf = 0, last = performance.now(), acc = 0, seen = -1, uiKey = "", ended = false, ctx = radar.current!.getContext("2d")!, bannerEnd = 0;
    const say = (big: string, small?: string, ms = 2200) => { setBanner({ big, small }); bannerEnd = performance.now() + ms; };
    const events = (s: Float64Array) => {
      const id = s[T.eventTick] * 100 + s[T.event]; if (id === seen || s[T.eventTick] < seen / 100 - 40) return; seen = id;
      const e = s[T.event], by = s[T.eventBy], mine = (by < 11 ? 0 : 1) === seat;
      if (e === EV.kick) sound.kick(false); else if (e === EV.shot) { sound.kick(true); sound.excite(1); }
      else if (e === EV.goal && s[T.phase] === PHASE.goal) { const g = goalsOf(s).at(-1)!; say("Goal!", `${who(g.by)}${(g.by < 11 ? 0 : 1) !== g.team ? " (own goal)" : ""} ${g.minute}'`, 3400); sound.roar(); if (g.team === seat) navigator.vibrate?.([60, 50, 120]); }
      else if (e === EV.goal) { say("Scored"); sound.roar(); } else if (e === EV.save) { say("Saved", who(by), 1300); sound.excite(1); } else if (e === EV.post) say(s[T.phase] === PHASE.shootout ? "Missed" : "Off the woodwork", undefined, 1300);
      else if (e === EV.foul) { say("Foul", undefined, 1400); sound.whistle(); } else if (e === EV.yellow) { say("Yellow card", who(by)); sound.whistle(); } else if (e === EV.red) { say("Red card", who(by)); sound.whistle(); } else if (e === EV.offside) { say("Offside", undefined, 1500); sound.whistle(); }
      else if (e === EV.penalty) { say("Penalty", mine ? "Aim, then hold and release a kick" : "Point the stick where you want to dive", 2600); sound.whistle(); } else if (e === EV.corner) say("Corner", undefined, 1100); else if (e === EV.throwIn) say("Throw-in", undefined, 900); else if (e === EV.goalKick) say("Goal kick", undefined, 900);
      else if (e === EV.half) { say(s[T.half] === 0 ? "Half time" : "Golden goal next", `${s[T.score]} - ${s[T.score + 1]}`, 3000); sound.whistle(2); } else if (e === EV.whistle) { say("Penalties", "Aim left or right, hold a kick and let go. To save, point the stick.", 3200); sound.whistle(); } else if (e === EV.full) sound.whistle(3);
    };
    const mini = (s: Float64Array) => { const c = ctx, w = 150, h = 97, X = (x: number) => ((x + 52.5) / 105) * w, Y = (y: number) => ((y + 34) / 68) * h; c.clearRect(0, 0, w, h); c.fillStyle = "rgba(9,40,22,.62)"; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(255,255,255,.5)"; c.strokeRect(0.5, 0.5, w - 1, h - 1); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke(); for (let i = 0; i < 22; i++) { const p = P(i); if (s[p + PL.off]) continue; const t = i < 11 ? 0 : 1; c.fillStyle = kit[t].shirt; c.beginPath(); c.arc(X(s[p]), Y(s[p + 1]), i === s[T.active + seat] ? 4.6 : 3.1, 0, 7); c.fill(); if (i === s[T.active + seat]) { c.strokeStyle = "#ffc72e"; c.lineWidth = 2; c.stroke(); c.lineWidth = 1; } } c.fillStyle = "#fff"; c.beginPath(); c.arc(X(s[T.bx]), Y(s[T.by]), 2.2, 0, 7); c.fill(); };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min((now - last) / 1000, 0.25); last = now; const d = driver.current; if (!d || !clock.current || !meter.current) return;
      if (!stop.current) { acc += dt; let n = 0; while (acc >= 1 / 30 && n++ < 6) { acc -= 1 / 30; if (!d.play(input())) { acc = Math.min(acc, 1 / 30); break; } } if (n >= 6) acc = 0; }
      const s = d.state; events(s); scene.draw(d.before, s, Math.min(1, acc * 30), dt);
      if (bannerEnd && now > bannerEnd) { bannerEnd = 0; setBanner(null); }
      if (s[T.tick] % 3 === 0) mini(s);
      clock.current.textContent = s[T.half] === 3 ? "Pens" : `${minute(s, cfg)}'`;
      const pow = s[T.charge + seat] / 20; meter.current.style.width = `${pow * 100}%`; meter.current.parentElement!.style.opacity = pow > 0 ? "1" : "0";
      const o = s[T.owner], ph = s[T.phase], mineNow = ph !== PHASE.play ? s[T.side] === seat : (o >= 0 ? o : s[T.last]) < 0 || ((o >= 0 ? o : s[T.last]) < 11 ? 0 : 1) === seat, next = { a: s[T.score], b: s[T.score + 1], phase: ph, side: s[T.side], defend: !mineNow, me: s[T.active + seat], you: s[T.active + 1 - seat], half: s[T.half], pens: [s[T.pens], s[T.pens + 1], s[T.pensIn], s[T.pensIn + 1]] }, key = JSON.stringify(next);
      if (key !== uiKey) { uiKey = key; setUi(next); }
      if (s[T.tick] % 30 === 0) sound.excite(Math.max(0, (Math.abs(s[T.bx]) - 22) / 34));
      if (ph === PHASE.full && !ended) { ended = true; setTimeout(() => full.current(), 700); }
    };
    raf = requestAnimationFrame(loop); (window as any).__match = driver;
    const hide = () => { if (document.hidden && canPause) setPaused(true); if (document.hidden) sound.excite(0); }; document.addEventListener("visibilitychange", hide);
    document.documentElement.classList.add("playing");
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", fit); el.removeEventListener("pointerdown", start); removeEventListener("pointermove", drag); removeEventListener("pointerup", lift); removeEventListener("pointercancel", lift); removeEventListener("pointerdown", wake); removeEventListener("keydown", wake); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("blur", blur); document.removeEventListener("visibilitychange", hide); document.documentElement.classList.remove("playing"); sound.close(); scene.dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (bit: number) => ({ onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not needed */ } down.current |= bit; e.currentTarget.classList.add("held"); }, onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => { down.current &= ~bit; e.currentTarget.classList.remove("held"); }, onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => { down.current &= ~bit; e.currentTarget.classList.remove("held"); }, onContextMenu: (e: React.MouseEvent) => e.preventDefault() });
  const label = ui.defend && ui.phase === PHASE.play ? DEFEND : ATTACK;
  if (failed) return <div className="panel narrow"><h1>This phone cannot show the match</h1><p>3D graphics are off in this browser. Try Chrome, or update the browser.</p></div>;
  return (
    <div className="stage" ref={box} data-covered={children ? "" : undefined}>
      <canvas ref={cv} />
      <div className="scorebar" aria-live="off"><span className="bar" style={{ background: kit[0].shirt }} /><b>{code(teams[0])}</b><strong>{ui.a} - {ui.b}</strong><b>{code(teams[1])}</b><span className="bar" style={{ background: kit[1].shirt }} /><span className="time" ref={clock} />{ui.half === 3 && <span className="time">{ui.pens[2]} - {ui.pens[3]}</span>}</div>
      <div className="corner-btns">{canPause && <button onClick={() => setPaused(true)}>Pause</button>}<button onClick={() => { sound.start(); sound.mute(!muted); setMuted(!muted); }}>{muted ? "Sound on" : "Sound off"}</button></div>
      <canvas className="radar" width="150" height="97" ref={radar} aria-hidden="true" />
      <div className={`tag ${seat ? "r" : ""}`}><b>{short(who(ui.me))}</b><span className="power"><i ref={meter} /></span>{names && <small>{names[seat]}</small>}</div>
      <div className={`tag ${seat ? "" : "r"}`}><b>{short(who(ui.you))}</b>{names && <small>{names[1 - seat]}</small>}</div>
      <div className="stick" ref={stick}><div ref={nub} /></div>
      <div className="pad">{(["through", "lob", "long", "pass", "shot"] as Btn[]).map((k) => <button key={k} className={`b-${k}`} {...press(B[k])} style={label[k] ? undefined : { visibility: "hidden" }}>{label[k]}</button>)}<button className="b-sprint" {...press(B.sprint)}>Sprint</button></div>
      {banner && !paused && <div className="call" role="status"><b>{banner.big}</b>{banner.small && <span>{banner.small}</span>}</div>}
      {hold && <div className="call"><b>{hold}</b></div>}
      {children && <div className="over">{children}</div>}
    </div>
  );
}
export function Summary({ s, teams, lines, result }: { s?: Float64Array; teams: [string, string]; lines: [Player[], Player[]]; result?: { home: number; away: number; pens: [number, number] | null; goals: { by: number; minute: number; team: number }[]; stats: any } | null }) {
  const st = result ? result.stats : s ? statsOf(s) : null, goals = result ? result.goals : s ? goalsOf(s) : [], a = result ? result.home : s![T.score], b = result ? result.away : s![T.score + 1], pens = result ? result.pens : s && s[T.pens] + s[T.pens + 1] ? [s[T.pensIn], s[T.pensIn + 1]] : null;
  const list = (t: number) => goals.filter((g) => g.team === t).map((g, i) => <li key={i}>{short(lines[g.by < 11 ? 0 : 1][g.by % 11]?.name ?? "")}{(g.by < 11 ? 0 : 1) !== t ? " (og)" : ""} {g.minute}&apos;</li>);
  return <div className="summary"><div className="final"><span>{team(teams[0])!.name}</span><strong>{a} - {b}</strong><span>{team(teams[1])!.name}</span></div>{pens && <p>Penalties {pens[0]} - {pens[1]}</p>}<div className="scorers"><ul>{list(0)}</ul><ul>{list(1)}</ul></div>
    {st && <table><tbody>{([["Possession", st.possession.map((x: number) => `${x}%`)], ["Shots", st.shots], ["On target", st.onTarget], ["Corners", st.corners], ["Fouls", st.fouls]] as const).map(([n, v]) => <tr key={n}><td>{v[0]}</td><th>{n}</th><td>{v[1]}</td></tr>)}</tbody></table>}</div>;
}
export const Controls = () => <details className="how"><summary>Controls</summary><div className="prose"><p>Left thumb: put it anywhere on the left side and push.</p><p>With the ball: Pass, Through, Long pass, Shot and Long shot. Hold for more power, then let go. Your direction is your aim.</p><p>Without it: Switch changes player, Tackle and Slide win the ball, Press sends a team-mate too.</p><p>Penalties: point the stick at a corner of the goal, or leave it for the middle, then hold and let go. To save one, point the stick at a corner as it is hit.</p><p>Keyboard: arrows, K pass, L shot, O long shot, I long pass, J through, Space sprint. Game controllers work too.</p></div></details>;
